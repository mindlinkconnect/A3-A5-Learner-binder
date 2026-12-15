import prisma from '../../platform/lib/prisma.js';
import { eventBus } from '../../platform/core/events/bus.js';
import { emitAudit } from '../../platform/core/audit/emit.js';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { config } from '../../platform/config/index.js';
import { defaultCompanyTimezone, isTimezone } from '../adminsettings/index.js';
import { resolveDriver, type EmailDriver } from '../../platform/core/providers/registry.js';
import type { LocationType } from '../../platform/generated/prisma/client.js';
import { grantAppMembership } from '../../platform/core/org/membership.js';
type Actor = { id: string; first_name?: string; last_name?: string; username?: string; permission?: { hierarchy_rank?: unknown } | null };
type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
const isPlatformAdmin = (actor: Actor) => Number(actor.permission?.hierarchy_rank ?? 0) >= 100;
const companyCount = (db: Pick<Tx, 'userCompanyRole'>, userId: string) =>
    db.userCompanyRole.count({ where: { user_id: userId, company: { deleted_at: null } } });
/** One company per account: someone who already belongs to one can't make another; platform admins (rank 100) can. */
export async function canCreateCompany(actor: Actor) {
    return isPlatformAdmin(actor) || (await companyCount(prisma, actor.id)) === 0;
}
/** canCreateCompany inside the transaction that creates the company. It locks the user's row, so two requests at once
 *  can't both pass. */
export async function assertCanCreateCompany(tx: Tx, actor: Actor) {
    await tx.$queryRaw`SELECT id FROM security_users WHERE id = ${actor.id} FOR UPDATE`;
    if (!isPlatformAdmin(actor) && (await companyCount(tx, actor.id))) throw new Error('You already belong to a company.');
}
// A company is private to its members — platform admins included.
async function requireCompanyAccess(actor: Actor, companyId: string) {
    const company = await prisma.company.findFirst({ where: { id: companyId, deleted_at: null } });
    if (!company) throw new Error('Company not found');
    const member = await prisma.userCompanyRole.findUnique({
        where: { user_id_company_id: { user_id: actor.id, company_id: companyId } },
        select: { id: true },
    });
    if (!member) throw new Error('You are not a member of this company');
    return company;
}
export async function listCompanies(actor: Actor) {
    return prisma.company.findMany({
        where: { deleted_at: null, user_roles: { some: { user_id: actor.id } } },
        include: { branches: true },
        orderBy: { created_at: 'asc' },
    });
}
export async function listDepartments(actor: Actor, companyId: string) {
    await requireCompanyAccess(actor, companyId);
    return prisma.department.findMany({
        where: { company_id: companyId, deleted_at: null },
        orderBy: { name: 'asc' },
    });
}
export async function listLocations(actor: Actor, companyId: string) {
    await requireCompanyAccess(actor, companyId);
    return prisma.location.findMany({
        where: { company_id: companyId, deleted_at: null },
        orderBy: { name: 'asc' },
    });
}
export async function createCompany(
    actor: Actor,
    input: { name: string; legal_name?: string; tax_id?: string; base_currency?: string; timezone?: string; fiscal_year_start?: number }
) {
    if (input.timezone && !isTimezone(input.timezone)) throw new Error(`"${input.timezone}" isn't a timezone; use a name like Asia/Manila`);
    const timezone = input.timezone || await defaultCompanyTimezone();
    const company = await prisma.$transaction(async (tx) => {
        await assertCanCreateCompany(tx, actor);
        const created = await tx.company.create({
            data: {
                name: input.name,
                legal_name: input.legal_name,
                tax_id: input.tax_id,
                base_currency: input.base_currency ?? 'USD',
                timezone,
                fiscal_year_start: input.fiscal_year_start ?? 1,
                created_by_id: actor.id,
            },
        });
        await tx.userCompanyRole.create({ data: { user_id: actor.id, company_id: created.id } });
        await eventBus.publish(
            { type: 'org.company.created', payload: { company_id: created.id, name: created.name }, actorId: actor.id },
            tx
        );
        return created;
    });
    await emitAudit({ actor, action: 'create', entity: 'Company', entity_id: company.id, target_label: company.name, route_path: '/organization/companies' });
    return company;
}
export async function updateCompany(
    actor: Actor,
    id: string,
    data: Partial<{ name: string; legal_name: string; tax_id: string; base_currency: string; timezone: string; fiscal_year_start: number; is_active: boolean }>
) {
    const before = await requireCompanyAccess(actor, id);
    if (data.timezone !== undefined && !isTimezone(data.timezone)) throw new Error(`"${data.timezone}" isn't a timezone; use a name like Asia/Manila`);
    const updated = await prisma.company.update({ where: { id }, data });
    await eventBus.publish({ type: 'org.company.updated', payload: { company_id: id }, actorId: actor.id });
    await emitAudit({
        actor, action: 'update', entity: 'Company', entity_id: id, target_label: updated.name,
        route_path: '/organization/companies', changes: { before, after: updated },
    });
    return updated;
}
export async function createDepartment(
    actor: Actor,
    input: { company_id: string; name: string; code?: string; parent_id?: string | null }
) {
    await requireCompanyAccess(actor, input.company_id);
    // A tree never crosses companies.
    if (input.parent_id && !(await prisma.department.findFirst({ where: { id: input.parent_id, company_id: input.company_id, deleted_at: null }, select: { id: true } }))) {
        throw new Error('Parent department not found in this company');
    }
    const dept = await prisma.department.create({
        data: { company_id: input.company_id, name: input.name, code: input.code, parent_id: input.parent_id || null },
    });
    await eventBus.publish({ type: 'org.department.created', payload: { department_id: dept.id }, actorId: actor.id });
    await emitAudit({ actor, action: 'create', entity: 'Department', entity_id: dept.id, target_label: dept.name, route_path: '/organization/departments' });
    return dept;
}
export type LocationInput = {
    company_id: string; type: LocationType; name: string; parent_id?: string | null;
    code?: string | null; address?: string | null; city?: string | null; country_code?: string | null;
};
export async function createLocation(actor: Actor, { company_id, parent_id, country_code, ...input }: LocationInput) {
    await requireCompanyAccess(actor, company_id);
    if (parent_id && !(await prisma.location.findFirst({ where: { id: parent_id, company_id, deleted_at: null }, select: { id: true } }))) {
        throw new Error('Parent location not found in this company');
    }
    const country = country_code?.trim().toUpperCase() || null;
    if (country && !/^[A-Z]{2}$/.test(country)) throw new Error('Country must be a 2-letter ISO code, e.g. PH');
    const location = await prisma.location.create({ data: { ...input, company_id, parent_id: parent_id || null, country_code: country } });
    await eventBus.publish({ type: 'org.location.created', payload: { location_id: location.id }, actorId: actor.id });
    await emitAudit({ actor, action: 'create', entity: 'Location', entity_id: location.id, target_label: location.name, route_path: '/organization/locations' });
    return location;
}
export type LocationPatch = Partial<Omit<LocationInput, 'company_id'>> & { is_active?: boolean | null };
// Rename, retype, move (never under itself or its own places), or (de)activate a location.
// null on type/name/is_active = unchanged; null on parent_id = top level; null on code/address/city/country clears it.
export async function updateLocation(actor: Actor, id: string, { parent_id, country_code, type, name, is_active, ...rest }: LocationPatch) {
    const before = await prisma.location.findFirst({ where: { id, deleted_at: null } });
    if (!before) throw new Error('Location not found');
    await requireCompanyAccess(actor, before.company_id);
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rest)) if (v !== undefined) data[k] = typeof v === 'string' ? v.trim() || null : v;
    if (type) data.type = type;
    if (name != null) {
        if (!name.trim()) throw new Error('Name is required');
        data.name = name.trim();
    }
    if (is_active != null) data.is_active = is_active;
    if (country_code !== undefined) {
        const country = country_code?.trim().toUpperCase() || null;
        if (country && !/^[A-Z]{2}$/.test(country)) throw new Error('Country must be a 2-letter ISO code, e.g. PH');
        data.country_code = country;
    }
    if (parent_id !== undefined) {
        // Walk up from the new parent: reaching this location means the move would make a loop.
        for (let at: string | null = parent_id || null; at; ) {
            if (at === id) throw new Error('A location cannot sit under itself or one of its own places');
            const up: { parent_id: string | null } | null = await prisma.location.findFirst({ where: { id: at, company_id: before.company_id, deleted_at: null }, select: { parent_id: true } });
            if (!up) throw new Error('Parent location not found in this company');
            at = up.parent_id;
        }
        data.parent_id = parent_id || null;
    }
    const location = await prisma.location.update({ where: { id }, data });
    await eventBus.publish({ type: 'org.location.updated', payload: { location_id: id }, actorId: actor.id });
    await emitAudit({ actor, action: 'update', entity: 'Location', entity_id: id, target_label: location.name, route_path: '/organization/locations', changes: { before, after: data } });
    return location;
}
export async function assignBranchToCompany(actor: Actor, branchId: string, companyId: string) {
    const company = await requireCompanyAccess(actor, companyId);
    if (company.kind === 'individual') throw new Error('Individual workspaces do not have teams');
    const branch = await prisma.branch.update({ where: { id: branchId }, data: { company_id: companyId } });
    await emitAudit({
        actor, action: 'update', entity: 'Branch', entity_id: branchId, target_label: branch.name,
        route_path: '/security/branch', changes: { after: { company_id: companyId } },
    });
    return true;
}

const memberSelect = { id: true, user_id: true, created_at: true, user: { select: { email: true, first_name: true, last_name: true } } } as const;
const flatMember = ({ user, ...m }: { user: { email: string; first_name: string; last_name: string } } & Record<string, unknown>) => ({ ...m, ...user });
export async function listMembers(actor: Actor, companyId: string) {
    await requireCompanyAccess(actor, companyId);
    const rows = await prisma.userCompanyRole.findMany({ where: { company_id: companyId }, select: memberSelect, orderBy: { created_at: 'asc' } });
    return rows.map(flatMember);
}
// The inviter's role and permission in this company — its assignment, else their own — as in
// graphql-context. Inviting needs rank 90 there.
async function inviterAccess(actor: Actor, companyId: string) {
    await requireCompanyAccess(actor, companyId);
    const pick = { role_id: true, permission_id: true, permission: { select: { hierarchy_rank: true } } } as const;
    const [own, member] = await Promise.all([
        prisma.user.findUnique({ where: { id: actor.id }, select: pick }),
        prisma.userCompanyRole.findUnique({ where: { user_id_company_id: { user_id: actor.id, company_id: companyId } }, select: pick }),
    ]);
    const rank = Number((member?.permission ?? own?.permission)?.hierarchy_rank ?? 0);
    if (rank < 90) throw new Error('Permission denied: requires rank 90+ in this company');
    return { roleId: member?.role_id ?? own?.role_id, permissionId: member?.permission_id ?? own?.permission_id };
}
// "Invites as" roles: others from this role's app, or from one people can sign up for — never a hidden app
// such as Admin, whose roles (Super Administrator) would hand out platform access.
export async function assertInviteRoles(roleId: string, ids: string[]) {
    if (!ids.length) return;
    const [role, targets] = await Promise.all([
        prisma.securityRole.findUnique({ where: { id: roleId }, select: { group_id: true } }),
        prisma.securityRole.findMany({ where: { id: { in: ids } }, select: { group_id: true, group: { select: { is_selectable: true, is_active: true } } } }),
    ]);
    if (ids.includes(roleId) || targets.length !== ids.length
        || targets.some((t) => t.group_id !== role?.group_id && !(t.group?.is_selectable && t.group.is_active))) {
        throw new Error('Pick other roles, from this app or an app people can sign up for');
    }
}
// The roles an inviter may give (the "invites as" on their role + permission, one per app or more), with
// all their checked permissions — even ones that outrank the inviter, #100 included (owner's decision).
export async function listInviteRoles(actor: Actor, companyId: string) {
    const { roleId, permissionId } = await inviterAccess(actor, companyId);
    const link = roleId && permissionId
        ? await prisma.securityPermissionRole.findUnique({ where: { permission_id_role_id: { permission_id: permissionId, role_id: roleId } }, select: { invite_role_ids: true } })
        : null;
    const ids = Array.isArray(link?.invite_role_ids) ? link.invite_role_ids.filter((id): id is string => typeof id === 'string') : [];
    if (!ids.length) return [];
    const inScope = { OR: [{ company_id: companyId }, { company_id: null }] };
    const roles = await prisma.securityRole.findMany({
        where: { id: { in: ids }, is_active: true, ...inScope },
        orderBy: { name: 'asc' },
        select: {
            id: true, name: true, group: { select: { name: true } },
            permissions: {
                where: { permission: { is_active: true, ...inScope } },
                select: { permission: { select: { id: true, name: true, hierarchy_rank: true } } },
            },
        },
    });
    return roles
        .map((r) => ({
            id: r.id, name: r.name ?? '', app: r.group?.name ?? null,
            permissions: r.permissions.map((l) => ({ ...l.permission!, name: l.permission!.name ?? '', hierarchy_rank: Number(l.permission!.hierarchy_rank ?? 0) }))
                .sort((a, b) => b.hierarchy_rank - a.hierarchy_rank),
        }))
        .filter((r) => r.permissions.length);
}
export async function listInviteTeams(actor: Actor, companyId: string) {
    await inviterAccess(actor, companyId);
    return prisma.branch.findMany({ where: { company_id: companyId, is_active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
}
const INVITE_TTL_MS = 8 * 3600_000;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** What an inviter (or an approver of a request to join) may give here: one of their invite roles with one of its
 *  permissions, and teams of this company (at least one when it has any). Returns the teams, de-duplicated. */
async function assertGivable(actor: Actor, companyId: string, roleId: string, permissionId: string, branchIds: string[]) {
    const role = (await listInviteRoles(actor, companyId)).find((r) => r.id === roleId);
    if (!role?.permissions.some((p) => p.id === permissionId)) throw new Error('Pick a role and one of its permissions that you can give');
    const teams = await listInviteTeams(actor, companyId);
    branchIds = [...new Set(branchIds)];
    if ((teams.length && !branchIds.length) || branchIds.some((id) => !teams.some((t) => t.id === id))) {
        throw new Error("Pick at least one of this company's teams");
    }
    return branchIds;
}
// Membership starts only when the invitee opens the emailed link; logging in alone never adds them.
export async function inviteMember(actor: Actor, companyId: string, email: string, roleId: string, permissionId: string, branchIds: string[]) {
    const company = await requireCompanyAccess(actor, companyId);
    if (company.kind === 'individual') throw new Error('Individual workspaces do not have members');
    branchIds = await assertGivable(actor, companyId, roleId, permissionId, branchIds);
    const groupId = (await prisma.securityRole.findUnique({ where: { id: roleId }, select: { group_id: true } }))?.group_id ?? null;
    email = email.trim();
    if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email');
    // No account yet is fine: the invitee creates one when they open the link.
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } });
    if (user) {
    const exists = await prisma.userCompanyRole.findUnique({ where: { user_id_company_id: { user_id: user.id, company_id: companyId } }, select: { id: true } });
    if (exists) throw new Error('Already a member of this company');
        email = user.email;
    }
    const origin = config.corsOrigin[0];
    if (!origin) throw new Error('CORS_ORIGIN is not set, so the invite link has no address');
    // One live link per person: re-inviting retires the previous one.
    await prisma.companyInvite.updateMany({ where: { company_id: companyId, email, is_active: true }, data: { is_active: false } });
    const invite = await prisma.companyInvite.create({
        data: {
            code: randomBytes(20).toString('hex').toUpperCase(),
            company_id: companyId,
            group_id: groupId,
            role_id: roleId,
            permission_id: permissionId,
            ...(branchIds.length ? { branch_ids: branchIds } : {}),
            email,
            max_uses: 1,
            expires_at: new Date(Date.now() + INVITE_TTL_MS),
            note: `Member invite: ${email}`.slice(0, 150),
            created_by_id: actor.id,
        },
    });
    const link = `${origin}/invite?code=${invite.code}`;
    try {
        const mailer = await resolveDriver<EmailDriver>('email');
        await mailer.send({
            to: email,
            subject: `You're invited to join ${company.name}`.slice(0, 200),
            html: `<p>You've been invited to join <b>${esc(company.name)}</b>.</p>
                   <p><a href="${esc(link)}">Accept the invitation</a></p>
                   <p>This link works once and expires in 8 hours. If you didn't expect it, ignore this email.</p>`,
        });
    } catch (e: any) {
        await prisma.companyInvite.update({ where: { id: invite.id }, data: { is_active: false } });
        throw new Error(`Could not send the invitation email: ${e.message}`);
    }
    await emitAudit({ actor, action: 'create', entity: 'CompanyInvite', entity_id: invite.id, target_label: email, route_path: '/mcp/member' });
    return true;
}
// Access is checked per request, so a removed member loses the company on their next call.
export async function removeMember(actor: Actor, companyId: string, userId: string) {
    const company = await requireCompanyAccess(actor, companyId);
    if (userId === actor.id) throw new Error('You cannot remove yourself');
    if (userId === company.created_by_id) throw new Error('The company owner cannot be removed');
    const member = await prisma.userCompanyRole.findUnique({ where: { user_id_company_id: { user_id: userId, company_id: companyId } }, select: memberSelect });
    if (!member) throw new Error('Not a member of this company');
    await prisma.userCompanyRole.delete({ where: { id: member.id } });
    await eventBus.publish({ type: 'org.member.removed', payload: { company_id: companyId, user_id: userId }, actorId: actor.id });
    await emitAudit({ actor, action: 'delete', entity: 'UserCompanyRole', entity_id: member.id, target_label: member.user.email, route_path: '/mcp/member' });
    return true;
}
async function liveMemberInvite(code: string) {
    const invite = await prisma.companyInvite.findUnique({ where: { code: (code ?? '').trim().toUpperCase() } });
    if (!invite?.email || !invite.is_active || !invite.expires_at || invite.expires_at < new Date() || invite.use_count >= (invite.max_uses ?? 1)) {
        throw new Error('This invitation is invalid, used or expired. Ask for a new one.');
    }
    const userSelect = { id: true, first_name: true, last_name: true, username: true } as const;
    const [user, company] = await Promise.all([
        prisma.user.findUnique({ where: { email: invite.email }, select: userSelect }),
        prisma.company.findFirst({ where: { id: invite.company_id, deleted_at: null }, select: { name: true } }),
    ]);
    if (!company) throw new Error('This invitation is no longer valid.');
    return { invite: { ...invite, email: invite.email }, user, company, userSelect };
}
// Public, like accepting: tells the invite page whether to ask for a name and password first.
export async function memberInvitePreview(code: string) {
    const { invite, user, company } = await liveMemberInvite(code);
    return { company_name: company.name, email: invite.email, has_account: !!user };
}
type NewAccount = { first_name?: string | null; last_name?: string | null; password?: string | null };
// An invitee without an account creates it here; opening the emailed link proves they own the address.
export async function acceptMemberInvite(code: string, account: NewAccount = {}) {
    const { invite, user: existing, company, userSelect } = await liveMemberInvite(code);
    let newUser: { first_name: string; last_name: string; password: string } | null = null;
    if (!existing) {
        const first_name = account.first_name?.trim() ?? '', last_name = account.last_name?.trim() ?? '';
        if (!first_name || !last_name || first_name.length > 100 || last_name.length > 100) throw new Error('Enter your first and last name to create your account');
        if ((account.password ?? '').length < 6) throw new Error('Password must be at least 6 characters');
        newUser = { first_name, last_name, password: await bcrypt.hash(account.password!, 10) };
    }
    const user = await prisma.$transaction(async (tx) => {
        // Conditional bump keeps it single-use even if the link is opened twice at once.
        const { count } = await tx.companyInvite.updateMany({ where: { id: invite.id, use_count: invite.use_count }, data: { use_count: { increment: 1 } } });
        if (!count) throw new Error('This invitation was already used.');
        const user = existing ?? await tx.user.create({
            data: { ...newUser!, email: invite.email, username: invite.email.split('@')[0].slice(0, 100), email_verified: true },
            select: userSelect,
        });
        const member = await tx.userCompanyRole.upsert({
            where: { user_id_company_id: { user_id: user.id, company_id: invite.company_id } },
            update: {},
            create: { user_id: user.id, company_id: invite.company_id, role_id: invite.role_id, permission_id: invite.permission_id },
        });
        // Only teams still in this company (one may have been deleted or moved since the invite).
        const ids = Array.isArray(invite.branch_ids) ? invite.branch_ids.filter((id): id is string => typeof id === 'string') : [];
        const teams = ids.length ? await tx.branch.findMany({ where: { id: { in: ids }, company_id: invite.company_id }, select: { id: true } }) : [];
        if (teams.length) await tx.memberBranch.createMany({ data: teams.map((t) => ({ member_id: member.id, branch_id: t.id })), skipDuplicates: true });
        await eventBus.publish({ type: 'org.member.added', payload: { company_id: invite.company_id, user_id: user.id }, actorId: user.id }, tx);
        return user;
    });
    await emitAudit({ actor: user, action: 'create', entity: 'UserCompanyRole', entity_id: invite.id, target_label: invite.email, route_path: '/invite' });
    return company.name;
}

// ---- Requests to join through a school's or client's site (modules/sites): the company's admins (rank 90+) approve
// them here, on the Members page, with the same choices as an invite. Binder's are approved on Binder's Staff page.
const BINDER = 'binder';
const decided = () => new Error('This request was already decided');

export async function listJoinRequests(actor: Actor, companyId: string) {
    await inviterAccess(actor, companyId);
    const rows = await prisma.joinRequest.findMany({
        where: { company_id: companyId, status: 'pending', group: { OR: [{ domain: null }, { domain: { not: BINDER } }] } },
        orderBy: { created_at: 'asc' },
        include: { user: { select: { first_name: true, last_name: true, email: true } }, group: { select: { name: true } }, site: { select: { name: true } } },
    });
    return rows.map((r) => ({
        id: r.id, user_id: r.user_id, first_name: r.user.first_name ?? null, last_name: r.user.last_name ?? null, email: r.user.email,
        app_name: r.group.name ?? '', site_name: r.site?.name ?? null, created_at: r.created_at,
    }));
}

/** The request and its company, once the actor may decide it here. */
async function decidable(actor: Actor, id: string) {
    const req = await prisma.joinRequest.findUnique({ where: { id }, include: { group: { select: { name: true, domain: true } }, user: { select: { email: true } }, company: { select: { name: true } } } });
    if (!req) throw new Error('Request not found');
    await inviterAccess(actor, req.company_id);
    if (req.group.domain === BINDER) throw new Error("Approve Binder requests on Binder's Staff page");
    if (req.status !== 'pending') throw decided();
    return req;
}

async function tell(to: string, subject: string, html: string) {
    try {
        const mailer = await resolveDriver<EmailDriver>('email');
        await mailer.send({ to, subject: subject.slice(0, 200), html });
    } catch (e: any) {
        // The decision stands either way; they see it when they sign in.
        console.warn(`[join request] email to ${to} failed: ${e?.message ?? e}`);
    }
}

export async function approveJoinRequest(actor: Actor, id: string, roleId: string, permissionId: string, branchIds: string[]) {
    const req = await decidable(actor, id);
    const role = await prisma.securityRole.findUnique({ where: { id: roleId }, select: { group_id: true } });
    branchIds = await assertGivable(actor, req.company_id, roleId, permissionId, branchIds);
    if (role?.group_id !== req.group_id) throw new Error(`Pick a role in ${req.group.name}`);
    await prisma.$transaction(async (tx) => {
        // Conditional, so two admins approving at once can't both grant.
        const { count } = await tx.joinRequest.updateMany({ where: { id, status: 'pending' }, data: { status: 'approved', decided_by_id: actor.id, decided_at: new Date() } });
        if (!count) throw decided();
        await grantAppMembership(tx, { userId: req.user_id, companyId: req.company_id, groupId: req.group_id, roleId, permissionId, branchIds });
        await eventBus.publish({ type: 'org.member.added', payload: { company_id: req.company_id, user_id: req.user_id }, actorId: actor.id }, tx);
    });
    await emitAudit({ actor, action: 'create', entity: 'JoinRequest', entity_id: id, target_label: `Approved ${req.user.email} for ${req.group.name}`, route_path: '/mcp/member' });
    await tell(req.user.email, `You've joined ${req.company.name}`,
        `<p>Your request to join <b>${esc(req.company.name)}</b> (${esc(req.group.name ?? '')}) was approved. Sign in to start.</p>`);
    return true;
}

export async function rejectJoinRequest(actor: Actor, id: string) {
    const req = await decidable(actor, id);
    const { count } = await prisma.joinRequest.updateMany({ where: { id, status: 'pending' }, data: { status: 'rejected', decided_by_id: actor.id, decided_at: new Date() } });
    if (!count) throw decided();
    await emitAudit({ actor, action: 'update', entity: 'JoinRequest', entity_id: id, target_label: `Rejected ${req.user.email} for ${req.group.name}`, route_path: '/mcp/member' });
    await tell(req.user.email, `Your request to join ${req.company.name}`,
        `<p>Your request to join <b>${esc(req.company.name)}</b> (${esc(req.group.name ?? '')}) wasn't approved. If you think this is a mistake, contact the school or company directly.</p>`);
    return true;
}
