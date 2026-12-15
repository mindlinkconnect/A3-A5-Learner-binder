// Staff & roles (docs/BINDER-PLAN.md W7; mockup #52, #82, #51; SECURITY-PHASES S2.6, S3.5). Administrators (rank 90)
// invite staff and give each person roles with a scope and dates: a homeroom class (applied on its first day and ended on
// its last by the hourly job) or a school role. Restricted roles count only while the person has 2-step sign-in on.
// Access reviews confirm, role by role, that people still need restricted access. The audit view shows who viewed,
// shared, exported or broke glass, for the safeguarding lead, the DPO and administrators. Entries can't be changed.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import prisma from '../../db.js';
import { config } from '@tracker/platform/config/index.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { sendNotification } from '@tracker/platform/lib/notification.js';
import { assertPasswordAllowed } from '@tracker/platform/core/auth/security.js';
import { requireStepUp } from '@tracker/platform/core/auth/security.js';
import { jsonify, requireRank, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, dateStr, oneOf, rankOf, text, userNames } from './service.js';
import { RESTRICTED_ROLES, activeRole, roleTwoFaRule, rolesOf } from './safeguarding.js';
import { auditIn, mail } from './family.js';
import { copyJoined, type Joined } from '@tracker/platform/core/org/membership.js';
import { askOwner } from '@tracker/platform/core/requests/index.js';
import { copyNow } from '@tracker/platform/core/replica/index.js';
import { setSchoolSettings } from './school.js';

const DAY = 864e5;
const INVITE_DAYS = 7;
/** An access review is due when a restricted role hasn't been confirmed for this long (S2.6). */
export const REVIEW_DAYS = 90;
export const INVITE_KINDS = ['homeroom', 'guidance', 'safeguarding_lead', 'hr', 'admin'] as const;
/** What each kind of invite gives: the permission tier, and the school role (if any). */
const KIND: Record<(typeof INVITE_KINDS)[number], { tier: string; role: string | null }> = {
    homeroom: { tier: 'Employee', role: null }, guidance: { tier: 'Employee', role: 'counselor' }, safeguarding_lead: { tier: 'Employee', role: 'safeguarding_lead' },
    hr: { tier: 'Manager', role: null }, admin: { tier: 'Administrator', role: null },
};
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const today = () => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
const utcDay = (s: string) => new Date(`${s}T00:00:00Z`);
const optDay = (v: unknown, label: string) => (v ? utcDay(dateStr(v, label)) : null);

/** The Binder's Member role and a permission tier (prisma/seed.ts). */
async function binderRole(tier: string) {
    const role = await prisma.securityRole.findFirst({ where: { name: 'Member', company_id: null, group: { domain: 'binder' } }, select: { id: true, group_id: true } });
    const perm = await prisma.securityPermission.findFirst({ where: { name: tier, company_id: null, is_active: true }, select: { id: true } });
    if (!role?.group_id || !perm) throw new Error("The Binder isn't set up yet: run the seed (prisma/seed.ts)");
    return { role_id: role.id, group_id: role.group_id, permission_id: perm.id };
}

// ================= the staff list (#52) =================
/** The school's members who use the Binder app (staff, not families). */
async function binderUsers(companyId: string) {
    const binder = await prisma.securityGroup.findFirst({ where: { domain: 'binder' }, select: { id: true } });
    return prisma.userCompanyRole.findMany({
        where: { company_id: companyId, user: { is_active: 1, OR: [{ role: { group_id: binder?.id } }, { parked_roles: { some: { group_id: binder?.id } } }] } },
        select: { user: { select: { id: true, first_name: true, last_name: true, email: true, two_fa_enabled: true, permission: { select: { name: true } } } } },
    });
}
export async function binderMembers(companyId: string) {
    return (await binderUsers(companyId)).map(({ user: u }) => ({ id: u.id, name: `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email }));
}
export async function listStaff(ctx: Ctx) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    const members = await binderUsers(companyId);
    const ids = members.map((m) => m.user.id);
    const [classes, roles, pending, invites, rule] = await Promise.all([
        prisma.binderClassStaff.findMany({ where: { user_id: { in: ids }, class: { company_id: companyId } }, select: { user_id: true, class: { select: { id: true, name: true } } } }),
        prisma.binderStaffRole.findMany({ where: { company_id: companyId, user_id: { in: ids }, revoked_at: null, OR: [{ ends_on: null }, { ends_on: { gte: today() } }] } }),
        prisma.binderStaffAssignment.findMany({ where: { company_id: companyId, user_id: { in: ids }, ended_at: null } }),
        prisma.binderStaffInvite.findMany({ where: { company_id: companyId, used_at: null, expires_at: { gt: new Date() } }, orderBy: { created_at: 'desc' } }),
        roleTwoFaRule(companyId),
    ]);
    const classNames = new Map((await prisma.binderClass.findMany({ where: { company_id: companyId }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));
    const reviewBefore = new Date(Date.now() - REVIEW_DAYS * DAY);
    const staff = members.map(({ user: u }) => {
        const mine = roles.filter((r) => r.user_id === u.id);
        return {
            id: u.id, name: `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email, email: u.email, tier: u.permission?.name ?? null, two_fa: u.two_fa_enabled,
            classes: classes.filter((c) => c.user_id === u.id).map((c) => c.class),
            assignments: pending.filter((a) => a.user_id === u.id).map((a) => ({ id: a.id, class_id: a.class_id, class_name: classNames.get(a.class_id) ?? 'A removed class', starts_on: a.starts_on, ends_on: a.ends_on, applied: !!a.applied_at })),
            roles: mine.map((r) => ({
                id: r.id, role: r.role, starts_on: r.starts_on, ends_on: r.ends_on, reviewed_at: r.reviewed_at,
                waiting_two_fa: rule && RESTRICTED_ROLES.includes(r.role) && !u.two_fa_enabled,
                review_due: RESTRICTED_ROLES.includes(r.role) && (!r.reviewed_at || r.reviewed_at < reviewBefore),
            })),
        };
    }).sort((a, b) => a.name.localeCompare(b.name));
    return jsonify({
        can_edit: rankOf(user) >= 90, two_fa_rule: rule, staff,
        invites: invites.map((i) => ({ id: i.id, name: i.name, email: i.email, kind: i.kind, class_name: i.class_id ? classNames.get(i.class_id) ?? null : null, starts_on: i.starts_on, expires_at: i.expires_at })),
        reviews_due: staff.reduce((n, s) => n + s.roles.filter((r) => r.review_due).length, 0),
    });
}

// ================= homeroom assignments with dates =================
/** Applies assignments whose first day has come and ends those whose last day has passed. */
export async function applyStaffAssignments() {
    const t = today();
    const start = await prisma.binderStaffAssignment.findMany({ where: { applied_at: null, ended_at: null, starts_on: { lte: t } } });
    for (const a of start) {
        await prisma.$transaction(async (tx) => {
            const { count } = await tx.binderStaffAssignment.updateMany({ where: { id: a.id, applied_at: null }, data: { applied_at: new Date() } });
            if (count) await tx.binderClassStaff.upsert({ where: { class_id_user_id: { class_id: a.class_id, user_id: a.user_id } }, update: {}, create: { company_id: a.company_id, class_id: a.class_id, user_id: a.user_id } });
        });
    }
    const end = await prisma.binderStaffAssignment.findMany({ where: { ended_at: null, ends_on: { lt: t } } });
    for (const a of end) {
        await prisma.$transaction(async (tx) => {
            const { count } = await tx.binderStaffAssignment.updateMany({ where: { id: a.id, ended_at: null }, data: { ended_at: new Date() } });
            if (count) await tx.binderClassStaff.deleteMany({ where: { class_id: a.class_id, user_id: a.user_id } });
        });
    }
    return start.length + end.length;
}
async function member(companyId: string, userId: string) {
    if (!(await prisma.userCompanyRole.findFirst({ where: { company_id: companyId, user_id: userId } }))) throw new Error('They must be a member of this school');
}
/** Rank 90: a class for a teacher from a day, until a day or no end (#82 "Add role"). */
export async function assignHomeroom(ctx: Ctx, input: any) {
    const user = requireRank(ctx, 90);
    const companyId = companyOf(ctx);
    const userId = String(input?.user_id ?? '');
    await member(companyId, userId);
    const cls = await prisma.binderClass.findFirst({ where: { id: String(input?.class_id ?? ''), company_id: companyId, is_active: true } });
    if (!cls) throw new Error('Class not found');
    const starts_on = optDay(input?.starts_on, 'From') ?? today();
    const ends_on = optDay(input?.ends_on, 'Until');
    if (ends_on && ends_on < starts_on) throw new Error('The end date is before the start date');
    await prisma.$transaction(async (tx) => {
        const a = await tx.binderStaffAssignment.create({ data: { company_id: companyId, user_id: userId, class_id: cls.id, starts_on, ends_on, created_by_id: user.id } });
        await emitAudit({ actor: user, action: 'role_grant', entity: 'BinderStaffAssignment', entity_id: a.id, target_label: `Homeroom ${cls.name} to ${(await userNames([userId])).get(userId)} from ${starts_on.toISOString().slice(0, 10)}`, route_path: '/binder/staff' }, tx);
    });
    await applyStaffAssignments();
    return listStaff(ctx);
}
/** What a staff invite (or an approved request to join) gives: the kind, its class for a homeroom, and the dates. */
async function staffChoice(companyId: string, input: any) {
    const kind = oneOf(input?.kind, INVITE_KINDS, 'Role');
    const cls = kind === 'homeroom' ? await prisma.binderClass.findFirst({ where: { id: String(input?.class_id ?? ''), company_id: companyId, is_active: true } }) : null;
    if (kind === 'homeroom' && !cls) throw new Error('Pick the class');
    const starts_on = optDay(input?.starts_on, 'From') ?? today();
    const ends_on = optDay(input?.ends_on, 'Until');
    if (ends_on && ends_on < starts_on) throw new Error('The end date is before the start date');
    return { kind, cls, starts_on, ends_on };
}
/** Rank 90: ends a homeroom today (the teacher leaves the class list at once). */
export async function endHomeroom(ctx: Ctx, userId: string, classId: string) {
    const user = requireRank(ctx, 90);
    const companyId = companyOf(ctx);
    const cls = await prisma.binderClass.findFirst({ where: { id: classId, company_id: companyId } });
    if (!cls) throw new Error('Class not found');
    await prisma.$transaction(async (tx) => {
        await tx.binderStaffAssignment.updateMany({ where: { user_id: userId, class_id: classId, ended_at: null }, data: { ended_at: new Date(), ends_on: today() } });
        await tx.binderClassStaff.deleteMany({ where: { class_id: classId, user_id: userId } });
        await emitAudit({ actor: user, action: 'role_revoke', entity: 'BinderStaffAssignment', entity_id: classId, target_label: `Homeroom ${cls.name} ended for ${(await userNames([userId])).get(userId)}`, route_path: '/binder/staff' }, tx);
    });
    return listStaff(ctx);
}

// ================= access reviews (S2.6) and the 2-step rule =================
/** Rank 90 with a re-check: keep (confirm the person still needs it) or end a restricted role. */
export async function reviewRole(ctx: Ctx, id: string, keep: boolean) {
    const user = requireRank(ctx, 90);
    await requireStepUp((ctx as any).sessionId);
    const companyId = companyOf(ctx);
    const r = await prisma.binderStaffRole.findFirst({ where: { id, company_id: companyId, revoked_at: null } });
    if (!r) throw new Error('Role not found');
    if (r.user_id === user.id) throw new Error('Someone else reviews your own access');
    await prisma.$transaction(async (tx) => {
        await tx.binderStaffRole.update({ where: { id }, data: keep ? { reviewed_at: new Date(), reviewed_by_id: user.id } : { revoked_at: new Date(), revoked_by_id: user.id } });
        await emitAudit({ actor: user, action: keep ? 'update' : 'role_revoke', entity: 'BinderStaffRole', entity_id: id, target_label: `Access review: ${r.role} for ${(await userNames([r.user_id])).get(r.user_id)} ${keep ? 'kept' : 'ended'}`, route_path: '/binder/staff' }, tx);
    });
    return listStaff(ctx);
}
/** Rank 90 with a re-check: whether restricted roles need 2-step sign-in at this school (on by default). */
export async function setRoleTwoFaRule(ctx: Ctx, on: boolean) {
    const user = requireRank(ctx, 90);
    await requireStepUp((ctx as any).sessionId);
    const companyId = companyOf(ctx);
    await setSchoolSettings(companyId, { binder_role_2fa: !!on });
    await emitAudit({ actor: user, action: 'update', entity: 'Company', entity_id: companyId, target_label: `Restricted roles need 2-step sign-in: ${on ? 'on' : 'off'}`, route_path: '/binder/staff' });
    return listStaff(ctx);
}

// ================= invites (#82) =================
/** Rank 90: invites a new person by school email with one role, its scope and dates. The link works once, for 7 days. */
export async function inviteStaff(ctx: Ctx, input: any) {
    const user = requireRank(ctx, 90);
    const companyId = companyOf(ctx);
    const { kind, cls, starts_on, ends_on } = await staffChoice(companyId, input);
    const name = text(input?.name, 150, 'Name', true)!;
    const email = text(input?.email, 200, 'School email', true)!.toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('That email address is not valid');
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing && (await prisma.userCompanyRole.findFirst({ where: { company_id: companyId, user_id: existing.id } }))) throw new Error('They are already staff here: add the role on their row instead');
    const site = config.corsOrigin[0];
    if (!site) throw new Error('CORS_ORIGIN is not set, so emailed links have no address');
    const code = crypto.randomBytes(24).toString('base64url');
    const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { name: true } });
    const inv = await prisma.$transaction(async (tx) => {
        await tx.binderStaffInvite.updateMany({ where: { company_id: companyId, email, used_at: null }, data: { expires_at: new Date() } });
        const inv = await tx.binderStaffInvite.create({ data: { company_id: companyId, name, email, kind, class_id: cls?.id ?? null, starts_on, ends_on, code_hash: sha256(code), expires_at: new Date(Date.now() + INVITE_DAYS * DAY), invited_by_id: user.id } });
        await emitAudit({ actor: user, action: 'create', entity: 'BinderStaffInvite', entity_id: inv.id, target_label: `Invited ${name} (${kind}${cls ? ` · ${cls.name}` : ''})`, route_path: '/binder/staff' }, tx);
        return inv;
    });
    const twoFa = KIND[kind].role && RESTRICTED_ROLES.includes(KIND[kind].role!) && (await roleTwoFaRule(companyId));
    try {
        await mail(email, `You're invited to the Learner Binder at ${company.name}`, `<p>Hello ${esc(name)},</p>
            <p>You're invited to the Learner Binder at <b>${esc(company.name)}</b>.</p>
            <p><a href="${esc(`${site}/staff-invite?code=${code}`)}">Accept the invitation</a></p>
            <p>This link works once and expires in ${INVITE_DAYS} days.${twoFa ? ' Your role needs 2-step sign-in: turn it on in your account right after your first sign-in.' : ''}</p>
            <p style="color:#666">We will never ask for your password by email.</p>`);
    } catch (e: any) {
        await prisma.binderStaffInvite.update({ where: { id: inv.id }, data: { expires_at: new Date() } });
        throw new Error(`Could not send the invitation email: ${e.message}`);
    }
    return listStaff(ctx);
}
async function openInvite(code: string) {
    const inv = await prisma.binderStaffInvite.findUnique({ where: { code_hash: sha256(String(code ?? '')) } });
    if (!inv || inv.used_at || inv.expires_at <= new Date()) throw new Error('This invitation has expired or was already used. Ask the school office for a new one.');
    return inv;
}
/** Public: what an invite is for. */
export async function staffInvitePreview(code: string) {
    const inv = await openInvite(code);
    const [company, account, cls] = await Promise.all([
        prisma.company.findUnique({ where: { id: inv.company_id }, select: { name: true } }),
        prisma.user.findUnique({ where: { email: inv.email }, select: { id: true } }),
        inv.class_id ? prisma.binderClass.findUnique({ where: { id: inv.class_id }, select: { name: true } }) : null,
    ]);
    const role = KIND[inv.kind as keyof typeof KIND]?.role;
    return { company_name: company?.name ?? '', name: inv.name, email: inv.email, kind: inv.kind, class_name: cls?.name ?? null, starts_on: inv.starts_on, has_account: !!account, needs_two_fa: !!role && RESTRICTED_ROLES.includes(role) && (await roleTwoFaRule(inv.company_id)) };
}
/** Public: makes (or links) the account, joins the school, and sets up the role with its scope and dates. */
export async function acceptStaffInvite(code: string, input: any) {
    if (input?.agree !== true) throw new Error('Agree to the terms to continue');
    const inv = await openInvite(code);
    const k = KIND[inv.kind as keyof typeof KIND];
    const role = await binderRole(k.tier);
    const existing = await prisma.user.findUnique({ where: { email: inv.email } });
    let fresh: { password: string; first_name: string; last_name: string } | null = null;
    if (!existing) {
        const password = String(input?.password ?? '');
        await assertPasswordAllowed(password);
        const [first, ...rest] = inv.name.split(/\s+/);
        fresh = { password: await bcrypt.hash(password, 10), first_name: text(input?.first_name, 100, 'First name') ?? first, last_name: text(input?.last_name, 100, 'Last name') ?? (rest.join(' ') || '-') };
    }
    const team = await prisma.branch.findFirst({ where: { company_id: inv.company_id, is_active: true }, orderBy: { created_at: 'asc' }, select: { id: true } });
    // Claimed first so the link works once; the account and membership are admin's, and a failure there frees the link.
    const { count } = await prisma.binderStaffInvite.updateMany({ where: { id: inv.id, used_at: null }, data: { used_at: new Date() } });
    if (!count) throw new Error('This invitation has expired or was already used. Ask the school office for a new one.');
    let joined: Joined & { created: boolean };
    try {
        joined = await askOwner('admin', 'account.join', { email: inv.email, fresh, company_id: inv.company_id, group_id: role.group_id, role_id: role.role_id, permission_id: role.permission_id, branch_ids: team ? [team.id] : [] });
    } catch (e) {
        await prisma.binderStaffInvite.update({ where: { id: inv.id }, data: { used_at: null } });
        throw e;
    }
    await copyJoined(joined, role.group_id);
    const u = { id: joined.user_id };
    const userId = await prisma.$transaction(async (tx) => {
        if (inv.kind === 'homeroom' && inv.class_id) await tx.binderStaffAssignment.create({ data: { company_id: inv.company_id, user_id: u.id, class_id: inv.class_id, starts_on: inv.starts_on, ends_on: inv.ends_on, created_by_id: inv.invited_by_id } });
        // A restricted role is saved now and counts once 2-step sign-in is on (rolesOf checks).
        if (k.role) await tx.binderStaffRole.create({ data: { company_id: inv.company_id, user_id: u.id, role: k.role, starts_on: inv.starts_on, ends_on: inv.ends_on, granted_by_id: inv.invited_by_id, reviewed_at: new Date(), reviewed_by_id: inv.invited_by_id } });
        await tx.binderStaffInvite.update({ where: { id: inv.id }, data: { user_id: u.id } });
        return u.id;
    });
    await applyStaffAssignments();
    await auditIn(inv.company_id, { actor: { id: userId }, action: 'create', entity: 'BinderStaffInvite', entity_id: inv.id, target_label: `${inv.name} joined as ${inv.kind}`, route_path: '/binder/staff' });
    await sendNotification({ scope: 'self', target_user_id: inv.invited_by_id, type: 'info', title: 'A staff invite was accepted', message: `${inv.name} joined the Binder.`, url: '/binder/staff', created_by: userId }).catch(() => {});
    return { created: joined.created, email: inv.email };
}

// ================= requests to join through the school's site (Sites) =================
/** A pending request for the Binder at the active school, or an error a person can act on. */
async function openRequest(ctx: Ctx, id: string) {
    const companyId = companyOf(ctx);
    const req = await prisma.joinRequest.findFirst({ where: { id: String(id ?? ''), company_id: companyId, group: { domain: 'binder' } }, include: { user: { select: { email: true, first_name: true } } } });
    if (!req) throw new Error('Request not found');
    if (req.status !== 'pending') throw new Error('This request was already decided');
    return req;
}
/** Admin decides the request, once (two admins deciding together: the second one is told), granting the role with it. */
async function decide(id: string, status: 'approved' | 'rejected', by: string, grant?: { role_id: string; permission_id: string; branch_ids: string[] }) {
    const joined = await askOwner<Joined>('admin', 'joinRequest.decide', { id, status, decided_by_id: by, ...(grant && { grant }) });
    await copyNow('JoinRequest', [{ id }]);
    return joined;
}
/** The decision is made; a failed email doesn't undo it. */
const tell = (to: string, subject: string, html: string) => mail(to, subject, html).catch((e) => console.warn('[binder] join request email failed:', e?.message));

/** Rank 90: the active school's pending requests to join the Binder. */
export async function listBinderJoinRequests(ctx: Ctx) {
    requireRank(ctx, 90);
    const companyId = companyOf(ctx);
    const rows = await prisma.joinRequest.findMany({
        where: { company_id: companyId, status: 'pending', group: { domain: 'binder' } },
        include: { user: { select: { first_name: true, last_name: true, email: true } }, site: { select: { name: true } } },
        orderBy: { created_at: 'asc' },
    });
    return rows.map((r) => ({ id: r.id, user_id: r.user_id, name: [r.user.first_name, r.user.last_name].filter(Boolean).join(' ') || r.user.email, email: r.user.email, site_name: r.site?.name ?? null, created_at: r.created_at.toISOString() }));
}
/** Rank 90: approves with the same choices as a staff invite (kind, class, dates) and sets the person up as acceptStaffInvite does. */
export async function approveBinderJoinRequest(ctx: Ctx, id: string, input: any) {
    const user = requireRank(ctx, 90);
    const req = await openRequest(ctx, id);
    const { kind, cls, starts_on, ends_on } = await staffChoice(req.company_id, input);
    const k = KIND[kind];
    const role = await binderRole(k.tier);
    const team = await prisma.branch.findFirst({ where: { company_id: req.company_id, is_active: true }, orderBy: { created_at: 'asc' }, select: { id: true } });
    await copyJoined(await decide(req.id, 'approved', user.id, { role_id: role.role_id, permission_id: role.permission_id, branch_ids: team ? [team.id] : [] }), role.group_id);
    await prisma.$transaction(async (tx) => {
        if (cls) await tx.binderStaffAssignment.create({ data: { company_id: req.company_id, user_id: req.user_id, class_id: cls.id, starts_on, ends_on, created_by_id: user.id } });
        // A restricted role is saved now and counts once 2-step sign-in is on (rolesOf checks).
        if (k.role) await tx.binderStaffRole.create({ data: { company_id: req.company_id, user_id: req.user_id, role: k.role, starts_on, ends_on, granted_by_id: user.id, reviewed_at: new Date(), reviewed_by_id: user.id } });
    });
    await applyStaffAssignments();
    await auditIn(req.company_id, { actor: user, action: 'create', entity: 'JoinRequest', entity_id: req.id, target_label: `Approved ${req.user.email} as ${kind}${cls ? ` · ${cls.name}` : ''}`, route_path: '/binder/staff' });
    const company = await prisma.company.findUnique({ where: { id: req.company_id }, select: { name: true } });
    const twoFa = k.role && RESTRICTED_ROLES.includes(k.role) && (await roleTwoFaRule(req.company_id));
    await tell(req.user.email, `You've joined the Learner Binder at ${company?.name ?? 'your school'}`, `<p>Hello ${esc(req.user.first_name || '')},</p>
        <p>Your request to join the Learner Binder at <b>${esc(company?.name ?? '')}</b> was approved. Sign in to start.</p>${twoFa ? '<p>Your role needs 2-step sign-in: turn it on in your account right after you sign in.</p>' : ''}`);
    return true;
}
/** Rank 90: turns the request down; nothing is granted. */
export async function rejectBinderJoinRequest(ctx: Ctx, id: string) {
    const user = requireRank(ctx, 90);
    const req = await openRequest(ctx, id);
    await decide(req.id, 'rejected', user.id);
    await auditIn(req.company_id, { actor: user, action: 'update', entity: 'JoinRequest', entity_id: req.id, target_label: `Rejected ${req.user.email}`, route_path: '/binder/staff' });
    const company = await prisma.company.findUnique({ where: { id: req.company_id }, select: { name: true } });
    await tell(req.user.email, `Your request to join ${company?.name ?? 'the school'}`, `<p>Hello ${esc(req.user.first_name || '')},</p>
        <p>Your request to join the Learner Binder at <b>${esc(company?.name ?? '')}</b> wasn't approved. If you think this is a mistake, contact the school office.</p>`);
    return true;
}

// ================= audit (#51, S3.5) =================
export const AUDIT_FILTERS: Record<string, string[]> = { view: ['view'], share: ['share'], export: ['export', 'print'], break_glass: ['break_glass'], role: ['role_grant', 'role_revoke'] };
/** The safeguarding lead, the DPO and administrators. */
async function auditReader(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const roles = await rolesOf(companyId, user.id);
    if (rankOf(user) < 90 && !roles.some((r) => ['safeguarding_lead', 'backup_lead', 'dpo'].includes(r))) throw new Error('The audit log is for the safeguarding lead, the DPO and administrators');
    return { user, companyId };
}
export async function auditRows(companyId: string, filter?: string | null, before?: Date | null, take = 100) {
    return prisma.auditLog.findMany({
        where: { company_id: companyId, OR: [{ entity: { startsWith: 'Binder' } }, { entity: 'UserAppSwitch' }], ...(filter && AUDIT_FILTERS[filter] ? { action: { in: AUDIT_FILTERS[filter] } } : {}), ...(before ? { created_at: { lt: before } } : {}) },
        orderBy: { created_at: 'desc' }, take,
        select: { id: true, actor_name: true, action: true, entity: true, entity_id: true, target_label: true, route_path: true, created_at: true },
    });
}
export async function binderAudit(ctx: Ctx, filter?: string | null, before?: string | null) {
    const { user, companyId } = await auditReader(ctx);
    const rows = await auditRows(companyId, filter, before ? new Date(before) : null);
    await emitAudit({ actor: user, action: 'view', entity: 'BinderAudit', target_label: `Audit log${filter ? ` (${filter})` : ''}`, route_path: '/binder/staff' });
    return jsonify(rows);
}
export { auditReader };
