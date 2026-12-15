// Education Binder service (docs/binder/README.md): learners, care teams and classes. Every write runs in a
// transaction with its audit row. Who sees a learner follows the binder's role matrix, not rank:
//  - staff of a class the learner is in, or an active care-team row, see the learner;
//  - managers (rank 80+) see every learner, but only to run the school (enroll, classes, care teams).
//    A learner's observations and A³ scores are NOT open to rank: see learnerFor in progress.ts.
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { getOrgContext } from '@tracker/platform/core/org/context.js';
import { jsonify, requireUser, requireRank, type Ctx } from '@tracker/platform/modules/_shared.js';
import { photoUrl } from '@tracker/platform/core/auth/profile-photo.js';

export const ROUTE = '/binder/learners';
export const LEVELS = ['CASA', 'ILC', 'GENED'] as const;
export const CARE_ROLES = ['teacher', 'counselor', 'assistant'] as const;
const STATUSES = ['active', 'inactive', 'archived'] as const;

// ---- input checks (the GraphQL boundary) ----
export const text = (v: unknown, max: number, label: string, required = false) => {
    const s = typeof v === 'string' ? v.trim() : '';
    if (required && !s) throw new Error(`${label} is required`);
    if (s.length > max) throw new Error(`${label} must be at most ${max} characters`);
    return s || null;
};
export function oneOf<T extends string>(v: unknown, allowed: readonly T[], label: string, fallback?: T): T {
    if (v == null || v === '') {
        if (fallback) return fallback;
        throw new Error(`${label} is required`);
    }
    if (!allowed.includes(v as T)) throw new Error(`${label} must be one of: ${allowed.join(', ')}`);
    return v as T;
}
export const optional = <T extends string>(v: unknown, allowed: readonly T[], label: string) => (v == null || v === '' ? null : oneOf(v, allowed, label));
export const dateStr = (v: unknown, label: string) => {
    const s = String(v ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) throw new Error(`${label} must be a date`);
    return s;
};
export const day = (v: unknown, label: string) => (v == null || v === '' ? null : new Date(`${dateStr(v, label)}T00:00:00Z`));

// ---- lookups ----
export const nameSel = { first_name: true, last_name: true, preferred_name: true } as const;
export const learnerName = (s: { first_name: string; last_name: string; preferred_name?: string | null }) => `${s.preferred_name || s.first_name} ${s.last_name}`;
export async function userNames(ids: (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter(Boolean))] as string[];
    if (!unique.length) return new Map<string, string>();
    const rows = await prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, first_name: true, last_name: true } });
    return new Map(rows.map((u) => [u.id, `${u.first_name} ${u.last_name}`.trim()]));
}
/**
 * The names learners and families see for staff (#56): the name each chose ("Teacher Ana"), else first and last name.
 * Staff screens keep userNames, the full name.
 */
export async function shownNames(ids: (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter(Boolean))] as string[];
    if (!unique.length) return new Map<string, string>();
    const rows = await prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, first_name: true, last_name: true, display_name: true } });
    return new Map(rows.map((u) => [u.id, u.display_name?.trim() || `${u.first_name} ${u.last_name}`.trim()]));
}
/**
 * Staff photos for families (#56): each teacher's own photo as a link that works for this viewer for 10 minutes, or
 * null when they haven't added one. Only the photo a teacher chose to add is ever shown.
 */
export async function shownPhotos(ids: (string | null | undefined)[], viewerId: string) {
    const unique = [...new Set(ids.filter(Boolean))] as string[];
    if (!unique.length) return new Map<string, string | null>();
    const rows = await prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, profile_image_path: true } });
    return new Map(rows.map((u) => [u.id, photoUrl(u, viewerId)]));
}
export async function locationIn(companyId: string, id: unknown) {
    if (!id) return null;
    const loc = await prisma.location.findFirst({ where: { id: String(id), company_id: companyId, deleted_at: null }, select: { id: true } });
    if (!loc) throw new Error('School not found in this company');
    return loc.id;
}

// ---- access ----
export const rankOf = (user: any) => Number(user?.permission?.hierarchy_rank ?? 0);
export const activeOn = () => ({ OR: [{ ends_on: null }, { ends_on: { gte: new Date(new Date().toISOString().slice(0, 10)) } }] });

/** Prisma `where` for the learners this user may list: everyone for managers, else their classes and care teams. */
export function visibleLearners(ctx: Ctx) {
    const user = requireUser(ctx);
    const { companyId } = getOrgContext();
    if (!companyId) throw new Error('Create or join a company first');
    const where: Record<string, any> = { company_id: companyId, deleted_at: null };
    if (rankOf(user) < 80) {
        where.OR = [
            { care_team: { some: { user_id: user.id, ...activeOn() } } },
            { class_memberships: { some: { class: { staff: { some: { user_id: user.id } } } } } },
        ];
    }
    return { user, companyId, where };
}
export const companyOf = (ctx: Ctx) => visibleLearners(ctx).companyId;

/** The user's active roles on a learner's care team (empty for an admin who isn't on it). */
export async function careRoles(userId: string, learnerId: string) {
    const rows = await prisma.binderCareTeamMember.findMany({ where: { learner_id: learnerId, user_id: userId, ...activeOn() }, select: { role: true } });
    return rows.map((r) => r.role);
}

/** One learner this user may see (manager, class staff or care team). One they can't fails like a missing one. */
export async function requireLearner(ctx: Ctx, id: string) {
    const { user, companyId, where } = visibleLearners(ctx);
    const learner = await prisma.binderLearner.findFirst({ where: { ...where, id } });
    if (!learner) throw new Error('Learner not found');
    return { user, companyId, learner };
}

/** A class this user may use: its staff, or a manager (rank 80+). One they can't use fails like a missing one. */
export async function requireClass(ctx: Ctx, id: string, minRank = 50) {
    const user = requireUser(ctx);
    if (rankOf(user) < minRank) throw new Error(`Permission denied: requires rank ${minRank}+`);
    const companyId = companyOf(ctx);
    const cls = await prisma.binderClass.findFirst({ where: { id, company_id: companyId, ...(rankOf(user) >= 80 ? {} : { staff: { some: { user_id: user.id } } }) } });
    if (!cls) throw new Error('Class not found');
    return { user, companyId, cls };
}

// A unique-index clash (learner number) as a readable error.
async function unique<T>(p: Promise<T>, message: string): Promise<T> {
    try {
        return await p;
    } catch (e: any) {
        throw e?.code === 'P2002' ? new Error(message) : e;
    }
}

// ---- learners ----
async function learnerOut(rows: any[]) {
    const names = await userNames(rows.flatMap((s) => s.care_team?.map((m: any) => m.user_id) ?? []));
    return rows.map(({ location, care_team, ...s }) => ({
        ...s, location_name: location?.name ?? null,
        care_team: (care_team ?? []).map((m: any) => ({ ...m, name: names.get(m.user_id) ?? 'Unknown user' })),
    }));
}

export async function listLearners(ctx: Ctx, search?: string | null, status?: string | null) {
    const { where } = visibleLearners(ctx);
    const q = search?.trim();
    // ponytail: capped at 500, no paging; add cursor paging when a school outgrows it
    const rows = await prisma.binderLearner.findMany({
        where: {
            ...where,
            ...(status ? { status: oneOf(status, STATUSES, 'Status') } : {}),
            ...(q ? { OR: [{ first_name: { contains: q } }, { last_name: { contains: q } }, { preferred_name: { contains: q } }, { learner_number: { contains: q } }] } : {}),
        },
        include: { location: { select: { name: true } }, care_team: { where: activeOn(), orderBy: { created_at: 'asc' } } },
        orderBy: [{ last_name: 'asc' }, { first_name: 'asc' }],
        take: 500,
    });
    return jsonify(await learnerOut(rows));
}

export async function getLearner(ctx: Ctx, id: string) {
    const { learner } = await requireLearner(ctx, id);
    const full = await prisma.binderLearner.findUniqueOrThrow({
        where: { id: learner.id },
        include: { location: { select: { name: true } }, care_team: { where: activeOn(), orderBy: { created_at: 'asc' } }, class_memberships: { include: { class: { select: { id: true, name: true } } } } },
    });
    const [out] = await learnerOut([full]);
    const { class_memberships, ...rest } = out;
    return jsonify({ ...rest, classes: class_memberships.map((m: any) => m.class) });
}

/** Rank 80: enrolling, transfers and record changes are the school office's work (mockup #100-101). */
export async function saveLearner(ctx: Ctx, id: string | null | undefined, input: any) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    const before = id ? await prisma.binderLearner.findFirst({ where: { id, company_id: companyId, deleted_at: null } }) : null;
    if (id && !before) throw new Error('Learner not found');
    const data = {
        first_name: text(input.first_name, 100, 'First name', true)!,
        last_name: text(input.last_name, 100, 'Last name', true)!,
        preferred_name: text(input.preferred_name, 100, 'Preferred name'),
        learner_number: text(input.learner_number, 100, 'Learner number'),
        date_of_birth: day(input.date_of_birth, 'Date of birth'),
        level_code: optional(input.level_code, LEVELS, 'Level'),
        grade_label: text(input.grade_label, 50, 'Grade'),
        status: oneOf(input.status, STATUSES, 'Status', 'active'),
        location_id: await locationIn(companyId, input.location_id),
    };
    const row = await prisma.$transaction(async (tx) => {
        const r = await unique(
            id ? tx.binderLearner.update({ where: { id }, data }) : tx.binderLearner.create({ data: { ...data, company_id: companyId, created_by_id: user.id } }),
            'That learner number is already used',
        );
        await emitAudit({ actor: user, action: id ? 'update' : 'create', entity: 'BinderLearner', entity_id: r.id, target_label: learnerName(r), route_path: `${ROUTE}/${r.id}`, changes: id ? { before, after: data } : undefined }, tx);
        return r;
    });
    return getLearner(ctx, row.id);
}

/** Rank 80. Soft-delete: the record stays for the school's history, but leaves every list and roster. */
export async function archiveLearner(ctx: Ctx, id: string) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    const learner = await prisma.binderLearner.findFirst({ where: { id, company_id: companyId, deleted_at: null } });
    if (!learner) throw new Error('Learner not found');
    await prisma.$transaction(async (tx) => {
        await tx.binderLearner.update({ where: { id }, data: { deleted_at: new Date(), status: 'archived' } });
        await emitAudit({ actor: user, action: 'archive', entity: 'BinderLearner', entity_id: id, target_label: learnerName(learner), route_path: ROUTE }, tx);
    });
    return true;
}

/** Rank 80: who supports this learner. Replaces the active team; members must belong to the company. */
export async function setCareTeam(ctx: Ctx, learnerId: string, members: any[]) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    const learner = await prisma.binderLearner.findFirst({ where: { id: learnerId, company_id: companyId, deleted_at: null } });
    if (!learner) throw new Error('Learner not found');
    const rows = (Array.isArray(members) ? members : []).map((m) => ({ user_id: String(m.user_id ?? ''), role: oneOf(m.role, CARE_ROLES, 'Role') }));
    if (rows.length > 20) throw new Error('A care team can have at most 20 members');
    if (new Set(rows.map((r) => r.user_id + r.role)).size !== rows.length) throw new Error('The same person is listed twice with one role');
    const ids = [...new Set(rows.map((r) => r.user_id))];
    if (ids.length && (await prisma.userCompanyRole.count({ where: { company_id: companyId, user_id: { in: ids } } })) !== ids.length) throw new Error('Care-team members must be members of this company');
    await prisma.$transaction(async (tx) => {
        await tx.binderCareTeamMember.deleteMany({ where: { learner_id: learnerId } });
        if (rows.length) await tx.binderCareTeamMember.createMany({ data: rows.map((r) => ({ ...r, company_id: companyId, learner_id: learnerId, created_by_id: user.id })) });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderLearner', entity_id: learnerId, target_label: `${learnerName(learner)}: care team`, route_path: `${ROUTE}/${learnerId}`, changes: { after: { members: rows } } }, tx);
    });
    return getLearner(ctx, learnerId);
}

// ---- classes ----
export async function listClasses(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const rows = await prisma.binderClass.findMany({
        where: { company_id: companyId, ...(rankOf(user) >= 80 ? {} : { staff: { some: { user_id: user.id } } }) },
        include: { _count: { select: { learners: true } }, staff: { select: { user_id: true } } },
        orderBy: [{ is_active: 'desc' }, { name: 'asc' }],
    });
    const names = await userNames(rows.flatMap((r) => r.staff.map((s) => s.user_id)));
    return jsonify(rows.map(({ _count, staff, ...r }) => ({ ...r, learner_count: _count.learners, staff_names: staff.map((s) => names.get(s.user_id) ?? 'Unknown user') })));
}

export async function getClass(ctx: Ctx, id: string) {
    const { cls } = await requireClass(ctx, id);
    const [staff, members] = await Promise.all([
        prisma.binderClassStaff.findMany({ where: { class_id: id }, select: { user_id: true } }),
        prisma.binderClassLearner.findMany({ where: { class_id: id, learner: { deleted_at: null } }, include: { learner: { select: { id: true, ...nameSel } } }, orderBy: { created_at: 'asc' } }),
    ]);
    const names = await userNames(staff.map((s) => s.user_id));
    return jsonify({
        ...cls,
        staff: staff.map((s) => ({ user_id: s.user_id, name: names.get(s.user_id) ?? 'Unknown user' })),
        learners: members.map((m) => ({ learner_id: m.learner.id, name: learnerName(m.learner) })),
    });
}

/** Rank 80+. */
export async function saveClass(ctx: Ctx, id: string | null | undefined, input: any) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    if (id && !(await prisma.binderClass.findFirst({ where: { id, company_id: companyId } }))) throw new Error('Class not found');
    const data = {
        name: text(input.name, 200, 'Name', true)!,
        level_code: optional(input.level_code, LEVELS, 'Level'),
        description: text(input.description, 5000, 'Description'),
        location_id: await locationIn(companyId, input.location_id),
        is_active: input.is_active !== false,
    };
    const c = await prisma.$transaction(async (tx) => {
        const c = id ? await tx.binderClass.update({ where: { id }, data }) : await tx.binderClass.create({ data: { ...data, company_id: companyId, created_by_id: user.id } });
        await emitAudit({ actor: user, action: id ? 'update' : 'create', entity: 'BinderClass', entity_id: c.id, target_label: data.name, route_path: `/binder/classes?class=${c.id}` }, tx);
        return c;
    });
    return getClass(ctx, c.id);
}

/** Rank 80+: the class's learners. Observations already logged stay on their records. */
export async function setClassLearners(ctx: Ctx, id: string, learnerIds: string[]) {
    const { user, companyId, cls } = await requireClass(ctx, id, 80);
    const ids = [...new Set((learnerIds ?? []).map(String))];
    if (ids.length > 200) throw new Error('A class can have at most 200 learners');
    if ((await prisma.binderLearner.count({ where: { company_id: companyId, deleted_at: null, id: { in: ids } } })) !== ids.length) throw new Error('A learner was not found');
    await prisma.$transaction(async (tx) => {
        await tx.binderClassLearner.deleteMany({ where: { class_id: id, learner_id: { notIn: ids } } });
        const have = new Set((await tx.binderClassLearner.findMany({ where: { class_id: id }, select: { learner_id: true } })).map((m) => m.learner_id));
        await tx.binderClassLearner.createMany({ data: ids.filter((s) => !have.has(s)).map((learner_id) => ({ company_id: companyId, class_id: id, learner_id })) });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderClass', entity_id: id, target_label: `${cls.name}: ${ids.length} learners`, route_path: `/binder/classes?class=${id}`, changes: { after: { learner_ids: ids } } }, tx);
    });
    return getClass(ctx, id);
}

/** Rank 80+: who teaches the class; they must be members of the company. */
export async function setClassStaff(ctx: Ctx, id: string, userIds: string[]) {
    const { user, companyId, cls } = await requireClass(ctx, id, 80);
    const ids = [...new Set((userIds ?? []).map(String))];
    if (ids.length > 50) throw new Error('A class can have at most 50 staff');
    if (ids.length && (await prisma.userCompanyRole.count({ where: { company_id: companyId, user_id: { in: ids } } })) !== ids.length) throw new Error('Staff must be members of this company');
    await prisma.$transaction(async (tx) => {
        await tx.binderClassStaff.deleteMany({ where: { class_id: id, user_id: { notIn: ids } } });
        const have = new Set((await tx.binderClassStaff.findMany({ where: { class_id: id }, select: { user_id: true } })).map((m) => m.user_id));
        await tx.binderClassStaff.createMany({ data: ids.filter((u) => !have.has(u)).map((user_id) => ({ company_id: companyId, class_id: id, user_id })) });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderClass', entity_id: id, target_label: `${cls.name}: staff`, route_path: `/binder/classes?class=${id}`, changes: { after: { staff: ids } } }, tx);
    });
    return getClass(ctx, id);
}
