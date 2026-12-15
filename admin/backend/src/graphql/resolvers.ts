import prisma from '../platform/lib/prisma.js';
import { PubSub } from 'graphql-subscriptions';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { verifySession } from '../platform/lib/session-token.js';
import { appSearch } from '../platform/core/org/app-search.js';
import { jsonScalar } from '../platform/lib/json-scalar.js';
import { randomBytes, randomInt } from 'node:crypto';
import { User } from '../platform/generated/prisma/client.js';
import { Response, Request } from 'express';
import { config } from '../platform/config/index.js';
import { defaultCompanyTimezone } from '../modules/adminsettings/index.js';
import { resolveDriver, EmailDriver } from '../platform/core/providers/registry.js';
import { verifyProviderToken } from '../platform/lib/oauth-verify.js';
import { generateSecret, generateURI, verifySync } from 'otplib';
import QRCode from 'qrcode';
import { setPubSub } from '../platform/lib/notification.js';
import { canTouchOwner, getCompanyId, pageInGroup, pageOwners } from '../platform/core/org/context.js';
import { assertCanCreateCompany, assertInviteRoles } from '../modules/org/service.js';
import { joinStatus, openJoinRequest, siteSignup } from '../modules/sites/service.js';
import { assertPathAccess } from '../platform/core/org/page-guard.js';
import { assertLanguageEnabled, languageOptions, normalizeLanguage } from '../platform/core/auth/language.js';
import { photoUrl, startPhotoUpload } from '../platform/core/auth/profile-photo.js';
import { SEARCH_MODELS, matchPages, searchModelOf, searchRecords } from '../platform/lib/search.js';
import { companyApps, offGroupIds, setCompanyApps } from '../platform/core/org/apps.js';
import {
    assertPasswordAllowed, backupCodesLeft, stepUp, clearBackupCodes, companyTwoFaMinRank, issueSession, liveTrustedIp,
    assertTwoFaMethodAllowed, checkNewPassword, twoFaPolicy, looksLikeBackupCode, newBackupCodes, recordPasswordHash, requireStepUp, revokeSessions, sendSecurityAlert,
    setCompanyTwoFaMinRank, trustIp, twoFaRequired, useBackupCode,
} from '../platform/core/auth/security.js';
const DEFAULT_AUTH_POLICY = { max_login_attempts: 5, lockout_minutes: 15, session_hours: 168, allow_signup: true };
async function loadAuthPolicy() {
    const row = await db.authPolicy.findUnique({ where: { id: 'singleton' } }).catch(() => null);
    return row ?? { id: 'singleton', ...DEFAULT_AUTH_POLICY };
}
export interface Context {
    user: (User & { permission?: any; profile_role?: any; profile_permission?: any }) | null;
    res: Response;
    req: Request;
    /** The SecurityLogin row this request's token belongs to (src/core/auth/security.ts) */
    sessionId?: string | null;
    /** The company requires 2FA at this user's rank and it's off */
    twoFaRequired?: boolean;
}
function companyScope() {
    const companyId = getCompanyId();
    return companyId
        ? { OR: [{ company_id: companyId }, { company_id: null }] }
        : { company_id: null };
}
// The group whose routes a subdomain shows; no subdomain = the user's role's group.
/** Routes of one app (or of every app), leaving out the apps the active company switched off */
async function appRoutes(groupId: string | null) {
    const off = await offGroupIds(getCompanyId());
    if (groupId) return { group_id: off.has(groupId) ? { in: [] as string[] } : groupId };
    return off.size ? { group_id: { notIn: [...off] } } : {};
}
/** Where a user lands: their role's app, or, when the company switched it off, the first of their apps still on */
async function homeDomain(user: { id: string; role_id?: string | null }, group: { id: string; domain: string | null } | null): Promise<string | null> {
    const off = await offGroupIds(getCompanyId());
    if (!group || !off.has(group.id)) return group?.domain ?? null;
    const waiting = await db.userGroupRole.findMany({ where: { user_id: user.id, group_id: { notIn: [...off] } }, select: { group_id: true } });
    const next = waiting.length ? await db.securityGroup.findFirst({ where: { id: { in: waiting.map((w: any) => w.group_id) }, is_active: true }, orderBy: { name: 'asc' } }) : null;
    return next?.domain ?? null;
}
async function navGroupId(domain: string | null | undefined, user: { role_id?: string | null }): Promise<string | null> {
    if (domain) return (await db.securityGroup.findFirst({ where: { domain } }))?.id ?? null;
    if (!user.role_id) return null;
    return (await db.securityRole.findUnique({ where: { id: user.role_id } }))?.group_id ?? null;
}
async function resolveRank(permissionId: string | null | undefined, rawRank: number | null = null): Promise<number> {
    if (rawRank !== null) return rawRank;
    if (!permissionId) return 0;
    const perm = await db.securityPermission.findUnique({ where: { id: permissionId } });
    return Number(perm?.hierarchy_rank ?? 0);
}
async function assertCanActOn(
    actor: any,
    permissionId: string | null | undefined,
    rawRank: number | null = null
) {
    const actorRank = Number(actor?.permission?.hierarchy_rank ?? 0);
    const targetRank = await resolveRank(permissionId, rawRank);
    if (actorRank < targetRank) {
        throw new Error(
            `Permission denied: your rank (${actorRank}) is lower than the target's rank (${targetRank}).`
        );
    }
}
const pubsub = new PubSub();
setPubSub(pubsub);
// The shared client: every write goes through its hooks (lib/prisma.ts)
const db = prisma as any;
/** Emails a sign-in code (10 minutes, one use). Used at sign-in for email 2FA, and as the fallback for app users (#33). */
async function emailLoginCode(user: { id: string; email: string }) {
    const code = randomSixDigit();
    await db.twoFaChallenge.create({ data: { user_id: user.id, code, purpose: 'login', expires_at: new Date(Date.now() + 10 * 60 * 1000) } });
    try {
        const mailer = await resolveDriver<EmailDriver>('email');
        await mailer.send({
            to: user.email,
            subject: 'Your verification code',
            html: `<p>Your login verification code is:</p>
                   <p style="font-size:24px;font-weight:bold;letter-spacing:4px">${code}</p>
                   <p>It expires in 10 minutes. If you didn't try to log in, change your password.</p>`,
        });
    } catch (e: any) {
        console.log(`[2FA] Email send failed (${e.message}); code for ${user.email}: ${code}`);
    }
}
/** An unused, unexpired emailed sign-in code for this user: used up when it matches. */
async function useEmailLoginCode(userId: string, code: string) {
    const challenge = await db.twoFaChallenge.findFirst({ where: { user_id: userId, code, purpose: 'login', is_used: false, expires_at: { gt: new Date() } }, orderBy: { created_at: 'desc' } });
    if (!challenge) return false;
    await db.twoFaChallenge.update({ where: { id: challenge.id }, data: { is_used: true } });
    return true;
}

const toGqlUser = (user: any) => ({
    ...user,
    firstName: user.first_name,
    lastName: user.last_name,
    profileImagePath: user.profile_image_path,
    isActive: user.is_active,
    mobileNumber: user.mobile_number ?? null,
    emailVerified: user.email_verified ?? false,
    createdAt: user.created_at ? user.created_at.toISOString() : null,
    role_id: user.role_id ?? null,
    permission_id: user.permission_id ?? null,
    role: user.role ?? null,
    permission: user.permission ?? null,
    info_location: user.info_location ?? null,
    two_fa_enabled: user.two_fa_enabled ?? false,
    two_fa_method: user.two_fa_method ?? null,
    totp_verified: user.totp_verified ?? false,
    profile_role_id: user.profile_role_id ?? null,
    profile_permission_id: user.profile_permission_id ?? null,
    profile_role: user.profile_role ?? null,
    profile_permission: user.profile_permission ?? null,
});
async function hasCompany(userId: string): Promise<boolean> {
    return (await db.userCompanyRole.count({ where: { user_id: userId, company: { deleted_at: null } } })) > 0;
}
// Creates the company and makes the user its owner (created_by). A user who already
// has a role (e.g. the default signup role) keeps it; only role-less users get the
// Admin Company Owner role. Teams are branches (company-wide), linked to the owner's role
// and to their membership, so they show up in the team picker in every app the owner uses.
async function createCompanyAndGrantOwnership(user: any, companyName: string, kind: 'company' | 'individual' = 'company', teams: string[] = []) {
    const timezone = await defaultCompanyTimezone();
    // The apps the creator signed up for stay on and the company starts without the rest (Settings → Apps in use)
    const mine = await db.securityGroup.findMany({
        where: { is_selectable: true, OR: [{ parked_users: { some: { user_id: user.id } } }, ...(user.role_id ? [{ roles: { some: { id: user.role_id } } }] : [])] },
        select: { domain: true },
    });
    const apps_off = mine.length
        ? (await db.securityGroup.findMany({ where: { is_selectable: true, is_active: true, domain: { not: null } }, select: { domain: true } }))
            .map((g: any) => g.domain).filter((d: string) => !mine.some((m: any) => m.domain === d) && d !== 'admin')
        : [];
    const createCompany = async (tx: any, role: { id: string }) => {
        await assertCanCreateCompany(tx, user);
        const company = await tx.company.create({ data: { name: companyName, kind, timezone, created_by_id: user.id, ...(apps_off.length ? { settings: { apps_off } } : {}) } });
        const member = await tx.userCompanyRole.create({ data: { user_id: user.id, company_id: company.id } });
        for (const name of teams) {
            const branch = await tx.branch.create({ data: { company_id: company.id, name } });
            await tx.roleBranch.create({ data: { role_id: role.id, branch_id: branch.id } });
            await tx.memberBranch.create({ data: { member_id: member.id, branch_id: branch.id } });
        }
    };
    if (user.role_id) {
        const role = await db.securityRole.findUnique({ where: { id: user.role_id }, select: { id: true } });
        return db.$transaction(async (tx: any) => {
            await createCompany(tx, role!);
            return tx.user.findUnique({ where: { id: user.id } });
        });
    }
    const adminGroup = await db.securityGroup.findFirst({ where: { domain: 'admin' } });
    if (!adminGroup) throw new Error('Admin group is missing — run the database seed.');
    let ownerRole = await db.securityRole.findFirst({
        where: { group_id: adminGroup.id, name: 'Admin Company Owner' },
    });
    if (!ownerRole) {
        ownerRole = await db.securityRole.create({
            data: { group_id: adminGroup.id, name: 'Admin Company Owner', is_active: true },
        });
    }
    const ownerPermission =
        (await db.securityPermission.findFirst({ where: { is_active: true, name: 'Administrator' } })) ??
        (await db.securityPermission.findFirst({ where: { is_active: true }, orderBy: { hierarchy_rank: 'desc' } }));
    return db.$transaction(async (tx: any) => {
        await createCompany(tx, ownerRole);
        return tx.user.update({
            where: { id: user.id },
            data: { role_id: ownerRole.id, permission_id: ownerPermission?.id ?? null },
        });
    });
}
// A group's domain is the subdomain label only: "app", not "app.localhost".
function subdomainLabel(domain: unknown): string | null {
    if (domain == null || domain === '') return null;
    const label = String(domain).trim().toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) {
        throw new Error('Domain must be just the subdomain name, e.g. "app" (letters, digits and dashes).');
    }
    return label;
}
// A role limited to a permission group may only hold that group's permissions.
// Unlinking also drops the link's default flag.
async function pruneOutOfGroupLinks(where: { role_id?: string; permission_id?: string }) {
    const links = await db.securityPermissionRole.findMany({
        where,
        select: { id: true, role: { select: { permission_group_id: true } }, permission: { select: { permission_group_id: true } } },
    });
    const outside = links.filter((l: any) => l.role?.permission_group_id && l.role.permission_group_id !== l.permission?.permission_group_id);
    if (outside.length) await db.securityPermissionRole.deleteMany({ where: { id: { in: outside.map((l: any) => l.id) } } });
}
// An application picked on the login/signup page. Signup takes only selectable groups with a default role; login
// takes any active group (e.g. admin, reached from its subdomain), since the account must already belong to it.
async function pickedApp(id?: string | null, signup = false) {
    if (!id) return null;
    const group = await db.securityGroup.findFirst({ where: { id, is_active: true, ...(signup ? { is_selectable: true } : {}) } });
    if (!group) throw new Error('That application is not available.');
    if (signup && !(await db.securityRole.count({ where: { group_id: id, is_default: true, is_active: true } }))) {
        throw new Error(`${group.name} isn't open for signup yet.`);
    }
    return group;
}
const pickedApps = async (ids: unknown, signup = false) =>
    (await Promise.all([...new Set(Array.isArray(ids) ? ids : [])].map((id) => pickedApp(id, signup)))).filter(Boolean) as any[];
// Signing up for several apps: the first becomes the active role, the others wait in UserGroupRole (see switchApp).
async function signUpFor(user: any, apps: any[]) {
    user = await grantDefaultSignupRole(user, apps[0]?.id);
    for (const app of apps.slice(1)) await grantDefaultSignupRole(user, app.id, true);
    return user;
}
// Login with picked apps: a role-less account signs up for them first, then the first one must be theirs.
// signup (OAuth from the signup page): an existing account also signs up for the picked apps it isn't in yet.
async function signIntoApps(user: any, apps: any[], signup = false) {
    if (!user.role_id) user = await signUpFor(user, apps);
    else if (signup) {
        const current = await db.securityRole.findUnique({ where: { id: user.role_id }, select: { group_id: true } });
        for (const app of apps) if (app.id !== current?.group_id) await grantDefaultSignupRole(user, app.id, true);
    }
    if (!apps[0]) return user;
    const switched = await switchApp(user, apps[0].id);
    if (!switched) throw new Error(`This account isn't registered for ${apps[0].name}.`);
    return switched;
}
// Signs the user into one of their apps: its waiting role becomes User.role_id and the current one waits in its place.
// Returns null when they never signed up for it.
// ponytail: one active app per user, so all their sessions follow the latest login; carry the group in the token if two apps must stay open at once.
async function switchApp(user: any, groupId: string) {
    const current = user.role_id ? await db.securityRole.findUnique({ where: { id: user.role_id }, select: { group_id: true } }) : null;
    if (current?.group_id === groupId) return user;
    const key = (group_id: string) => ({ user_id_group_id: { user_id: user.id, group_id } });
    const waiting = await db.userGroupRole.findUnique({ where: key(groupId) });
    if (!waiting) return null;
    return db.$transaction(async (tx: any) => {
        if (current?.group_id) {
            const held = { role_id: user.role_id, permission_id: user.permission_id };
            await tx.userGroupRole.upsert({ where: key(current.group_id), update: held, create: { user_id: user.id, group_id: current.group_id, ...held } });
        }
        await tx.userGroupRole.delete({ where: key(groupId) });
        return tx.user.update({ where: { id: user.id }, data: { role_id: waiting.role_id, permission_id: waiting.permission_id } });
    });
}
// park: the role waits in UserGroupRole instead of becoming the active one (another app the user signed up for).
async function grantDefaultSignupRole(user: any, groupId?: string, park = false) {
    // Only apps offered on login/signup hand out roles, so a non-selectable group's default (e.g. admin) never leaks to a signup.
    const role = await db.securityRole.findFirst({
        where: { is_default: true, is_active: true, group: { is_selectable: true, is_active: true, ...(groupId ? { id: groupId } : {}) } },
    });
    if (!role) return user;
    // The role's chosen default tier wins — rank 100 (platform admin) included, if an
    // admin starred it; otherwise its lowest active tier.
    const link = await db.securityPermissionRole.findFirst({
        where: { role_id: role.id, permission: { is_active: true } },
        orderBy: [{ is_default: 'desc' }, { permission: { hierarchy_rank: 'asc' } }],
    });
    const permission_id = link?.permission_id ?? null;
    return db.$transaction(async (tx: any) => {
        if (role?.company_id) {
            await tx.userCompanyRole.upsert({
                where: { user_id_company_id: { user_id: user.id, company_id: role.company_id } },
                update: {},
                create: { user_id: user.id, company_id: role.company_id },
            });
        }
        if (park) {
            await tx.userGroupRole.upsert({
                where: { user_id_group_id: { user_id: user.id, group_id: role.group_id } },
                update: {},
                create: { user_id: user.id, group_id: role.group_id, role_id: role.id, permission_id },
            });
            return user;
        }
        return tx.user.update({
            where: { id: user.id },
            // Login re-runs this while role_id is empty — keep whatever an admin already set.
            data: { role_id: user.role_id ?? role?.id ?? null, permission_id: user.permission_id ?? permission_id },
        });
    });
}
// req.ip honours X-Forwarded-For only from proxies listed in TRUST_PROXY, so clients can't spoof it.
function getClientIp(req: Request): string {
    return req.ip ?? req.socket?.remoteAddress ?? '0.0.0.0';
}
// Wrong passwords and wrong 2-step codes share one lockout, so codes can't be guessed endlessly.
async function assertNotLocked(identifier: string) {
    const lock = await db.securityLoginLock.findFirst({
        where: { email: identifier, locked_until: { gt: new Date() } },
        orderBy: { locked_until: 'desc' },
    }).catch(() => null);
    if (lock) {
        const mins = Math.max(1, Math.ceil((new Date(lock.locked_until).getTime() - Date.now()) / 60000));
        throw new Error(`Too many failed login attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`);
    }
}
async function recordLoginFailure(identifier: string, userId: string | null, req: Request, policy?: Awaited<ReturnType<typeof loadAuthPolicy>>) {
    policy ??= await loadAuthPolicy();
    await db.securityLoginAttempt.create({
        data: { email: identifier, user_id: userId, ip_address: getClientIp(req), is_success: false },
    }).catch(() => {});
    const windowStart = new Date(Date.now() - policy.lockout_minutes * 60000);
    const failures = await db.securityLoginAttempt.count({
        where: { email: identifier, is_success: false, created_at: { gte: windowStart } },
    }).catch(() => 0);
    if (failures >= policy.max_login_attempts) {
        await db.securityLoginLock.create({
            data: { email: identifier, user_id: userId, locked_until: new Date(Date.now() + policy.lockout_minutes * 60000) },
        }).catch(() => {});
    }
}
/** Refuses to switch 2FA off while the active company requires it at the user's rank. */
async function assertTwoFaOptional(user: any) {
    if (await twoFaRequired(user, getCompanyId())) throw new Error('Your company requires two-step sign-in for your role, so it stays on. You can switch the method instead.');
}
function randomSixDigit(): string {
    return String(randomInt(100000, 1000000));
}
// Cross-subdomain login hand-off: the URL carries a 60s single-use code, never the JWT.
// ponytail: in-memory, so it only works with one backend instance; move to the DB/Redis if scaled out.
const HANDOFF_TTL_MS = 60_000;
const authHandoffs = new Map<string, { token: string; expires: number }>();
function bearerToken(req: Request): string | null {
    return req.headers.authorization?.split(' ')[1] || (req as any).cookies?.auth_token || null;
}
function setAuthCookie(res: Response, token: string) {
    res.cookie('auth_token', token, {
        httpOnly: true,
        secure: config.nodeEnv === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
        path: '/',
    });
}
export function deriveChatRole(
    roleId: string | null,
    viewRoleIds: string[],
    transferMap: Record<string, string[]> = {},
): 'agent' | 'customer' {
    if (roleId === null) return 'customer';
    if (viewRoleIds.includes(roleId)) return 'agent';
    if (Object.values(transferMap).some(targets => targets.includes(roleId))) return 'agent';
    return 'customer';
}
interface AuditPayload {
    actor:        any;
    action:       'create' | 'update' | 'delete' | 'archive';
    entity:       string;
    entity_id?:   string | null;
    target_label: string;
    route_path?:  string | null;
    changes?:     { before?: Record<string, unknown>; after?: Record<string, unknown> } | null;
    ip_address?:  string | null;
}
const AUDIT_EXCLUDED_FIELDS = new Set([
    'id', 'created_at', 'updated_at', 'password',
    'two_fa_secret', 'two_fa_backup_codes',
]);
const AUDIT_FK_RESOLVERS: Record<string, (id: string, entity: string) => Promise<string | null>> = {
    role_id:               async (id) => (await db.securityRole.findUnique({ where: { id } }))?.name ?? null,
    permission_id:         async (id) => (await db.securityPermission.findUnique({ where: { id } }))?.name ?? null,
    profile_role_id:       async (id) => (await db.profileRole.findUnique({ where: { id } }))?.name ?? null,
    profile_permission_id: async (id) => (await db.profilePermission.findUnique({ where: { id } }))?.name ?? null,
    group_id:              async (id) => (await db.securityGroup.findUnique({ where: { id } }))?.name ?? null,
    branch_id:             async (id) => (await db.branch.findUnique({ where: { id } }))?.name ?? null,
    user_id:               async (id) => {
        const u = await db.user.findUnique({ where: { id } });
        return u ? `${u.first_name} ${u.last_name} (${u.username})` : null;
    },
    parent_id:             async (id, entity) => {
        const route = entity === 'ProfileRoute'
            ? await db.profileRoute.findUnique({ where: { id } })
            : await db.securityRoute.findUnique({ where: { id } });
        return route?.name ?? null;
    },
};
async function resolveAuditSnapshot(
    snapshot: Record<string, unknown>,
    entity: string,
): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(snapshot)) {
        if (AUDIT_EXCLUDED_FIELDS.has(key)) continue;
        const resolver = AUDIT_FK_RESOLVERS[key];
        if (!resolver) { out[key] = value; continue; }
        const label = key.replace(/_id$/, '');
        if (value == null) { out[label] = null; continue; }
        try {
            out[label] = (await resolver(String(value), entity)) ?? value;
        } catch {
            out[label] = value;
        }
    }
    return out;
}
function diffSnapshots(
    before: Record<string, unknown>,
    after: Record<string, unknown>,
): { before: Record<string, unknown>; after: Record<string, unknown> } {
    const b: Record<string, unknown> = {};
    const a: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (!(key in after)) continue;
        const isRelation = (v: unknown) => typeof v === 'object' && v !== null && !(v instanceof Date);
        if (isRelation(before[key]) || isRelation(after[key])) continue;
        if (JSON.stringify(before[key] ?? null) === JSON.stringify(after[key] ?? null)) continue;
        b[key] = before[key] ?? null;
        a[key] = after[key] ?? null;
    }
    return { before: b, after: a };
}
// Audit history is private to the active company (as canTouchOwner): rank 100 only adds platform-wide rows.
function auditScope(user: any) {
    if (!user) throw new Error('Not authenticated');
    const rank = Number(user.permission?.hierarchy_rank ?? 0);
    if (rank < 90) throw new Error('Permission denied: requires rank 90+');
    const companyId = getCompanyId();
    if (rank >= 100) return { OR: [{ company_id: null }, ...(companyId ? [{ company_id: companyId }] : [])] };
    if (!companyId) throw new Error('Select a company first');
    return { company_id: companyId };
}
async function logAudit(payload: AuditPayload) {
    try {
        const actorName = payload.actor
            ? `${payload.actor.first_name ?? ''} ${payload.actor.last_name ?? ''}`.trim()
              + (payload.actor.username ? ` (${payload.actor.username})` : '')
            : 'System';
        let changes: { before?: Record<string, unknown>; after?: Record<string, unknown> } | null = null;
        if (payload.changes) {
            let before = payload.changes.before ?? null;
            let after  = payload.changes.after  ?? null;
            if (before && after) {
                const diff = diffSnapshots(before, after);
                before = diff.before;
                after  = diff.after;
            }
            const resolvedBefore = before ? await resolveAuditSnapshot(before, payload.entity) : null;
            const resolvedAfter  = after  ? await resolveAuditSnapshot(after,  payload.entity) : null;
            if ((resolvedBefore && Object.keys(resolvedBefore).length) ||
                (resolvedAfter  && Object.keys(resolvedAfter).length)) {
                changes = {
                    ...(resolvedBefore && Object.keys(resolvedBefore).length ? { before: resolvedBefore } : {}),
                    ...(resolvedAfter  && Object.keys(resolvedAfter).length  ? { after:  resolvedAfter  } : {}),
                };
            }
        }
        await db.auditLog.create({
            data: {
                actor_id:     payload.actor?.id   ?? null,
                actor_name:   actorName,
                company_id:   getCompanyId(),
                action:       payload.action,
                entity:       payload.entity,
                entity_id:    payload.entity_id   ?? null,
                target_label: payload.target_label,
                route_path:   payload.route_path  ?? null,
                changes:      changes ? (changes as any) : undefined,
                ip_address:   payload.ip_address  ?? null,
            },
        });
    } catch (e) {
        console.error('[audit] failed to write log:', e);
    }
}
const resolvers = {
    JSON: jsonScalar,
    Query: {
        me: async (_parent: any, _args: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const profile = await db.user.findUnique({ where: { id: user.id }, select: { profile_role: true, profile_permission: true } });
            return toGqlUser({ ...user, ...profile });
        },
        activeAnnouncements: async () => {
            return db.announcement.findMany({
                where: { is_active: true },
                include: { creator: true },
                orderBy: { created_at: 'desc' }
            });
        },
        auditLogs: async (_: any, { limit = 50, offset = 0, action, entity, actor_id }: any, { user }: Context) => {
            const where: any = auditScope(user);
            if (action)   where.action   = action;
            if (entity)   where.entity   = entity;
            if (actor_id) where.actor_id = actor_id;
            const rows = await db.auditLog.findMany({
                where,
                orderBy: { created_at: 'desc' },
                take:  limit,
                skip:  offset,
            });
            return rows.map((r: any) => ({
                ...r,
                changes:    r.changes != null ? JSON.stringify(r.changes) : null,
                created_at: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
            }));
        },
        auditLogsCount: async (_: any, { action, entity, actor_id }: any, { user }: Context) => {
            const where: any = auditScope(user);
            if (action)   where.action   = action;
            if (entity)   where.entity   = entity;
            if (actor_id) where.actor_id = actor_id;
            return db.auditLog.count({ where });
        },
        myNotifications: async (_: any, { filter = 'unread', limit = 30, offset = 0 }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            return getNotificationsForUser(user, filter, limit, offset);
        },
        myNotificationsCount: async (_: any, { filter = 'unread' }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const items = await getNotificationsForUser(user, filter, 9999, 0);
            return items.length;
        },
        allNotifications: async (_: any, { limit = 50, offset = 0 }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const rows = await db.systemNotification.findMany({
                orderBy: { created_at: 'desc' },
                take: limit,
                skip: offset,
                include: { reads: { where: { user_id: user.id } } },
            });
            return rows.map((n: any) => formatNotification(n, n.reads[0]));
        },
        captchaProviders: async () => {
            return db.captchaProvider.findMany({ orderBy: { provider: 'asc' } });
        },
        securityGroups: () => db.securityGroup.findMany({ include: { roles: true }, orderBy: { name: 'asc' } }),
        // The apps this account signed up for: its active role's group plus those waiting in UserGroupRole (see switchApp).
        myApps: async (_: any, __: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const [me, waiting] = await Promise.all([
                db.user.findUnique({ where: { id: user.id }, select: { role_id: true } }),
                db.userGroupRole.findMany({ where: { user_id: user.id }, select: { group_id: true } }),
            ]);
            // Without the apps the active company switched off
            const off = [...(await offGroupIds(getCompanyId()))];
            return db.securityGroup.findMany({
                where: {
                    is_active: true,
                    ...(off.length ? { id: { notIn: off } } : {}),
                    OR: [{ id: { in: waiting.map((w: any) => w.group_id) } }, ...(me?.role_id ? [{ roles: { some: { id: me.role_id } } }] : [])],
                },
                orderBy: { name: 'asc' },
            });
        },
        // Settings → Apps in use: every app the company may use, on or off
        companyApps: (_: any, __: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const companyId = getCompanyId();
            if (!companyId) throw new Error('Select a company first');
            return companyApps(companyId);
        },
        securityPermissions: () => db.securityPermission.findMany({
            where: companyScope(),
            orderBy: { hierarchy_rank: 'asc' },
        }),
        securityPermissionGroups: () => db.securityPermissionGroup.findMany({
            where: companyScope(),
            orderBy: { name: 'asc' },
        }),
        securityRoles: (_: any, { group_id }: any) => db.securityRole.findMany({
            where: { ...(group_id ? { group_id } : {}), ...companyScope() },
            orderBy: { name: 'asc' },
        }),
        securityRoutes: (_: any, { group_id }: any) => db.securityRoute.findMany({
            where: group_id ? { group_id } : undefined,
            orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
        }),
        securityAccessPermissions: async (_: any, { permission_id }: any) => {
            const rows = await db.securityAccessPermission.findMany({ where: { permission_id } });
            return rows.map((r: any) => ({
                ...r,
                can_create: r.can_create ?? false,
                can_read: r.can_read ?? false,
                can_update: r.can_update ?? false,
                can_delete: r.can_delete ?? false,
                can_archive: r.can_archive ?? false,
                is_paid: r.is_paid ?? false,
            }));
        },
        securityPermissionRoles: (_: any, { role_id }: any) =>
            db.securityPermissionRole.findMany({ where: { role_id } }),
        profilePermissions: () => db.profilePermission.findMany({ orderBy: { hierarchy_rank: 'asc' } }),
        profileRoles: (_: any, { group_id }: any) => db.profileRole.findMany({
            where: group_id ? { group_id } : undefined,
            orderBy: { name: 'asc' },
        }),
        profileRoutes: (_: any, { group_id }: any) => db.profileRoute.findMany({
            where: group_id ? { group_id } : undefined,
            orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
        }),
        profileAccessPermissions: async (_: any, { permission_id }: any) => {
            const rows = await db.profileAccessPermission.findMany({ where: { permission_id } });
            return rows.map((r: any) => ({
                ...r,
                can_create: r.can_create ?? false,
                can_read: r.can_read ?? false,
                can_update: r.can_update ?? false,
                can_delete: r.can_delete ?? false,
                can_archive: r.can_archive ?? false,
                is_paid: r.is_paid ?? false,
            }));
        },
        profilePermissionRoles: (_: any, { role_id }: any) =>
            db.profilePermissionRole.findMany({ where: { role_id } }),
        // Which UI languages people may choose and the default (Settings > General): open, for the sign-in page too.
        languageOptions: () => languageOptions(),
        // Which 2-step methods people may use (Settings > Auth Policy): open, so sign-in and profile screens offer only those.
        twoFaOptions: async () => {
            const p = await twoFaPolicy();
            return { allow_totp: p.allow_totp, allow_email_2fa: p.allow_email_2fa, allow_email_fallback: p.allow_email_fallback, backup_code_count: p.backup_code_count };
        },
        // Binder #56: where the signed-in user's own photo is shown from (a link that expires), or null.
        myPhotoUrl: async (_: any, __: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const me = await db.user.findUnique({ where: { id: user.id }, select: { id: true, profile_image_path: true } });
            return me ? photoUrl(me, user.id) : null;
        },
        // Binder #57: the change-password rules as the person types (nothing is saved).
        checkNewPassword: async (_: any, { current_password, new_password }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const me = await db.user.findUnique({ where: { id: user.id }, select: { id: true, password: true } });
            return checkNewPassword(me!, String(current_password ?? ''), String(new_password ?? ''));
        },
        myGroupDomain: async (_: any, __: any, { user }: Context) => {
            console.log('[myGroupDomain] user:', user?.id, 'role_id:', user?.role_id);
            if (!user || !user.role_id) return null;
            const role = await db.securityRole.findUnique({
                where: { id: user.role_id },
                include: { group: true },
            });
            console.log('[myGroupDomain] role:', role?.name, 'group domain:', role?.group?.domain);
            return homeDomain(user, role?.group ?? null);
        },
        needsWorkspaceSetup: async (_: any, __: any, { user }: Context) => {
            if (!user) return false;
            if (!user.role_id) return true;
            if (Number((user as any).permission?.hierarchy_rank ?? 0) >= 100) return false;
            return !(await hasCompany(user.id));
        },
        mySubdomainAccess: async (_: any, __: any, { user }: Context) => {
            if (!user) return { home: null, any: false };
            const any = Number((user as any).permission?.hierarchy_rank ?? 0) >= 100;
            if (!user.role_id) return { home: null, any };
            const role = await db.securityRole.findUnique({ where: { id: user.role_id }, include: { group: true } });
            return { home: role?.group?.is_active ? await homeDomain(user, role.group) : null, any };
        },
        groupDomains: async () => {
            const groups = await db.securityGroup.findMany({
                where: { is_active: true, domain: { not: null } },
                select: { domain: true },
            });
            return groups.map((g: any) => g.domain).filter(Boolean);
        },
        // Plus the group whose subdomain sent the visitor here (e.g. admin), so its members can still sign in.
        selectableGroups: (_: any, { domain }: any) => db.securityGroup.findMany({
            where: { is_active: true, OR: [{ is_selectable: true }, ...(domain ? [{ domain: String(domain) }] : [])] },
            select: { id: true, name: true, domain: true, is_selectable: true },
            orderBy: { name: 'asc' },
        }),
        globalSearch: async (_: any, { q, domain }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const term = q?.trim();
            if (!term || !user.permission_id) return [];
            // Same routes as the sidebar on this subdomain.
            const groupId = await navGroupId(domain, user);
            const accessList = await db.securityAccessPermission.findMany({
                where: {
                    permission_id: user.permission_id,
                    can_read: true,
                    route: { is_active: true, ...(await appRoutes(groupId)) },
                },
                include: { route: true },
            });
            const permOf = (a: any) => a.can_update ? 'edit' : a.can_archive ? 'archive' : 'view';
            const readable: any[] = [...new Map(accessList.map((a: any) => [a.route.id, a])).values()];
            const names = new Map(readable.map((a) => [a.route.id, a.route.name]));
            // The sidebar's own pages first, so typing a page's name jumps to it.
            const pages = matchPages(term, readable).map((a) => ({
                route_id:    'pages',
                route_name:  'Pages',
                route_path:  a.route.route_path,
                route_code:  a.route.route_code ?? null,
                perm:        permOf(a),
                record_id:   a.route.id,
                matched_key: '',
                matched_val: a.route.name ?? a.route.route_path,
                preview:     [names.get(a.route.parent_id), a.route.route_path].filter(Boolean).join(' · '),
                link:        a.route.route_path,
            }));
            // Routes the caller can read that name a searchable model; only those models are searched.
            const routes = readable.flatMap((access) => {
                const model = searchModelOf(access.route.route_code, access.route.route_path);
                return model ? [{ access, route: access.route, model }] : [];
            });
            // The Binder searches its own way (modules/binder/help.ts): only the caller's classes and care team, never restricted records.
            const binderSearch = appSearch('binder');
            if (binderSearch && groupId && (await db.securityGroup.findUnique({ where: { id: groupId }, select: { domain: true } }))?.domain === 'binder' && readable.some((a: any) => a.route.route_path === '/binder')) {
                const KIND: Record<string, string> = { learner: 'Learners', evidence: 'Evidence', lesson: 'Lessons & pacing', standard: 'Standards' };
                const hits = await binderSearch(user, term).catch(() => []);
                return [...pages, ...hits.map((h) => ({ route_id: `binder-${h.kind}`, route_name: KIND[h.kind], route_path: h.link, route_code: null, perm: 'view', record_id: h.id, matched_key: '', matched_val: h.title, preview: h.detail, link: h.link }))].slice(0, 20);
            }
            if (!routes.length) return pages;
            const hits = await searchRecords(term, [...new Set<string>(routes.map((r: any) => r.model))]);
            const results = routes.flatMap(({ access, route, model }: any) => hits.filter(h => h.model === model).map((h) => {
                const { row, key } = h;
                const val = key ? String(row[key]).trim() : '';
                const preview = key ? `${key}: ${val}` : SEARCH_MODELS[model].fields
                    .filter(f => typeof row[f] === 'string').slice(0, 3).map(f => `${f}: ${row[f]}`).join(' · ');
                const perm = permOf(access);
                const base = route.route_path ?? route.route_code ?? '';
                return {
                    route_id:    route.id,
                    route_name:  route.name,
                    route_path:  route.route_path ?? null,
                    route_code:  route.route_code ?? null,
                    perm,
                    record_id:   row.id ?? null,
                    matched_key: key,
                    matched_val: val,
                    preview,
                    link:        SEARCH_MODELS[model].recordPage && row.id ? `${base}/${perm}/${row.id}` : base,
                    score:       h.score,
                };
            }));
            const exact = (r: any) => r.matched_val.toLowerCase() === term.toLowerCase() ? 0 : 1;
            results.sort((a: any, b: any) => exact(a) - exact(b) || b.score - a.score);
            return [...pages, ...results].slice(0, 15);
        },
        // Asked by the frontend before it serves a page: another subdomain's pages don't open here.
        pageInSubdomain: async (_: any, { path, domain }: any, { user }: Context) => {
            if (!user) return false;
            const routes: { id: string; route_path: string | null; group_id: string | null }[] = await db.securityRoute.findMany({ where: { route_path: { not: null } }, select: { id: true, route_path: true, group_id: true } });
            const groupId = await navGroupId(domain, user);
            if (!pageInGroup(path, routes, groupId)) return false;
            // The sidebar only lists pages their permission can read; a typed URL needs the same.
            const owners = pageOwners(path, routes).filter((r) => !groupId || r.group_id === groupId);
            if (!owners.length) return true;
            // A page of an app the company switched off (Apps in use)
            const off = await offGroupIds(getCompanyId());
            if (owners.every((r) => r.group_id && off.has(r.group_id))) return false;
            return !!user.permission_id && !!(await db.securityAccessPermission.findFirst({
                where: { permission_id: user.permission_id, can_read: true, route_id: { in: owners.map((r) => r.id) } },
                select: { id: true },
            }));
        },
        myNavigation: async (_: any, { domain }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            if (!user.permission_id) return [];
            const groupId = await navGroupId(domain, user);
            const accessList = await db.securityAccessPermission.findMany({
                where: {
                    permission_id: user.permission_id,
                    can_read: true,
                    route: {
                        is_active: true,
                        ...(await appRoutes(groupId)),
                    },
                },
                include: { route: true },
                orderBy: { route: { sort_order: 'asc' } },
            });
            const flatRoutes = accessList.map((a: any) => ({
                id: a.route.id,
                name: a.route.name,
                route_path: a.route.route_path,
                route_code: a.route.route_code,
                icon: a.route.icon,
                sort_order: a.route.sort_order,
                parent_id: a.route.parent_id,
                can_create: a.can_create,
                can_read: a.can_read,
                can_update: a.can_update,
                can_delete: a.can_delete,
                can_archive: a.can_archive,
                is_paid: a.is_paid,
                children: [],
            }));
            const routeMap = new Map<string, any>(flatRoutes.map((r: any) => [r.id, r]));
            const roots: any[] = [];
            for (const route of flatRoutes) {
                if (route.parent_id && routeMap.has(route.parent_id)) {
                    (routeMap.get(route.parent_id) as any).children.push(route);
                } else {
                    roots.push(route);
                }
            }
            return roots;
        },
        myProfileNavigation: async (_: any, __: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            if (!user.profile_permission_id || !user.profile_role_id) return [];
            const rolePermissionLink = await db.profilePermissionRole.findUnique({
                where: {
                    permission_id_role_id: {
                        permission_id: user.profile_permission_id,
                        role_id: user.profile_role_id,
                    },
                },
            });
            if (!rolePermissionLink) return [];
            let profileGroupId: string | null = null;
            const pRole = (user as any).profile_role
                ?? await db.profileRole.findUnique({ where: { id: user.profile_role_id } });
            profileGroupId = pRole?.group_id ?? null;
            const accessList = await db.profileAccessPermission.findMany({
                where: {
                    permission_id: user.profile_permission_id,
                    can_read: true,
                    route: {
                        is_active: true,
                        ...(profileGroupId ? { group_id: profileGroupId } : {}),
                    },
                },
                include: { route: true },
                orderBy: { route: { sort_order: 'asc' } },
            });
            const flatRoutes = accessList.map((a: any) => ({
                id: a.route.id,
                name: a.route.name,
                route_path: a.route.route_path,
                route_code: a.route.route_code,
                icon: a.route.icon,
                sort_order: a.route.sort_order,
                parent_id: a.route.parent_id,
                can_create: a.can_create,
                can_read: a.can_read,
                can_update: a.can_update,
                can_delete: a.can_delete,
                can_archive: a.can_archive,
                is_paid: a.is_paid,
                children: [],
            }));
            const routeMap = new Map<string, any>(flatRoutes.map((r: any) => [r.id, r]));
            const roots: any[] = [];
            for (const route of flatRoutes) {
                if (route.parent_id && routeMap.has(route.parent_id)) {
                    (routeMap.get(route.parent_id) as any).children.push(route);
                } else {
                    roots.push(route);
                }
            }
            return roots;
        },
        // The active company's teams, shared by every app.
        branches: () =>
            db.branch.findMany({
                where: companyScope(),
                include: { roles: { include: { role: true } } },
                orderBy: [{ is_active: 'desc' }, { name: 'asc' }],
            }),
        roleBranches: (_: any, { role_id }: any) =>
            db.roleBranch.findMany({
                // Roles can be shared across companies (e.g. the default signup role) — only the active company's teams.
                where: { role_id, branch: companyScope() },
                include: { role: true, branch: true },
                orderBy: { branch: { name: 'asc' } },
            }),
        // The header's team picker: their own teams from an invite, plus their role's teams in the active company.
        myTeams: async (_: any, __: any, { user }: Context) => {
            const companyId = getCompanyId();
            if (!user || !companyId) return [];
            const inCompany = { is_active: true, OR: [{ company_id: null }, { company_id: companyId }] };
            const [own, links] = await Promise.all([
                db.memberBranch.findMany({ where: { member: { user_id: user.id, company_id: companyId }, branch: inCompany }, select: { branch: true } }),
                user.role_id ? db.roleBranch.findMany({ where: { role_id: user.role_id, branch: inCompany }, select: { branch: true } }) : [],
            ]);
            const teams = [...own, ...links].map((l: any) => l.branch);
            return teams.filter((t, i) => teams.findIndex((x) => x.id === t.id) === i).sort((a, b) => a.name.localeCompare(b.name));
        },
        // Whether createBranch would pass: rank 90+ with add access on Companies, inside a company.
        canAddTeam: async (_: any, __: any, { user }: Context) => {
            if (!user || !getCompanyId() || Number((user as any).permission?.hierarchy_rank ?? 0) < 90) return false;
            return assertPathAccess(user, ['/organization/companies'], 'create').then(() => true, () => false);
        },
        myTrustedIps: async (_: any, __: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const rows = await db.userTrustedIp.findMany({
                where: { user_id: user.id },
                orderBy: { last_seen: 'desc' },
            });
            return JSON.parse(JSON.stringify(rows));
        },
        myLoginSessions: async (_: any, __: any, { user, sessionId }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const rows = await db.securityLogin.findMany({
                where: { user_id: user.id },
                orderBy: { created_at: 'desc' },
                take: 20,
            });
            const now = new Date();
            return JSON.parse(JSON.stringify(rows.map((r: any) => ({
                ...r,
                current: r.id === sessionId,
                active: !r.revoked_at && !!r.expires_at && r.expires_at > now,
            }))));
        },
        myAccountSecurity: async (_: any, __: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            return { two_fa_required: await twoFaRequired(user, getCompanyId()), backup_codes_left: await backupCodesLeft(user.id) };
        },
        companySecurityPolicy: async (_: any, __: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const companyId = getCompanyId();
            if (!companyId) throw new Error('Select a company first');
            return { require_2fa_min_rank: await companyTwoFaMinRank(companyId) };
        },
        users: async (_: any, { search, isActive, limit = 20, offset = 0 }: any) => {
            const where: any = {};
            if (isActive !== undefined && isActive !== null) where.is_active = isActive;
            if (search) {
                where.OR = [
                    { first_name: { contains: search } },
                    { last_name: { contains: search } },
                    { email: { contains: search } },
                    { username: { contains: search } },
                ];
            }
            const users = await db.user.findMany({
                where,
                include: { role: true, permission: true, profile_role: true, profile_permission: true, info_location: true },
                orderBy: { first_name: 'asc' },
                take: limit,
                skip: offset,
            });
            const [logins, locks] = await Promise.all([
                db.securityLogin.groupBy({ by: ['user_id'], where: { user_id: { in: users.map((u: any) => u.id) } }, _max: { created_at: true } }),
                db.securityLoginLock.findMany({ where: { locked_until: { gt: new Date() } }, select: { user_id: true, email: true } }),
            ]);
            const lastIn = new Map<string, Date | null>(logins.map((l: any) => [l.user_id, l._max.created_at]));
            // A lock is keyed by whatever was typed at login: email or username.
            const lockedKeys = new Set(locks.flatMap((l: any) => [l.user_id, l.email]));
            return users.map((u: any) => ({
                ...toGqlUser(u),
                lastSignInAt: lastIn.get(u.id)?.toISOString() ?? null,
                isBlocked: [u.id, u.email, u.username].some((k) => lockedKeys.has(k)),
            }));
        },
        usersCount: async (_: any, { search, isActive }: any) => {
            const where: any = {};
            if (isActive !== undefined && isActive !== null) where.is_active = isActive;
            if (search) {
                where.OR = [
                    { first_name: { contains: search } },
                    { last_name: { contains: search } },
                    { email: { contains: search } },
                    { username: { contains: search } },
                ];
            }
            return db.user.count({ where });
        },
        user: async (_: any, { id }: any) => {
            const u = await db.user.findUnique({
                where: { id },
                include: { role: { include: { group: true, branches: { include: { branch: true } } } }, permission: true },
            });
            return u ? toGqlUser(u) : null;
        },
        userPayments: (_: any, { user_id }: any) =>
            db.payment.findMany({
                where: { user_id },
                orderBy: { created_at: 'desc' },
            }),
        userInfoLocation: (_: any, { user_id }: any) =>
            db.userInfoLocation.findUnique({ where: { user_id } }),
        customerServiceSettings: async (_: any, __: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const settings = await db.customerServiceSettings.findFirst();
            if (!settings) {
                return { id: 'singleton', view_role_ids: [], transfer_role_ids: {}, created_at: null, updated_at: null };
            }
            const rawTransfer = settings.transfer_role_ids;
            const transferMap = Array.isArray(rawTransfer) ? {} : (rawTransfer as Record<string, string[]>) ?? {};
            return {
                ...settings,
                view_role_ids: settings.view_role_ids as string[],
                transfer_role_ids: transferMap,
            };
        },
    },
    Mutation: {
        register: async (_parent: any, { email, password, username, first_name, last_name, company_name, group_ids, site_code }: any, { res, req }: Context) => {
            const policy = await loadAuthPolicy();
            if (!policy.allow_signup) throw new Error('Self-service signup is disabled. Ask an administrator for an invitation.');
            // Through a school's site: no role and no membership, only requests its admin approves (modules/sites).
            const viaSite = site_code ? await siteSignup(site_code, Array.isArray(group_ids) ? group_ids : []) : null;
            const apps = viaSite ? [] : await pickedApps(group_ids, true);
            await assertPasswordAllowed(password);
            const hashedPassword = await bcrypt.hash(password, 10);
            let user = await db.user.create({
                data: { email, username, first_name, last_name, password: hashedPassword },
            });
            try {
                if (viaSite) {
                    for (const app of viaSite.apps) await openJoinRequest(user.id, viaSite.site, app);
                } else if (typeof company_name === 'string' && company_name.trim()) {
                    // A picked app's default role is kept, so the company is owned from inside that app.
                    if (apps.length) user = await signUpFor(user, apps);
                    user = await createCompanyAndGrantOwnership(user, company_name.trim());
                } else {
                    user = await signUpFor(user, apps);
                }
            } catch (e) {
                // Don't leave a half-made account behind, or retrying with the same email fails.
                await db.user.delete({ where: { id: user.id } }).catch(() => {});
                throw e;
            }
            const token = await issueSession(user.id, req);
            const gqlUser = toGqlUser(user);
            setAuthCookie(res, token);
            pubsub.publish('USER_CREATED', { userCreated: gqlUser });
            return { token, user: gqlUser };
        },
        login: async (_parent: any, { identifier, password, group_id, site_code }: any, { res, req }: Context) => {
            const policy = await loadAuthPolicy();
            const app = await pickedApp(group_id);
            const viaSite = site_code ? await siteSignup(site_code, [group_id]) : null;
            await assertNotLocked(identifier);
            const recordFailure = (userId: string | null) => recordLoginFailure(identifier, userId, req, policy);
            let user = await db.user.findFirst({
                where: { OR: [{ email: identifier }, { username: identifier }] },
            });
            if (!user) {
                await recordFailure(null);
                throw new Error('User not found');
            }
            if (!user.password) throw new Error('This account uses third-party login. Please sign in with Google or GitHub.');
            const isValid = await bcrypt.compare(password, user.password);
            if (!isValid) {
                await recordFailure(user.id);
                throw new Error('Invalid password');
            }
            await db.securityLoginAttempt.create({
                data: { email: identifier, user_id: user.id, ip_address: getClientIp(req), is_success: true },
            }).catch(() => {});
            await db.securityLoginLock.deleteMany({ where: { email: identifier } }).catch(() => {});
            // Through a school's site only a member goes into the app. signIntoApps would give anyone else a default
            // signup role (even with no app picked), so they skip it: signed in to nothing, the page offers asking to join.
            if (!viaSite) user = await signIntoApps(user, app ? [app] : []);
            else if ((await joinStatus(user.id, site_code, app!.id))?.status === 'member') user = await signIntoApps(user, [app]);
            if (user.two_fa_enabled) {
                const clientIp = getClientIp(req);
                const trusted = await liveTrustedIp(user.id, clientIp);
                if (!trusted) {
                    const challengeToken = jwt.sign(
                        { id: user.id, purpose: '2fa_challenge' },
                        config.jwtSecret,
                        { expiresIn: '10m' }
                    );
                    if (user.two_fa_method === 'email') await emailLoginCode(user);
                    return {
                        token: null,
                        user: null,
                        requires2fa: true,
                        twoFaMethod: user.two_fa_method ?? 'email',
                        challengeToken,
                    };
                }
                await db.userTrustedIp.update({
                    where: { user_id_ip_address: { user_id: user.id, ip_address: clientIp } },
                    data: { last_seen: new Date() },
                });
            }
            let chatRole: 'agent' | 'customer' = 'customer';
            try {
                const settings = await db.customerServiceSettings.findFirst();
                const viewRoleIds: string[] = (settings?.view_role_ids as string[]) ?? [];
                const rawTransfer = settings?.transfer_role_ids;
                const transferMap: Record<string, string[]> = (rawTransfer && !Array.isArray(rawTransfer)) ? (rawTransfer as Record<string, string[]>) : {};
                chatRole = deriveChatRole(user.role_id ?? null, viewRoleIds, transferMap);
            } catch {
            }
            const token = await issueSession(user.id, req, { chatRole, role_id: user.role_id ?? null });
            setAuthCookie(res, token);
            return { token, user: toGqlUser(user), requires2fa: false, twoFaMethod: null, challengeToken: null };
        },
        loginWithProvider: async (_parent: any, { provider, access_token, group_ids, signup, site_code }: any, { res, req }: Context) => {
            try {
                const viaSite = site_code ? await siteSignup(site_code, Array.isArray(group_ids) ? group_ids : []) : null;
                const apps = viaSite ? [] : await pickedApps(group_ids, !!signup);
                let created = false;
                // Other client-sent profile fields are ignored: identity comes from the provider.
                const identity = await verifyProviderToken(provider, access_token);
                const { provider_id, first_name, last_name, avatar_url, bio, location, company, blog } = identity;
                const email = identity.email ?? `${provider_id}@${provider}.oauth.invalid`;
                const oauthAccount = await db.oAuthAccount.findUnique({
                    where: { provider_provider_id: { provider, provider_id } },
                    include: { user: true },
                });
                let user: any;
                if (oauthAccount) {
                    await db.oAuthAccount.update({
                        where: { id: oauthAccount.id },
                        data: { access_token },
                    });
                    user = await db.user.findUnique({ where: { id: oauthAccount.user_id } });
                } else {
                    let existingUser = await db.user.findUnique({ where: { email } });
                    // Only an address the provider has verified may take over an existing account.
                    if (existingUser && !identity.email_verified) {
                        throw new Error(`Your ${provider} email isn't verified, so it can't be linked to an existing account. Sign in with your password instead.`);
                    }
                    if (!existingUser) {
                        if (viaSite && !(await loadAuthPolicy()).allow_signup) throw new Error('Self-service signup is disabled. Ask an administrator for an invitation.');
                        created = true;
                        const username = email.split('@')[0] + '_' + provider;
                        existingUser = await db.user.create({
                            data: {
                                email, username, first_name, last_name,
                                profile_image_path: avatar_url,
                                bio, location, company, blog,
                                email_verified: identity.email_verified,
                            },
                        });
                    } else {
                        existingUser = await db.user.update({
                            where: { id: existingUser.id },
                            data: {
                                profile_image_path: avatar_url || existingUser.profile_image_path,
                                bio: bio || existingUser.bio,
                                location: location || existingUser.location,
                                company: company || existingUser.company,
                                blog: blog || existingUser.blog,
                            },
                        });
                    }
                    await db.oAuthAccount.create({
                        data: { user_id: existingUser!.id, provider, provider_id, access_token },
                    });
                    user = existingUser!;
                }
                if (viaSite) {
                    // As login and register through a site: only a member goes into the app; a new account, or one
                    // signing up on the site, asks to join instead of getting a role.
                    const first = viaSite.apps[0];
                    if ((await joinStatus(user.id, site_code, first.id))?.status === 'member') user = await signIntoApps(user, [first]);
                    else if (created || signup) for (const app of viaSite.apps) await openJoinRequest(user.id, viaSite.site, app);
                } else user = await signIntoApps(user, apps, !!signup);
                let chatRole: 'agent' | 'customer' = 'customer';
                try {
                    const settings = await db.customerServiceSettings.findFirst();
                    const viewRoleIds: string[] = (settings?.view_role_ids as string[]) ?? [];
                    const rawTransfer = settings?.transfer_role_ids;
                    const transferMap: Record<string, string[]> = (rawTransfer && !Array.isArray(rawTransfer)) ? (rawTransfer as Record<string, string[]>) : {};
                    chatRole = deriveChatRole(user.role_id ?? null, viewRoleIds, transferMap);
                } catch {
                }
                const token = await issueSession(user.id, req, { chatRole, role_id: user.role_id ?? null });
                setAuthCookie(res, token);
                return { token, user: toGqlUser(user) };
            } catch (err: any) {
                console.error('[loginWithProvider] error:', err?.message ?? err);
                throw new Error(err?.message ?? 'OAuth login failed');
            }
        },
        createSecurityGroup: (_: any, { name, domain, icon }: any) =>
            db.securityGroup.create({ data: { name, domain: subdomainLabel(domain), icon } }),
        updateSecurityGroup: async (_: any, { id, ...data }: any, { user }: Context) => {
            // An inactive group can't be signed into, so switching off your own would lock you out of this screen.
            if (data.is_active === false && user?.role_id && (await db.securityRole.findUnique({ where: { id: user.role_id }, select: { group_id: true } }))?.group_id === id) {
                throw new Error("You can't deactivate the group you're signed in with.");
            }
            return db.securityGroup.update({ where: { id }, data: 'domain' in data ? { ...data, domain: subdomainLabel(data.domain) } : data });
        },
        deleteSecurityGroup: async (_: any, { id }: any) => {
            await db.securityGroup.delete({ where: { id } }); return true;
        },
        createSecurityPermission: (_: any, { name, hierarchy_rank, permission_group_id }: any) =>
            db.securityPermission.create({ data: { name, hierarchy_rank, permission_group_id, company_id: getCompanyId() } }),
        updateSecurityPermission: async (_: any, { id, ...data }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            if ('permission_group_id' in data && !data.permission_group_id) throw new Error('Every permission needs a permission group');
            const target = await db.securityPermission.findUnique({ where: { id } });
            await assertCanActOn(user, target?.id ? id : null, Number(target?.hierarchy_rank ?? 0));
            const updated = await db.securityPermission.update({ where: { id }, data });
            if ('permission_group_id' in data) await pruneOutOfGroupLinks({ permission_id: id });
            return updated;
        },
        createSecurityPermissionGroup: (_: any, { name }: any) =>
            db.securityPermissionGroup.create({ data: { name, company_id: getCompanyId() } }),
        updateSecurityPermissionGroup: (_: any, { id, name }: any) =>
            db.securityPermissionGroup.update({ where: { id }, data: { name } }),
        // Its roles become unrestricted (onDelete: SetNull); permissions block it (onDelete: Restrict).
        deleteSecurityPermissionGroup: async (_: any, { id }: any) => {
            if (await db.securityPermission.count({ where: { permission_group_id: id } })) {
                throw new Error("Move or delete this group's permissions first");
            }
            await db.securityPermissionGroup.delete({ where: { id } }); return true;
        },
        deleteSecurityPermission: async (_: any, { id }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const target = await db.securityPermission.findUnique({ where: { id } });
            await assertCanActOn(user, target?.id ? id : null, Number(target?.hierarchy_rank ?? 0));
            await db.securityPermission.delete({ where: { id } }); return true;
        },
        createSecurityRole: async (_: any, { group_id, name }: any, { user, req }: Context) => {
            const created = await db.securityRole.create({ data: { group_id, name, company_id: getCompanyId() } });
            await logAudit({ actor: user, action: 'create', entity: 'SecurityRole', entity_id: created.id, target_label: name, route_path: `/security/roles`, changes: { after: { name, group_id } }, ip_address: req ? getClientIp(req) : null });
            return created;
        },
        updateSecurityRole: async (_: any, { id, ...data }: any, { user, req }: Context) => {
            const before = await db.securityRole.findUnique({ where: { id } });
            const updated = await db.securityRole.update({ where: { id }, data });
            if ('permission_group_id' in data) await pruneOutOfGroupLinks({ role_id: id });
            await logAudit({ actor: user, action: 'update', entity: 'SecurityRole', entity_id: id, target_label: before?.name ?? id, route_path: `/security/roles`, changes: before ? { before, after: updated } : null, ip_address: req ? getClientIp(req) : null });
            return updated;
        },
        deleteSecurityRole: async (_: any, { id }: any, { user, req }: Context) => {
            const target = await db.securityRole.findUnique({ where: { id } });
            await db.securityRole.delete({ where: { id } });
            await logAudit({ actor: user, action: 'delete', entity: 'SecurityRole', entity_id: id, target_label: target?.name ?? id, route_path: null, changes: target ? { before: { name: target.name, group_id: target.group_id } } : null, ip_address: req ? getClientIp(req) : null });
            return true;
        },
        setDefaultSignupRole: async (_: any, { id, group_id }: any, { user, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            // Platform-wide setting: a company admin must not route every signup into their company.
            if (Number((user as any).permission?.hierarchy_rank ?? 0) < 100) throw new Error('Only a platform admin can set the default signup role');
            // A default role with nothing assignable would sign users up with no permission.
            if (id && !(await db.securityPermissionRole.count({ where: { role_id: id, permission: { is_active: true } } }))) {
                throw new Error('Check a permission on this role before making it the default for new users');
            }
            // One default per group (each group is an app users can sign up for): only that group's roles lose the star.
            const gid = id ? (await db.securityRole.findUnique({ where: { id }, select: { group_id: true } }))?.group_id : group_id;
            await db.$transaction([
                db.securityRole.updateMany({ where: { is_default: true, ...(gid ? { group_id: gid } : {}) }, data: { is_default: false } }),
                // The default permission only applies to the default role — drop it from the group's other roles.
                db.securityPermissionRole.updateMany({ where: { is_default: true, ...(gid ? { role: { group_id: gid } } : {}), ...(id ? { role_id: { not: id } } : {}) }, data: { is_default: false } }),
                ...(id ? [db.securityRole.update({ where: { id }, data: { is_default: true } })] : []),
            ]);
            await logAudit({ actor: user, action: 'update', entity: 'SecurityRole', entity_id: id ?? '', target_label: id ? 'Set default signup role' : 'Cleared default signup role', route_path: '/security/roles', ip_address: req ? getClientIp(req) : null });
            return true;
        },
        setDefaultRolePermission: async (_: any, { role_id, permission_id }: any, { user, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            if (Number((user as any).permission?.hierarchy_rank ?? 0) < 100) throw new Error('Only a platform admin can set the default permission for new users');
            if (permission_id) {
                const role = await db.securityRole.findUnique({ where: { id: role_id }, select: { is_default: true } });
                if (!role?.is_default) throw new Error('Make this role the default for new users before picking its default permission');
                const link = await db.securityPermissionRole.findUnique({
                    where: { permission_id_role_id: { permission_id, role_id } },
                    include: { permission: true },
                });
                if (!link) throw new Error('Check the permission on this role before making it the default');
            }
            await db.$transaction([
                db.securityPermissionRole.updateMany({ where: { role_id, is_default: true }, data: { is_default: false } }),
                ...(permission_id ? [db.securityPermissionRole.update({ where: { permission_id_role_id: { permission_id, role_id } }, data: { is_default: true } })] : []),
            ]);
            await logAudit({ actor: user, action: 'update', entity: 'SecurityRole', entity_id: role_id, target_label: permission_id ? 'Set default permission for new users' : 'Cleared default permission for new users', route_path: '/security/roles', ip_address: req ? getClientIp(req) : null });
            return true;
        },
        setPermissionInviteRoles: async (_: any, { role_id, permission_id, invite_role_ids }: any, { user, req }: Context) => {
            const ids = [...new Set<string>(invite_role_ids ?? [])];
            await assertInviteRoles(role_id, ids);
            const { count } = await db.securityPermissionRole.updateMany({ where: { role_id, permission_id }, data: { invite_role_ids: ids } });
            if (!count) throw new Error('Check the permission on this role first');
            await logAudit({ actor: user, action: 'update', entity: 'SecurityRole', entity_id: role_id, target_label: ids.length ? 'Set invite roles for a permission' : 'Cleared invite roles for a permission', route_path: '/security/roles', ip_address: req ? getClientIp(req) : null });
            return true;
        },
        createSecurityRoute: async (_: any, { group_id, name, route_path, route_code, icon, parent_id, sort_order }: any, { user, req }: Context) => {
            const created = await db.securityRoute.create({ data: { group_id, name, route_path, route_code, icon, parent_id, sort_order } });
            await logAudit({ actor: user, action: 'create', entity: 'SecurityRoute', entity_id: created.id, target_label: name ?? route_path ?? '', route_path: `/security/routes`, changes: { after: { name, route_path, route_code, parent_id, sort_order } }, ip_address: req ? getClientIp(req) : null });
            return created;
        },
        updateSecurityRoute: async (_: any, { id, ...data }: any, { user, req }: Context) => {
            const before = await db.securityRoute.findUnique({ where: { id } });
            const updated = await db.securityRoute.update({ where: { id }, data });
            await logAudit({ actor: user, action: 'update', entity: 'SecurityRoute', entity_id: id, target_label: before?.name ?? id, route_path: `/security/routes`, changes: before ? { before, after: updated } : null, ip_address: req ? getClientIp(req) : null });
            return updated;
        },
        deleteSecurityRoute: async (_: any, { id }: any, { user, req }: Context) => {
            const target = await db.securityRoute.findUnique({ where: { id } });
            await db.securityRoute.delete({ where: { id } });
            await logAudit({ actor: user, action: 'delete', entity: 'SecurityRoute', entity_id: id, target_label: target?.name ?? id, route_path: null, ip_address: req ? getClientIp(req) : null });
            return true;
        },
        upsertAccessPermission: async (_: any, { permission_id, route_id, ...flags }: any) => {
            const perm = await db.securityPermission.findUnique({ where: { id: permission_id }, select: { company_id: true } });
            const company_id = perm?.company_id ?? null;
            if (company_id) {
                return db.securityAccessPermission.upsert({
                    where: { company_id_permission_id_route_id: { company_id, permission_id, route_id } },
                    update: flags,
                    create: {
                        permission: { connect: { id: permission_id } },
                        route: { connect: { id: route_id } },
                        company: { connect: { id: company_id } },
                        ...flags,
                    },
                });
            }
            const existing = await db.securityAccessPermission.findFirst({
                where: { company_id: null, permission_id, route_id },
            });
            return existing
                ? db.securityAccessPermission.update({ where: { id: existing.id }, data: flags })
                : db.securityAccessPermission.create({
                    data: {
                        permission: { connect: { id: permission_id } },
                        route: { connect: { id: route_id } },
                        ...flags,
                    },
                });
        },
        assignPermissionToRole: async (_: any, { permission_id, role_id }: any) => {
            const [role, permission] = await Promise.all([
                db.securityRole.findUnique({ where: { id: role_id }, select: { permission_group_id: true } }),
                db.securityPermission.findUnique({ where: { id: permission_id }, select: { permission_group_id: true } }),
            ]);
            if (role?.permission_group_id && role.permission_group_id !== permission?.permission_group_id) {
                throw new Error("That permission isn't in this role's permission group");
            }
            await db.securityPermissionRole.upsert({
                where: { permission_id_role_id: { permission_id, role_id } },
                update: {},
                create: { permission_id, role_id },
            });
            return true;
        },
        removePermissionFromRole: async (_: any, { permission_id, role_id }: any) => {
            await db.securityPermissionRole.deleteMany({ where: { permission_id, role_id } });
            return true;
        },
        assignUserCompanyRole: async (_: any, { user_id, role_id, permission_id }: any, { user, req }: Context) => {
            const company_id = getCompanyId();
            if (!company_id) throw new Error('Select a company before assigning roles');
            const row = await db.userCompanyRole.upsert({
                where: { user_id_company_id: { user_id, company_id } },
                update: { role_id: role_id ?? null, permission_id: permission_id ?? null },
                create: { user_id, company_id, role_id: role_id ?? null, permission_id: permission_id ?? null },
            });
            await logAudit({
                actor: user, action: 'update', entity: 'UserCompanyRole', entity_id: row.id,
                target_label: user_id, route_path: '/security/users',
                changes: { after: { company_id, role_id, permission_id } },
                ip_address: req ? getClientIp(req) : null,
            });
            return true;
        },
        createProfilePermission: (_: any, { name, hierarchy_rank }: any) =>
            db.profilePermission.create({ data: { name, hierarchy_rank } }),
        updateProfilePermission: async (_: any, { id, ...data }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            return db.profilePermission.update({ where: { id }, data });
        },
        deleteProfilePermission: async (_: any, { id }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            await db.profilePermission.delete({ where: { id } }); return true;
        },
        createProfileRole: (_: any, { group_id, name }: any) =>
            db.profileRole.create({ data: { group_id, name } }),
        updateProfileRole: (_: any, { id, ...data }: any) =>
            db.profileRole.update({ where: { id }, data }),
        deleteProfileRole: async (_: any, { id }: any) => {
            await db.profileRole.delete({ where: { id } }); return true;
        },
        createProfileRoute: async (_: any, { group_id, name, route_path, route_code, icon, parent_id, sort_order }: any, { user, req }: Context) => {
            const created = await db.profileRoute.create({ data: { group_id, name, route_path, route_code, icon, parent_id, sort_order } });
            await logAudit({ actor: user, action: 'create', entity: 'ProfileRoute', entity_id: created.id, target_label: name ?? route_path ?? '', route_path: `/security/routes`, changes: { after: { name, route_path, route_code, parent_id, sort_order } }, ip_address: req ? getClientIp(req) : null });
            return created;
        },
        updateProfileRoute: async (_: any, { id, ...data }: any, { user, req }: Context) => {
            const before = await db.profileRoute.findUnique({ where: { id } });
            const updated = await db.profileRoute.update({ where: { id }, data });
            await logAudit({ actor: user, action: 'update', entity: 'ProfileRoute', entity_id: id, target_label: before?.name ?? id, route_path: `/security/routes`, changes: before ? { before, after: updated } : null, ip_address: req ? getClientIp(req) : null });
            return updated;
        },
        deleteProfileRoute: async (_: any, { id }: any, { user, req }: Context) => {
            const target = await db.profileRoute.findUnique({ where: { id } });
            await db.profileRoute.delete({ where: { id } });
            await logAudit({ actor: user, action: 'delete', entity: 'ProfileRoute', entity_id: id, target_label: target?.name ?? id, route_path: null, ip_address: req ? getClientIp(req) : null });
            return true;
        },
        upsertProfileAccessPermission: (_: any, { permission_id, route_id, ...flags }: any) =>
            db.profileAccessPermission.upsert({
                where: { permission_id_route_id: { permission_id, route_id } },
                update: flags,
                create: {
                    permission: { connect: { id: permission_id } },
                    route: { connect: { id: route_id } },
                    ...flags
                },
            }),
        assignProfilePermissionToRole: async (_: any, { permission_id, role_id }: any) => {
            await db.profilePermissionRole.upsert({
                where: { permission_id_role_id: { permission_id, role_id } },
                update: {},
                create: { permission_id, role_id },
            });
            return true;
        },
        removeProfilePermissionFromRole: async (_: any, { permission_id, role_id }: any) => {
            await db.profilePermissionRole.deleteMany({ where: { permission_id, role_id } });
            return true;
        },
        setCompanyApps: async (_: any, { on }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            if (Number((user as any).permission?.hierarchy_rank ?? 0) < 90) throw new Error('Only a company administrator can choose the apps in use');
            const companyId = getCompanyId();
            if (!companyId) throw new Error('Select a company first');
            const apps = await setCompanyApps(companyId, Array.isArray(on) ? on.map(String) : []);
            await logAudit({ actor: user, action: 'update', entity: 'Company', entity_id: companyId, target_label: `Apps in use: ${apps.filter((a) => a.on).map((a) => a.name).join(', ')}`, route_path: '/settings/setup' });
            return apps;
        },
        // Apps switcher: one of the account's other apps becomes the active one, for all its sessions.
        switchMyApp: async (_: any, { group_id }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const app = await pickedApp(String(group_id));
            if ((await offGroupIds(getCompanyId())).has(app!.id)) throw new Error(`${app!.name} is switched off for this company. An administrator can turn it on in Settings → Apps in use.`);
            const me = await db.user.findUnique({ where: { id: user.id } });
            if (!(await switchApp(me, app!.id))) throw new Error(`This account isn't registered for ${app!.name}.`);
            await logAudit({ actor: me, action: 'update', entity: 'UserAppSwitch', entity_id: app!.id, target_label: `Switched to ${app!.name}`, route_path: null });
            return true;
        },
        createAuthHandoff: (_: any, __: any, { user, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const token = bearerToken(req);
            if (!token) throw new Error('Not authenticated');
            const now = Date.now();
            for (const [code, h] of authHandoffs) if (h.expires < now) authHandoffs.delete(code);
            const code = randomBytes(32).toString('base64url');
            authHandoffs.set(code, { token, expires: now + HANDOFF_TTL_MS });
            return code;
        },
        redeemAuthHandoff: async (_: any, { code }: any) => {
            const handoff = authHandoffs.get(code);
            authHandoffs.delete(code);
            if (!handoff || handoff.expires < Date.now()) throw new Error('This sign-in link has expired. Please sign in again.');
            const decoded: any = verifySession(handoff.token);
            if (!decoded) throw new Error('This sign-in link has expired. Please sign in again.');
            const user = await db.user.findUnique({ where: { id: decoded.id } });
            if (!user) throw new Error('Account not found');
            return { token: handoff.token, user: toGqlUser(user), requires2fa: false };
        },
        createCompanyWorkspace: async (_: any, { company_name, kind = 'company', teams }: any, { user, res, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            if (kind !== 'company' && kind !== 'individual') throw new Error('Invalid workspace kind');
            const fullName = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim();
            const name = (company_name ?? '').trim() || (kind === 'individual' ? fullName || user.username || 'Personal' : '');
            if (!name) throw new Error('Company name is required');
            // Company data is split per team and writes need one, so a company starts with at least one.
            const teamNames = kind === 'company' ? [...new Set<string>((teams ?? []).map((t: string) => t.trim()).filter(Boolean))] : [];
            if (kind === 'company' && teamNames.length === 0) throw new Error('Add at least one team');
            if (teamNames.length > 50 || teamNames.some((t) => t.length > 100)) throw new Error('Up to 50 teams of 100 characters each — add more later from the team picker in the header.');
            if (await hasCompany(user.id)) throw new Error('You already belong to a company.');
            const updated = await createCompanyAndGrantOwnership(user, name, kind, teamNames);
            // The same session carries on; its token already names the user.
            const token = bearerToken(req) ?? await issueSession(updated.id, req);
            setAuthCookie(res, token);
            return { token, user: toGqlUser(updated) };
        },
        createUser: async (_: any, { email, username, first_name, last_name, password, mobile_number, role_id, permission_id }: any, { user, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            if (permission_id) await assertCanActOn(user, permission_id, null);
            await assertPasswordAllowed(password);
            const hashedPassword = await bcrypt.hash(password, 10);
            const created = await db.user.create({
                data: {
                    email, username, first_name, last_name,
                    password: hashedPassword,
                    mobile_number: mobile_number || null,
                    role_id: role_id || null,
                    permission_id: permission_id || null,
                    email_verified: true,
                },
                include: { role: true, permission: true },
            });
            await logAudit({
                actor: user, action: 'create', entity: 'User',
                entity_id: created.id,
                target_label: `${created.first_name} ${created.last_name} (${created.username})`,
                route_path: `/security/users/view/${created.id}`,
                changes: {
                    after: {
                        email, username, first_name, last_name,
                        mobile_number: mobile_number || null,
                        role_id: role_id || null,
                        permission_id: permission_id || null,
                    },
                },
                ip_address: getClientIp(req),
            });
            return toGqlUser(created);
        },
        updateUser: async (_: any, { id, isActive, roleId, permissionId, profileRoleId, profilePermissionId }: any, { user, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const target = await db.user.findUnique({ where: { id } });
            if (!target) throw new Error('User not found');
            await assertCanActOn(user, target.permission_id, null);
            if (permissionId) await assertCanActOn(user, permissionId, null);
            const updated = await db.user.update({
                where: { id },
                data: {
                    ...(isActive             !== undefined && { is_active:            isActive }),
                    ...(roleId               !== undefined && { role_id:              roleId }),
                    ...(permissionId         !== undefined && { permission_id:        permissionId }),
                    ...(profileRoleId        !== undefined && { profile_role_id:       profileRoleId }),
                    ...(profilePermissionId  !== undefined && { profile_permission_id: profilePermissionId }),
                },
            });
            await logAudit({
                actor: user, action: 'update', entity: 'User',
                entity_id: id,
                target_label: `${target.first_name} ${target.last_name} (${target.username})`,
                route_path: `/security/users/view/${id}`,
                changes: {
                    before: {
                        is_active: target.is_active, role_id: target.role_id, permission_id: target.permission_id,
                        profile_role_id: target.profile_role_id, profile_permission_id: target.profile_permission_id,
                    },
                    after: {
                        is_active: isActive ?? target.is_active,
                        role_id: roleId ?? target.role_id,
                        permission_id: permissionId ?? target.permission_id,
                        profile_role_id: profileRoleId ?? target.profile_role_id,
                        profile_permission_id: profilePermissionId ?? target.profile_permission_id,
                    },
                },
                ip_address: getClientIp(req),
            });
            return toGqlUser(updated);
        },
        deleteUser: async (_: any, { id }: any, { user, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const target = await db.user.findUnique({ where: { id } });
            if (!target) throw new Error('User not found');
            await assertCanActOn(user, target.permission_id, null);
            await db.user.delete({ where: { id } });
            await logAudit({
                actor: user, action: 'delete', entity: 'User',
                entity_id: id,
                target_label: `${target.first_name} ${target.last_name} (${target.username})`,
                route_path: null,
                changes: {
                    before: {
                        email: target.email, username: target.username,
                        role_id: target.role_id, permission_id: target.permission_id,
                        is_active: target.is_active,
                    },
                },
                ip_address: getClientIp(req),
            });
            return true;
        },
        createPayment: async (_: any, { user_id, amount, currency, method, status, reference, notes }: any, { user, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const targetUser = await db.user.findUnique({ where: { id: user_id } });
            const created = await db.payment.create({
                data: {
                    user_id, amount, currency: currency || 'USD',
                    method: method || 'cash', status: status || 'pending',
                    reference: reference || null, notes: notes || null,
                },
            });
            const label = targetUser
                ? `${targetUser.first_name} ${targetUser.last_name} — ${currency || 'USD'} ${amount}`
                : `${currency || 'USD'} ${amount}`;
            await logAudit({ actor: user, action: 'create', entity: 'Payment', entity_id: created.id, target_label: label, route_path: `/security/users/view/${user_id}`, changes: { after: { user_id, amount, currency: currency || 'USD', method: method || 'cash', status: status || 'pending', reference: reference || null } }, ip_address: req ? getClientIp(req) : null });
            return created;
        },
        updatePayment: async (_: any, { id, ...data }: any, { user, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const before = await db.payment.findUnique({ where: { id }, include: { user: true } });
            const updated = await db.payment.update({ where: { id }, data });
            const label = before?.user
                ? `${(before.user as any).first_name} ${(before.user as any).last_name} — payment ${id.slice(0, 8)}`
                : id;
            await logAudit({ actor: user, action: 'update', entity: 'Payment', entity_id: id, target_label: label, route_path: before?.user_id ? `/security/users/view/${before.user_id}` : null, changes: before ? { before, after: updated } : null, ip_address: req ? getClientIp(req) : null });
            return updated;
        },
        deletePayment: async (_: any, { id }: any, { user, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const target = await db.payment.findUnique({ where: { id }, include: { user: true } });
            await db.payment.delete({ where: { id } });
            const label = target?.user
                ? `${(target.user as any).first_name} ${(target.user as any).last_name} — payment ${id.slice(0, 8)}`
                : id;
            await logAudit({ actor: user, action: 'delete', entity: 'Payment', entity_id: id, target_label: label, route_path: null, changes: target ? { before: { user_id: target.user_id, amount: target.amount, currency: target.currency, method: target.method, status: target.status, reference: target.reference } } : null, ip_address: req ? getClientIp(req) : null });
            return true;
        },
        upsertUserInfoLocation: async (_: any, { user_id, address, city, state, country, postal_code, latitude, longitude }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            return db.userInfoLocation.upsert({
                where: { user_id },
                update: {
                    address: address ?? null,
                    city: city ?? null,
                    state: state ?? null,
                    country: country ?? null,
                    postal_code: postal_code ?? null,
                    latitude: latitude ?? null,
                    longitude: longitude ?? null,
                },
                create: {
                    user_id,
                    address: address ?? null,
                    city: city ?? null,
                    state: state ?? null,
                    country: country ?? null,
                    postal_code: postal_code ?? null,
                    latitude: latitude ?? null,
                    longitude: longitude ?? null,
                },
            });
        },
        createBranch: async (_: any, { name, code, address }: any, { user, req }: Context) => {
            name = String(name ?? '').trim();
            if (!name || name.length > 100) throw new Error('A team name is required (up to 100 characters).');
            const company_id = getCompanyId();
            // The creator joins the team, so it shows in their team picker (myTeams) straight away.
            const created = await db.$transaction(async (tx: any) => {
                const branch = await tx.branch.create({ data: { company_id, name, code: code || null, address: address || null }, include: { roles: true } });
                const member = company_id ? await tx.userCompanyRole.findUnique({ where: { user_id_company_id: { user_id: user!.id, company_id } }, select: { id: true } }) : null;
                if (member) await tx.memberBranch.create({ data: { member_id: member.id, branch_id: branch.id } });
                return branch;
            });
            await logAudit({ actor: user, action: 'create', entity: 'Branch', entity_id: created.id, target_label: name, route_path: null, changes: { after: { name, code: code || null, address: address || null } }, ip_address: req ? getClientIp(req) : null });
            return created;
        },
        updateBranch: async (_: any, { id, ...data }: any, { user, req }: Context) => {
            const before = await db.branch.findUnique({ where: { id } });
            const updated = await db.branch.update({ where: { id }, data, include: { roles: true } });
            await logAudit({ actor: user, action: 'update', entity: 'Branch', entity_id: id, target_label: before?.name ?? id, route_path: null, changes: before ? { before, after: updated } : null, ip_address: req ? getClientIp(req) : null });
            return updated;
        },
        deleteBranch: async (_: any, { id }: any, { user, req }: Context) => {
            const target = await db.branch.findUnique({ where: { id } });
            await db.branch.delete({ where: { id } });
            await logAudit({ actor: user, action: 'delete', entity: 'Branch', entity_id: id, target_label: target?.name ?? id, route_path: null, changes: target ? { before: { name: target.name, code: target.code, address: target.address } } : null, ip_address: req ? getClientIp(req) : null });
            return true;
        },
        assignBranchToRole: async (_: any, { role_id, branch_id }: any) => {
            return db.roleBranch.upsert({
                where: { role_id_branch_id: { role_id, branch_id } },
                update: {},
                create: { role_id, branch_id },
                include: { role: true, branch: true },
            });
        },
        removeBranchFromRole: async (_: any, { role_id, branch_id }: any) => {
            await db.roleBranch.deleteMany({ where: { role_id, branch_id } });
            return true;
        },
        updateProfile: async (_: any, { first_name, last_name, username, mobile_number, bio, location, company, blog, language, display_name }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            // Only a language the administrator has switched on (Settings > General).
            if (language !== undefined) { normalizeLanguage(language); await assertLanguageEnabled(language); }
            const updated = await db.user.update({
                where: { id: user.id },
                data: {
                    ...(first_name !== undefined && { first_name }),
                    ...(last_name !== undefined && { last_name }),
                    ...(username !== undefined && { username }),
                    ...(mobile_number !== undefined && { mobile_number: mobile_number || null }),
                    ...(bio !== undefined && { bio: bio || null }),
                    ...(location !== undefined && { location: location || null }),
                    ...(company !== undefined && { company: company || null }),
                    ...(blog !== undefined && { blog: blog || null }),
                    ...(language !== undefined && { language: normalizeLanguage(language) }),
                    // Binder #56: shown to learners and families instead of the full name; empty clears it.
                    ...(display_name !== undefined && { display_name: String(display_name ?? '').trim().replace(/\s+/g, ' ').slice(0, 60) || null }),
                },
                include: { role: true, permission: true },
            });
            return toGqlUser(updated);
        },
        requestPasswordReset: async (_: any, { email }: any) => (await import('../platform/core/auth/password-reset.js')).requestPasswordReset(email),
        resetPassword: async (_: any, { token, password }: any) => (await import('../platform/core/auth/password-reset.js')).resetPassword(token, password),
        changePassword: async (_: any, { current_password, new_password }: any, { user, req, sessionId }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const dbUser = await db.user.findUnique({ where: { id: user.id } });
            if (!dbUser?.password) throw new Error('No password set on this account.');
            const valid = await bcrypt.compare(current_password, dbUser.password);
            if (!valid) throw new Error('Current password is incorrect.');
            await assertPasswordAllowed(new_password, { userId: user.id, currentHash: dbUser.password });
            const hashed = await bcrypt.hash(new_password, 10);
            await db.user.update({ where: { id: user.id }, data: { password: hashed } });
            // The retired hash joins the last-5 history, so it can't come straight back.
            await recordPasswordHash(user.id, dbUser.password);
            // Whoever knew the old password is signed out everywhere but here.
            const ended = await revokeSessions(user.id, { except: sessionId });
            await logAudit({ actor: user, action: 'update', entity: 'User', entity_id: user.id, target_label: `Password changed; ${ended} other session(s) signed out`, route_path: '/profile', changes: null, ip_address: getClientIp(req) });
            void sendSecurityAlert(dbUser.email, 'Your password was changed', 'Your account password was just changed and your other devices were signed out.');
            return true;
        },
        generateTotpSecret: async (_: any, __: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            await assertTwoFaMethodAllowed('totp');
            const secret = generateSecret({ length: 20 });
            await db.user.update({
                where: { id: user.id },
                data: { totp_secret: secret, totp_verified: false },
            });
            const appName = 'Workstation';
            const otpauth = generateURI({ issuer: appName, label: user.email, secret, strategy: 'totp' });
            const qrCodeDataUrl = await QRCode.toDataURL(otpauth);
            return { secret, qrCodeDataUrl };
        },
        confirmTotp: async (_: any, { code }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const dbUser = await db.user.findUnique({ where: { id: user.id } });
            if (!dbUser?.totp_secret) throw new Error('No TOTP secret found. Generate one first.');
            const valid = verifySync({ token: code, secret: dbUser.totp_secret, strategy: 'totp' });
            if (!valid.valid) throw new Error('Invalid TOTP code.');
            await db.user.update({
                where: { id: user.id },
                data: { totp_verified: true, two_fa_enabled: true, two_fa_method: 'totp' },
            });
            void sendSecurityAlert(dbUser.email, 'Two-step sign-in turned on', 'Two-step sign-in with an authenticator app was just turned on for your account.');
            return true;
        },
        setTwoFa: async (_: any, { enabled, method }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            if (!enabled) await assertTwoFaOptional(user);
            // Switching to email codes needs them allowed (Settings > Auth Policy); an authenticator was checked at setup.
            if (enabled && (method ?? 'email') === 'email' && user.two_fa_method !== 'email') await assertTwoFaMethodAllowed('email');
            if (enabled && method === 'totp') {
                const dbUser = await db.user.findUnique({ where: { id: user.id } });
                if (!dbUser?.totp_verified) throw new Error('Confirm TOTP setup first.');
            }
            await db.user.update({
                where: { id: user.id },
                data: {
                    two_fa_enabled: enabled,
                    two_fa_method: enabled ? (method ?? 'email') : null,
                },
            });
            if (!enabled) await clearBackupCodes(user.id);
            void sendSecurityAlert(user.email, enabled ? 'Two-step sign-in turned on' : 'Two-step sign-in turned off',
                enabled ? 'Two-step sign-in was just turned on for your account.' : 'Two-step sign-in was just turned off for your account.');
            return true;
        },
        // Binder #56: a new profile photo (through the private file store), or none.
        startProfilePhotoUpload: (_: any, { input }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            return startPhotoUpload(user, input ?? {});
        },
        removeProfilePhoto: async (_: any, __: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            await db.user.update({ where: { id: user.id }, data: { profile_image_path: null } });
            return true;
        },
        /**
         * #58 Move to a new authenticator (a new phone). The new key waits in a short-lived signed token, not on the
         * account, so the old app keeps working until the new one's code is confirmed; stopping halfway changes nothing.
         * Both steps need a fresh password check (step-up), so a borrowed session can't move it and lock the owner out.
         */
        startAuthenticatorMove: async (_: any, __: any, { user, sessionId }: Context) => {
            if (!user) throw new Error('Not authenticated');
            if (user.two_fa_method !== 'totp' || !user.two_fa_enabled) throw new Error('Moving only applies to an authenticator app that is turned on.');
            await assertTwoFaMethodAllowed('totp');
            await requireStepUp(sessionId);
            const secret = generateSecret({ length: 20 });
            const qrCodeDataUrl = await QRCode.toDataURL(generateURI({ issuer: 'Workstation', label: user.email, secret, strategy: 'totp' }));
            const pending = jwt.sign({ id: user.id, purpose: 'totp_move', secret }, config.jwtSecret, { expiresIn: '15m' });
            return { secret, qrCodeDataUrl, pending };
        },
        finishAuthenticatorMove: async (_: any, { pending, code }: any, { user, sessionId, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            let p: any;
            try { p = jwt.verify(String(pending ?? ''), config.jwtSecret); } catch { throw new Error('This move expired. Start again.'); }
            if (p.purpose !== 'totp_move' || p.id !== user.id || typeof p.secret !== 'string') throw new Error('This move expired. Start again.');
            await requireStepUp(sessionId);
            if (!verifySync({ token: String(code ?? '').trim(), secret: p.secret, strategy: 'totp' }).valid) throw new Error('That code is not from the new app. Check the time on the phone, then try the next code.');
            await db.user.update({ where: { id: user.id }, data: { totp_secret: p.secret, totp_verified: true, two_fa_enabled: true, two_fa_method: 'totp' } });
            await logAudit({ actor: user, action: 'update', entity: 'User', entity_id: user.id, target_label: 'Moved two-step sign-in to a new authenticator app', route_path: '/profile', changes: null, ip_address: getClientIp(req) });
            void sendSecurityAlert(user.email, 'Two-step sign-in moved to a new phone', 'Your authenticator app was just moved to a new phone. The old app no longer works for signing in.');
            return true;
        },
        disableTotp: async (_: any, __: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            await assertTwoFaOptional(user);
            await clearBackupCodes(user.id);
            await db.user.update({
                where: { id: user.id },
                data: { two_fa_enabled: false, two_fa_method: null, totp_secret: null, totp_verified: false },
            });
            void sendSecurityAlert(user.email, 'Two-step sign-in turned off', 'Two-step sign-in was just turned off for your account and its backup codes were deleted.');
            return true;
        },
        /**
         * #33 "Can't use your app? Send a code by email": for a sign-in waiting on an authenticator code, email a code
         * instead. The challenge token proves the password step; one email a minute, so it can't flood an inbox.
         */
        sendTwoFaEmailCode: async (_: any, { challengeToken }: any) => {
            let payload: any;
            try { payload = jwt.verify(challengeToken, config.jwtSecret); } catch { throw new Error('Challenge expired or invalid. Sign in again.'); }
            if (payload.purpose !== '2fa_challenge') throw new Error('Invalid challenge token.');
            if (!(await twoFaPolicy()).allow_email_fallback) throw new Error('Codes by email are turned off. Use a backup code, or ask an administrator.');
            const user = await db.user.findUnique({ where: { id: payload.id }, select: { id: true, email: true, two_fa_enabled: true } });
            if (!user?.two_fa_enabled) throw new Error('Invalid challenge token.');
            const last = await db.twoFaChallenge.findFirst({ where: { user_id: user.id, purpose: 'login' }, orderBy: { created_at: 'desc' }, select: { created_at: true } });
            if (last?.created_at && Date.now() - +last.created_at < 60_000) throw new Error('A code was just sent. Check your email, or try again in a minute.');
            await emailLoginCode(user);
            return true;
        },
        verifyTwoFaChallenge: async (_: any, { challengeToken, code: rawCode, trustDevice }: any, { res, req }: Context) => {
            let payload: any;
            try {
                payload = jwt.verify(challengeToken, config.jwtSecret);
            } catch {
                throw new Error('Challenge expired or invalid.');
            }
            if (payload.purpose !== '2fa_challenge') throw new Error('Invalid challenge token.');
            const userId = payload.id;
            const dbUser = await db.user.findUnique({ where: { id: userId } });
            if (!dbUser) throw new Error('User not found.');
            await assertNotLocked(dbUser.email);
            const wrong = async (message: string) => { await recordLoginFailure(dbUser.email, userId, req); return new Error(message); };
            const code = String(rawCode ?? '').trim();
            if (looksLikeBackupCode(code)) {
                if (!(await useBackupCode(userId, code))) throw await wrong('That backup code is wrong or already used.');
                await logAudit({ actor: dbUser, action: 'update', entity: 'User', entity_id: userId, target_label: `Signed in with a backup code (${await backupCodesLeft(userId)} left)`, route_path: null, changes: null, ip_address: getClientIp(req) });
            } else if (dbUser.two_fa_method === 'totp') {
                if (!dbUser.totp_secret) throw new Error('TOTP not configured.');
                const valid = verifySync({ token: code, secret: dbUser.totp_secret, strategy: 'totp' });
                // #33 "Can't use your app?": a code emailed for this sign-in also works.
                if (!valid.valid) {
                    if (!(await twoFaPolicy()).allow_email_fallback || !(await useEmailLoginCode(userId, code))) throw await wrong('Invalid authenticator code.');
                    await logAudit({ actor: dbUser, action: 'update', entity: 'User', entity_id: userId, target_label: 'Signed in with an emailed code instead of the authenticator app', route_path: null, changes: null, ip_address: getClientIp(req) });
                }
            } else {
                if (!(await useEmailLoginCode(userId, code))) throw await wrong('Invalid or expired code.');
            }
            if (trustDevice) await trustIp(userId, getClientIp(req), 'Auto-trusted after 2FA');
            let chatRole: 'agent' | 'customer' = 'customer';
            try {
                const settings = await db.customerServiceSettings.findFirst();
                const viewRoleIds: string[] = (settings?.view_role_ids as string[]) ?? [];
                const rawTransfer = settings?.transfer_role_ids;
                const transferMap: Record<string, string[]> = (rawTransfer && !Array.isArray(rawTransfer)) ? (rawTransfer as Record<string, string[]>) : {};
                chatRole = deriveChatRole(dbUser.role_id ?? null, viewRoleIds, transferMap);
            } catch {
            }
            const token = await issueSession(userId, req, { chatRole, role_id: dbUser.role_id ?? null });
            setAuthCookie(res, token);
            return { token, user: toGqlUser(dbUser), requires2fa: false, twoFaMethod: null, challengeToken: null };
        },
        addTrustedIp: async (_: any, { ip_address, label }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            return db.userTrustedIp.upsert({
                where: { user_id_ip_address: { user_id: user.id, ip_address } },
                update: { label, last_seen: new Date() },
                create: { user_id: user.id, ip_address, label },
            });
        },
        removeTrustedIp: async (_: any, { id }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            await db.userTrustedIp.deleteMany({ where: { id, user_id: user.id } });
            return true;
        },
        stepUp: async (_: any, a: { password: string; code?: string }, { user, sessionId }: Context) => {
            if (!user) throw new Error('Not authenticated');
            return stepUp(user.id, sessionId, a.password, a.code);
        },
        logout: async (_: any, __: any, { user, sessionId }: Context) => {
            if (user && sessionId) await revokeSessions(user.id, { only: sessionId });
            return true;
        },
        revokeLoginSession: async (_: any, { id }: any, { user, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const ended = await revokeSessions(user.id, { only: String(id) });
            if (ended) await logAudit({ actor: user, action: 'update', entity: 'User', entity_id: user.id, target_label: 'Signed out a device', route_path: '/profile', changes: null, ip_address: getClientIp(req) });
            return ended > 0;
        },
        revokeOtherLoginSessions: async (_: any, __: any, { user, req, sessionId }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const ended = await revokeSessions(user.id, { except: sessionId });
            if (ended) await logAudit({ actor: user, action: 'update', entity: 'User', entity_id: user.id, target_label: `Signed out ${ended} other device(s)`, route_path: '/profile', changes: null, ip_address: getClientIp(req) });
            return ended;
        },
        generateBackupCodes: async (_: any, __: any, { user, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            if (!user.two_fa_enabled) throw new Error('Turn on two-step sign-in first.');
            const codes = await newBackupCodes(user.id);
            await logAudit({ actor: user, action: 'update', entity: 'User', entity_id: user.id, target_label: 'New 2FA backup codes', route_path: '/profile', changes: null, ip_address: getClientIp(req) });
            void sendSecurityAlert(user.email, 'New 2FA backup codes', 'A new set of backup codes was just made for your account. The old codes no longer work.');
            return codes;
        },
        // Company security policy: from which rank up everyone must use 2FA. Route-less like setCompanyApps; rank 90 here.
        setCompanySecurityPolicy: async (_: any, { require_2fa_min_rank }: any, { user, req }: Context) => {
            if (!user) throw new Error('Not authenticated');
            if (Number((user as any).permission?.hierarchy_rank ?? 0) < 90) throw new Error('Only a company administrator can change the security policy');
            const companyId = getCompanyId();
            if (!companyId) throw new Error('Select a company first');
            const before = await companyTwoFaMinRank(companyId);
            const after = await setCompanyTwoFaMinRank(companyId, require_2fa_min_rank ?? null);
            await logAudit({ actor: user, action: 'update', entity: 'Company', entity_id: companyId, target_label: after == null ? '2FA no longer required' : `2FA required from rank ${after}`, route_path: '/settings/setup', changes: { before: { require_2fa_min_rank: before }, after: { require_2fa_min_rank: after } }, ip_address: getClientIp(req) });
            return { require_2fa_min_rank: after };
        },
        markNotificationRead: async (_: any, { id }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            await db.notificationRead.upsert({
                where:  { notification_id_user_id: { notification_id: id, user_id: user.id } },
                update: { is_read: true },
                create: { notification_id: id, user_id: user.id, is_read: true, is_archived: false },
            });
            return true;
        },
        markAllNotificationsRead: async (_: any, __: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const visible = await getNotificationsForUser(user, 'unread', 9999, 0);
            for (const n of visible) {
                await db.notificationRead.upsert({
                    where:  { notification_id_user_id: { notification_id: n.id, user_id: user.id } },
                    update: { is_read: true },
                    create: { notification_id: n.id, user_id: user.id, is_read: true, is_archived: false },
                });
            }
            return true;
        },
        archiveNotification: async (_: any, { id }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            await db.notificationRead.upsert({
                where:  { notification_id_user_id: { notification_id: id, user_id: user.id } },
                update: { is_archived: true, is_read: true },
                create: { notification_id: id, user_id: user.id, is_read: true, is_archived: true },
            });
            return true;
        },
        unarchiveNotification: async (_: any, { id }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            await db.notificationRead.upsert({
                where:  { notification_id_user_id: { notification_id: id, user_id: user.id } },
                update: { is_archived: false },
                create: { notification_id: id, user_id: user.id, is_read: true, is_archived: false },
            });
            return true;
        },
        sendNotification: async (_: any, { title, message, type, url, scope, target_user_id, target_group_ids, target_role_ids }: any, { user }: Context) => {
            if (!user) throw new Error('Not authenticated');
            const { sendNotification: send } = await import('../platform/lib/notification.js');
            await send({
                title, message,
                type: type ?? 'info',
                url: url ?? undefined,
                scope,
                target_user_id: target_user_id ?? undefined,
                target_group_ids: target_group_ids ?? undefined,
                target_role_ids: target_role_ids ?? undefined,
                created_by: user.id,
            });
            const row = await db.systemNotification.findFirst({
                orderBy: { created_at: 'desc' },
                where: { created_by: user.id },
            });
            return formatNotification(row, null);
        },
    },
    Subscription: {
        userCreated: {
            subscribe: () => pubsub.asyncIterableIterator(['USER_CREATED']),
        },
        notificationReceived: {
            subscribe: (_: any, __: any, { user }: Context) => {
                if (!user) throw new Error('Not authenticated');
                return pubsub.asyncIterableIterator([
                    'NOTIFICATION_ALL',
                    `NOTIFICATION_USER_${user.id}`,
                ]);
            },
        },
    },
};
function formatNotification(n: any, read: any): any {
    return {
        id:          n.id,
        title:       n.title ?? '',
        message:     n.message ?? '',
        type:        n.type ?? 'info',
        url:         n.url ?? null,
        scope:       n.scope ?? 'all',
        created_at:  n.created_at?.toISOString() ?? new Date().toISOString(),
        is_read:     read?.is_read ?? false,
        is_archived: read?.is_archived ?? false,
    };
}
async function getNotificationsForUser(user: any, filter: string, limit: number, offset: number): Promise<any[]> {
    const userRole = user.role_id
        ? await db.securityRole.findUnique({ where: { id: user.role_id }, select: { group_id: true } })
        : null;
    const groupId = userRole?.group_id ?? null;
    const scopeFilter: any[] = [
        { scope: 'all' },
        ...(user.id ? [{ scope: 'self', target_user_id: user.id }] : []),
        ...(groupId   ? [{ scope: 'group', target_group_id: { path: '$', array_contains: groupId } }] : []),
        ...(user.role_id ? [{ scope: 'role', target_role_id: { path: '$', array_contains: user.role_id } }] : []),
    ];
    const allMatching = await db.systemNotification.findMany({
        where: { OR: scopeFilter },
        orderBy: { created_at: 'desc' },
        include: { reads: { where: { user_id: user.id } } },
    });
    let filtered = allMatching.map((n: any) => formatNotification(n, n.reads[0]));
    if (filter === 'unread')   filtered = filtered.filter((n: any) => !n.is_read && !n.is_archived);
    if (filter === 'read')     filtered = filtered.filter((n: any) => n.is_read  && !n.is_archived);
    if (filter === 'archived') filtered = filtered.filter((n: any) => n.is_archived);
    return filtered.slice(offset, offset + limit);
}
// ---- Authorization for admin mutations ------------------------------------
// Platform config (groups, routes, the Profile scope) needs rank 100. Company
// config needs rank 90 and every record it touches must belong to the active
// company; rank 100 may also edit platform-wide records, but never another company's.
type Owner = string | null | undefined; // undefined = no record to check
const ownerOf = {
    role: async (id?: string): Promise<Owner> =>
        id ? (await db.securityRole.findUnique({ where: { id }, select: { company_id: true } }))?.company_id ?? null : undefined,
    permission: async (id?: string): Promise<Owner> =>
        id ? (await db.securityPermission.findUnique({ where: { id }, select: { company_id: true } }))?.company_id ?? null : undefined,
    permissionGroup: async (id?: string): Promise<Owner> =>
        id ? (await db.securityPermissionGroup.findUnique({ where: { id }, select: { company_id: true } }))?.company_id ?? null : undefined,
    branch: async (id?: string): Promise<Owner> =>
        id ? (await db.branch.findUnique({ where: { id }, select: { company_id: true } }))?.company_id ?? null : undefined,
};
// Global (company_id = null) roles/permissions may be *assigned* by a company admin, just not edited.
const orGlobal = async (owner: Promise<Owner>): Promise<Owner> => (await owner) ?? undefined;
const active = async (): Promise<Owner> => getCompanyId();
type Guard = {
    rank: number;
    owners?: (args: any) => Promise<Owner>[];
    check?: (args: any, user: any) => Promise<void>;
};
const PLATFORM: Guard = { rank: 100 };
const noHigherRank = (rank: unknown, user: any) => assertCanActOn(user, null, Number(rank ?? 0));
const MUTATION_GUARDS: Record<string, Guard> = {
    createSecurityGroup: PLATFORM,
    updateSecurityGroup: PLATFORM,
    deleteSecurityGroup: PLATFORM,
    createSecurityRoute: PLATFORM,
    updateSecurityRoute: PLATFORM,
    deleteSecurityRoute: PLATFORM,
    createProfilePermission: PLATFORM,
    updateProfilePermission: PLATFORM,
    deleteProfilePermission: PLATFORM,
    createProfileRole: PLATFORM,
    updateProfileRole: PLATFORM,
    deleteProfileRole: PLATFORM,
    createProfileRoute: PLATFORM,
    updateProfileRoute: PLATFORM,
    deleteProfileRoute: PLATFORM,
    upsertProfileAccessPermission: PLATFORM,
    assignProfilePermissionToRole: PLATFORM,
    removeProfilePermissionFromRole: PLATFORM,
    createSecurityPermission: {
        rank: 90, owners: (a) => [active(), orGlobal(ownerOf.permissionGroup(a.permission_group_id))],
        check: (a, u) => noHigherRank(a.hierarchy_rank, u),
    },
    updateSecurityPermission: {
        rank: 90, owners: (a) => [ownerOf.permission(a.id), orGlobal(ownerOf.permissionGroup(a.permission_group_id))],
        check: async (a, u) => { if (a.hierarchy_rank != null) await noHigherRank(a.hierarchy_rank, u); },
    },
    deleteSecurityPermission: { rank: 90, owners: (a) => [ownerOf.permission(a.id)] },
    createSecurityPermissionGroup: { rank: 90, owners: () => [active()] },
    updateSecurityPermissionGroup: { rank: 90, owners: (a) => [ownerOf.permissionGroup(a.id)] },
    deleteSecurityPermissionGroup: { rank: 90, owners: (a) => [ownerOf.permissionGroup(a.id)] },
    createSecurityRole: { rank: 90, owners: () => [active()] },
    updateSecurityRole: { rank: 90, owners: (a) => [ownerOf.role(a.id), orGlobal(ownerOf.permissionGroup(a.permission_group_id))] },
    setPermissionInviteRoles: { rank: 90, owners: (a) => [ownerOf.role(a.role_id), ...(a.invite_role_ids ?? []).map((id: string) => orGlobal(ownerOf.role(id)))] },
    deleteSecurityRole: { rank: 90, owners: (a) => [ownerOf.role(a.id)] },
    upsertAccessPermission: { rank: 90, owners: (a) => [ownerOf.permission(a.permission_id)] },
    assignPermissionToRole: {
        rank: 90, owners: (a) => [ownerOf.role(a.role_id), orGlobal(ownerOf.permission(a.permission_id))],
        check: (a, u) => assertCanActOn(u, a.permission_id),
    },
    removePermissionFromRole: { rank: 90, owners: (a) => [ownerOf.role(a.role_id)] },
    assignUserCompanyRole: {
        rank: 90, owners: (a) => [active(), orGlobal(ownerOf.role(a.role_id)), orGlobal(ownerOf.permission(a.permission_id))],
        check: (a, u) => assertCanActOn(u, a.permission_id),
    },
    createBranch: { rank: 90, owners: () => [active()] },
    updateBranch: { rank: 90, owners: (a) => [ownerOf.branch(a.id)] },
    deleteBranch: { rank: 90, owners: (a) => [ownerOf.branch(a.id)] },
    assignBranchToRole: { rank: 90, owners: (a) => [ownerOf.role(a.role_id), ownerOf.branch(a.branch_id)] },
    removeBranchFromRole: { rank: 90, owners: (a) => [ownerOf.role(a.role_id), ownerOf.branch(a.branch_id)] },
};
for (const [name, guard] of Object.entries(MUTATION_GUARDS)) {
    const resolver = (resolvers.Mutation as Record<string, any>)[name];
    if (!resolver) throw new Error(`MUTATION_GUARDS: no mutation named "${name}"`);
    (resolvers.Mutation as Record<string, any>)[name] = async (parent: any, args: any, ctx: Context, info: any) => {
        const user = ctx.user;
        if (!user) throw new Error('Not authenticated');
        const rank = Number((user as any).permission?.hierarchy_rank ?? 0);
        if (rank < guard.rank) throw new Error('Permission denied');
        const company = getCompanyId();
        const owners = await Promise.all(guard.owners?.(args) ?? []);
        if (!owners.every((o) => canTouchOwner(rank, company, o))) {
            throw new Error('Permission denied: that record belongs to another company or is platform-wide');
        }
        await guard.check?.(args, user);
        return resolver(parent, args, ctx, info);
    };
}
export default resolvers;
