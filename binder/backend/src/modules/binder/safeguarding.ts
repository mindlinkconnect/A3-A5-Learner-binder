// Safeguarding (docs/BINDER-PLAN.md W3; mockup #4, #9, #17, #22, #49, #70-74). The restricted store's one access helper
// (SECURITY-PHASES S4.1): every read of a concern, record, flag or chronology goes through here and is audited (S3.3);
// free text is sealed (src/lib/sealed.ts). Who may do what:
//  - anyone who can see a learner may log a concern; it goes at once to the learner's counselor (else the school's
//    counselors) and the safeguarding lead and backup, never held as a draft; "in danger" also raises a safety flag;
//  - the safeguarding lead and backup see every concern, flag and record's status, and a record's content only when
//    they own it or through emergency access (break-glass: reason, step-up, 30 minutes, logged, reviewed in 24 h);
//  - a record's content is open to its owner, the learner's care-team counselor, and school counselors once it has been
//    shared to Guidance; sharing moves one step at a time, and when a parent may be the concern only the lead decides;
//  - rank opens nothing: administrators get counts. Teachers get strategies and check-in timing (guidance.ts).
import { onlyOne } from '@tracker/platform/lib/jobLock.js';
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { nextDocumentNumber } from '@tracker/platform/core/sequence/numbering.js';
import { runWithOrgContext } from '@tracker/platform/core/org/context.js';
import { requireStepUp } from '@tracker/platform/core/auth/security.js';
import { sendNotification } from '@tracker/platform/lib/notification.js';
import { seal, open } from '@tracker/platform/lib/sealed.js';
import { jsonify, requireRank, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { activeOn, companyOf, learnerName, nameSel, oneOf, rankOf, requireLearner, text, userNames } from './service.js';

export const STAFF_ROLES = ['safeguarding_lead', 'backup_lead', 'counselor', 'dpo', 'curriculum_lead'] as const;
const LEADS = ['safeguarding_lead', 'backup_lead'];
const RECORD_TYPES = ['concern', 'disclosure', 'referral', 'flag_followup'] as const;
const RECORD_STATUSES = ['open', 'watch', 'closed'] as const;
const RISKS = ['low', 'medium', 'high'] as const;
export const SHARE_STEPS = ['homeroom', 'guidance', 'parents'] as const;
const BASES = ['consent', 'policy', 'lead_decision'] as const;
const CHECKLIST = ['seen', 'guardian', 'record', 'plan'] as const;
/** A flag not acknowledged within this time goes to the backup contact (mockup #4: "left to acknowledge"). */
export const ACK_MS = 60 * 60_000;
/** Emergency access lasts this long (mockup #22). */
export const BREAK_GLASS_MS = 30 * 60_000;
const ROUTE = '/binder/records';
const DAY = 864e5;

// ================= school roles (S2.1, S2.3) =================
const todayUtc = () => new Date(new Date().toISOString().slice(0, 10));
export const activeRole = () => ({ revoked_at: null, AND: [{ OR: [{ ends_on: null }, { ends_on: { gte: todayUtc() } }] }, { OR: [{ starts_on: null }, { starts_on: { lte: todayUtc() } }] }] });
/** Roles that open restricted records: they count only while their holder has 2-step sign-in on (mockup #52, #82). */
export const RESTRICTED_ROLES = ['safeguarding_lead', 'backup_lead', 'counselor', 'dpo'];
/** The school's rule (on unless an administrator switched it off on Staff & roles). */
export async function roleTwoFaRule(companyId: string) {
    const c = await prisma.company.findUnique({ where: { id: companyId }, select: { settings: true } });
    return (c?.settings as Record<string, unknown> | null)?.binder_role_2fa !== false;
}
async function withTwoFa<T extends { user_id: string; role: string }>(companyId: string, rows: T[]) {
    if (!rows.some((r) => RESTRICTED_ROLES.includes(r.role)) || !(await roleTwoFaRule(companyId))) return rows;
    const on = new Set((await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.user_id))] }, two_fa_enabled: true }, select: { id: true } })).map((u) => u.id));
    return rows.filter((r) => !RESTRICTED_ROLES.includes(r.role) || on.has(r.user_id));
}
export async function rolesOf(companyId: string, userId: string) {
    return (await withTwoFa(companyId, await prisma.binderStaffRole.findMany({ where: { company_id: companyId, user_id: userId, ...activeRole() }, select: { user_id: true, role: true } }))).map((r) => r.role);
}
export async function staffWith(companyId: string, roles: string[]) {
    return [...new Set((await withTwoFa(companyId, await prisma.binderStaffRole.findMany({ where: { company_id: companyId, role: { in: roles }, ...activeRole() }, select: { user_id: true, role: true } }))).map((r) => r.user_id))];
}
const isLead = (roles: string[]) => roles.some((r) => LEADS.includes(r));

export async function listStaffRoles(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    if (rankOf(user) < 90 && !isLead(await rolesOf(companyId, user.id))) throw new Error('Only administrators and the safeguarding lead can see these roles');
    const rows = await prisma.binderStaffRole.findMany({ where: { company_id: companyId, revoked_at: null }, orderBy: [{ role: 'asc' }, { created_at: 'asc' }] });
    const names = await userNames(rows.flatMap((r) => [r.user_id, r.granted_by_id]));
    return jsonify(rows.map((r) => ({ id: r.id, user_id: r.user_id, name: names.get(r.user_id) ?? 'Unknown user', role: r.role, starts_on: r.starts_on, ends_on: r.ends_on, reviewed_at: r.reviewed_at, granted_by: names.get(r.granted_by_id) ?? null, created_at: r.created_at })));
}
/** Rank 90 with a fresh re-check. Nobody grants a restricted role to themselves (separation of duties). */
export async function grantStaffRole(ctx: Ctx, input: any) {
    const user = requireRank(ctx, 90);
    await requireStepUp((ctx as any).sessionId);
    const companyId = companyOf(ctx);
    const userId = String(input?.user_id ?? '');
    const role = oneOf(input?.role, STAFF_ROLES, 'Role');
    if (userId === user.id) throw new Error("You can't give a safeguarding or guidance role to yourself. Ask another administrator.");
    if (!(await prisma.userCompanyRole.findFirst({ where: { company_id: companyId, user_id: userId } }))) throw new Error('They must be a member of this company');
    if (await prisma.binderStaffRole.findFirst({ where: { company_id: companyId, user_id: userId, role, revoked_at: null, OR: [{ ends_on: null }, { ends_on: { gte: todayUtc() } }] } })) throw new Error('They already have this role');
    if (RESTRICTED_ROLES.includes(role) && (await roleTwoFaRule(companyId)) && !(await prisma.user.findUnique({ where: { id: userId }, select: { two_fa_enabled: true } }))?.two_fa_enabled)
        throw new Error("They need 2-step sign-in turned on first: restricted roles can't be saved without it");
    const day = (v: unknown) => (v ? new Date(`${String(v).slice(0, 10)}T00:00:00Z`) : null);
    const starts_on = day(input?.starts_on), ends_on = day(input?.ends_on);
    if (starts_on && ends_on && ends_on < starts_on) throw new Error('The end date is before the start date');
    await prisma.$transaction(async (tx) => {
        const r = await tx.binderStaffRole.create({ data: { company_id: companyId, user_id: userId, role, starts_on, ends_on, granted_by_id: user.id, reviewed_at: new Date(), reviewed_by_id: user.id } });
        await emitAudit({ actor: user, action: 'role_grant', entity: 'BinderStaffRole', entity_id: r.id, target_label: `${role} to ${(await userNames([userId])).get(userId)}`, route_path: '/binder/staff' }, tx);
    });
    return listStaffRoles(ctx);
}
export async function revokeStaffRole(ctx: Ctx, id: string) {
    const user = requireRank(ctx, 90);
    await requireStepUp((ctx as any).sessionId);
    const companyId = companyOf(ctx);
    const r = await prisma.binderStaffRole.findFirst({ where: { id, company_id: companyId, revoked_at: null } });
    if (!r) throw new Error('Role not found');
    await prisma.$transaction(async (tx) => {
        await tx.binderStaffRole.update({ where: { id }, data: { revoked_at: new Date(), revoked_by_id: user.id } });
        await emitAudit({ actor: user, action: 'role_revoke', entity: 'BinderStaffRole', entity_id: id, target_label: `${r.role} from ${(await userNames([r.user_id])).get(r.user_id)}`, route_path: '/binder/staff' }, tx);
    });
    return listStaffRoles(ctx);
}

// ================= the access helper (S4.1) =================
type Access = { user: any; companyId: string; learner: any; roles: string[]; via: 'counselor' | 'owner' | 'guidance' | 'break_glass' };
const careCounselor = (learnerId: string, userId: string) =>
    prisma.binderCareTeamMember.findFirst({ where: { learner_id: learnerId, user_id: userId, role: 'counselor', ...activeOn() }, select: { id: true } });
async function activeBreakGlass(companyId: string, userId: string, learnerId: string) {
    return prisma.binderBreakGlass.findFirst({ where: { company_id: companyId, user_id: userId, learner_id: learnerId, ends_at: { gt: new Date() } }, orderBy: { ends_at: 'desc' } });
}
/**
 * A learner's restricted content (records, chronology, home context), for the people allowed it. Everyone else fails
 * like a missing learner; the safeguarding lead is told to use emergency access instead.
 */
export async function restrictedFor(ctx: Ctx, learnerId: string): Promise<Access> {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const learner = await prisma.binderLearner.findFirst({ where: { id: learnerId, company_id: companyId, deleted_at: null } });
    if (!learner) throw new Error('Learner not found');
    const roles = await rolesOf(companyId, user.id);
    let via: Access['via'] | null = null;
    if (await careCounselor(learner.id, user.id)) via = 'counselor';
    else if (await prisma.binderRecord.findFirst({ where: { learner_id: learner.id, owner_id: user.id }, select: { id: true } })) via = 'owner';
    else if (roles.includes('counselor') && (await prisma.binderShare.findFirst({ where: { step: 'guidance', record: { learner_id: learner.id } }, select: { id: true } }))) via = 'guidance';
    else if (await activeBreakGlass(companyId, user.id, learner.id)) via = 'break_glass';
    if (!via) throw new Error(isLead(roles) ? "This record is open to its owner and the learner's counselor. In an emergency, use emergency access." : 'Learner not found');
    return { user, companyId, learner, roles, via };
}
/** Every restricted read leaves a row; under emergency access it is logged as break_glass. */
const auditRead = (a: Access, entity: string, id: string, label: string) =>
    emitAudit({ actor: a.user, action: a.via === 'break_glass' ? 'break_glass' : 'view', entity, entity_id: id, target_label: label, route_path: `${ROUTE}?learner=${a.learner.id}` });

// ================= concerns (#70, #71) =================
/** Who a concern goes to: the learner's counselors (else the school's), the lead and backup; administrators if nobody else. */
async function concernRecipients(companyId: string, learnerId: string) {
    const out = new Map<string, string>();
    const care = await prisma.binderCareTeamMember.findMany({ where: { learner_id: learnerId, role: 'counselor', ...activeOn() }, select: { user_id: true } });
    for (const c of care) out.set(c.user_id, 'counselor');
    if (!care.length) for (const id of await staffWith(companyId, ['counselor'])) out.set(id, 'counselor');
    for (const r of await prisma.binderStaffRole.findMany({ where: { company_id: companyId, role: { in: LEADS }, ...activeRole() }, select: { user_id: true, role: true } })) out.set(r.user_id, r.role);
    if (!out.size) {
        for (const a of await prisma.userCompanyRole.findMany({ where: { company_id: companyId, user: { is_active: 1, permission: { hierarchy_rank: { gte: 90 } } } }, select: { user_id: true } })) out.set(a.user_id, 'administrator');
    }
    return out;
}
// In-app only and without the child's name: details open after sign-in (mockup #37, #95).
export const alert = (userIds: Iterable<string>, title: string, message: string, url: string) =>
    Promise.all([...userIds].map((id) => sendNotification({ scope: 'self', target_user_id: id, type: 'warning', title, message, url }).catch(() => {})));

/** Sends at once (never a draft). "In danger right now" also raises a safety flag with a one-hour clock. */
export async function logConcern(ctx: Ctx, input: any) {
    const { user, companyId, learner } = await requireLearner(ctx, String(input?.learner_id ?? ''));
    const what = text(input?.what, 5000, 'What you saw or heard', true)!;
    const child_words = text(input?.child_words, 2000, "The child's words");
    const happened_at = input?.happened_at ? new Date(String(input.happened_at)) : new Date();
    if (Number.isNaN(+happened_at) || +happened_at > Date.now() + 5 * 60_000) throw new Error("When it happened can't be in the future");
    const recipients = await concernRecipients(companyId, learner.id);
    const in_danger = input?.in_danger === true;
    const out = await prisma.$transaction(async (tx) => {
        const reference = await nextDocumentNumber(tx as any, { docType: 'BINDER_CONCERN', prefix: 'C', companyId, tenantId: companyId, yearly: true, padding: 4 });
        const c = await tx.binderConcern.create({ data: {
            company_id: companyId, learner_id: learner.id, reference, in_danger, what: seal(what)!, child_words: seal(child_words), happened_at,
            place: text(input?.place, 60, 'Where'), created_by_id: user.id,
            receipts: { create: [...recipients].map(([user_id, as_role]) => ({ user_id, as_role })) },
        } });
        let flag = null;
        if (in_danger) {
            const fref = await nextDocumentNumber(tx as any, { docType: 'BINDER_FLAG', prefix: 'F', companyId, tenantId: companyId, padding: 4 });
            flag = await tx.binderFlag.create({ data: { company_id: companyId, learner_id: learner.id, reference: fref, source: 'concern', source_id: c.id, ack_due_at: new Date(Date.now() + ACK_MS), checklist: {} } });
        }
        await emitAudit({ actor: user, action: 'create', entity: 'BinderConcern', entity_id: c.id, target_label: `Concern ${reference} (${learnerName(learner)})${in_danger ? ', in danger' : ''}`, route_path: ROUTE }, tx);
        return { c, flag };
    });
    await alert(recipients.keys(), in_danger ? 'URGENT: a safety concern' : 'A concern needs you', in_danger ? 'A child may be in danger. Acknowledge the flag in the Binder now.' : 'A new concern was logged. Open Records in the Binder.', ROUTE);
    const names = await userNames([...recipients.keys()]);
    return jsonify({ id: out.c.id, reference: out.c.reference, flag: out.flag?.reference ?? null, sent_at: out.c.created_at, recipients: [...recipients].map(([id, role]) => ({ name: names.get(id) ?? 'Unknown user', role, seen_at: null })) });
}

const concernFor = async (ctx: Ctx, id: string) => {
    const user = requireUser(ctx);
    const c = await prisma.binderConcern.findFirst({ where: { id, company_id: companyOf(ctx) }, include: { receipts: true, additions: { orderBy: { created_at: 'asc' } }, learner: { select: { id: true, ...nameSel } } } });
    const mine = c?.receipts.find((r) => r.user_id === user.id);
    if (!c || (!mine && c.created_by_id !== user.id)) throw new Error('Concern not found');
    return { user, c, recipient: mine ?? null };
};
/** What the sender sees (#71): who received it and when they first opened it. Recipients see the whole concern. */
export async function getConcern(ctx: Ctx, id: string) {
    const { user, c, recipient } = await concernFor(ctx, id);
    const names = await userNames([...c.receipts.map((r) => r.user_id), c.created_by_id, ...c.additions.map((a) => a.created_by_id)]);
    if (recipient && !recipient.seen_at) await prisma.binderConcernReceipt.update({ where: { id: recipient.id }, data: { seen_at: new Date() } });
    await emitAudit({ actor: user, action: 'view', entity: 'BinderConcern', entity_id: c.id, target_label: `Concern ${c.reference} (${learnerName(c.learner)})`, route_path: ROUTE });
    return jsonify({
        id: c.id, reference: c.reference, learner_id: c.learner.id, learner_name: learnerName(c.learner), in_danger: c.in_danger, happened_at: c.happened_at, place: c.place,
        what: open(c.what), child_words: open(c.child_words), by: names.get(c.created_by_id) ?? 'Unknown user', mine: c.created_by_id === user.id, created_at: c.created_at,
        recipients: c.receipts.map((r) => ({ name: names.get(r.user_id) ?? 'Unknown user', role: r.as_role, seen_at: r.user_id === user.id && !r.seen_at ? new Date() : r.seen_at })),
        additions: c.additions.map((a) => ({ text: open(a.text), by: names.get(a.created_by_id) ?? 'Unknown user', at: a.created_at })),
    });
}
/** The sender (or a recipient) adds information later. Nothing already sent can be edited or deleted. */
export async function addToConcern(ctx: Ctx, id: string, more: string) {
    const { user, c } = await concernFor(ctx, id);
    await prisma.$transaction(async (tx) => {
        await tx.binderConcernAddition.create({ data: { concern_id: c.id, text: seal(text(more, 3000, 'More information', true))!, created_by_id: user.id } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderConcern', entity_id: c.id, target_label: `Added to concern ${c.reference}`, route_path: ROUTE }, tx);
    });
    await alert(c.receipts.map((r) => r.user_id).filter((u) => u !== user.id), 'A concern was updated', 'More information was added to a concern. Open Records in the Binder.', ROUTE);
    return true;
}
/** The concerns this user sent (#71's list) and the ones sent to them, newest first. Names only, no content. */
export async function myConcerns(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const rows = await prisma.binderConcern.findMany({
        where: { company_id: companyId, OR: [{ created_by_id: user.id }, { receipts: { some: { user_id: user.id } } }] },
        include: { learner: { select: { id: true, ...nameSel } }, receipts: { select: { user_id: true, seen_at: true } } }, orderBy: { created_at: 'desc' }, take: 100,
    });
    return jsonify(rows.map((c) => {
        const me = c.receipts.find((r) => r.user_id === user.id);
        return { id: c.id, reference: c.reference, learner_id: c.learner.id, learner_name: learnerName(c.learner), in_danger: c.in_danger, created_at: c.created_at, sent: c.created_by_id === user.id, to_me: !!me, unseen: !!me && !me.seen_at, seen_by: c.receipts.filter((r) => r.seen_at).length, recipients: c.receipts.length };
    }));
}

// ================= records (#49, #72, #73) =================
async function canOpenRecords(companyId: string, userId: string, learnerId: string) {
    const roles = await rolesOf(companyId, userId);
    return isLead(roles) || roles.includes('counselor') || !!(await careCounselor(learnerId, userId));
}
export async function createRecord(ctx: Ctx, input: any) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const learner = await prisma.binderLearner.findFirst({ where: { id: String(input?.learner_id ?? ''), company_id: companyId, deleted_at: null } });
    if (!learner || !(await canOpenRecords(companyId, user.id, learner.id))) throw new Error('Learner not found');
    const owner_id = String(input?.owner_id ?? user.id);
    if (owner_id !== user.id && !(await canOpenRecords(companyId, owner_id, learner.id))) throw new Error('The owner must be a counselor or the safeguarding lead');
    const concern_id = input?.concern_id ? String(input.concern_id) : null;
    if (concern_id && !(await prisma.binderConcern.findFirst({ where: { id: concern_id, learner_id: learner.id } }))) throw new Error('Concern not found');
    const flag_id = input?.flag_id ? String(input.flag_id) : null;
    if (flag_id && !(await prisma.binderFlag.findFirst({ where: { id: flag_id, learner_id: learner.id } }))) throw new Error('Flag not found');
    const r = await prisma.$transaction(async (tx) => {
        const reference = await nextDocumentNumber(tx as any, { docType: 'BINDER_RECORD', prefix: 'SG', companyId, tenantId: companyId, padding: 4 });
        const r = await tx.binderRecord.create({ data: {
            company_id: companyId, learner_id: learner.id, reference, type: oneOf(input?.type, RECORD_TYPES, 'Type', 'concern'), risk: oneOf(input?.risk, RISKS, 'Risk', 'low'),
            owner_id, review_on: input?.review_on ? new Date(`${String(input.review_on).slice(0, 10)}T00:00:00Z`) : null,
            assessment: seal(text(input?.assessment, 10000, 'First assessment', true))!, protective_factors: seal(text(input?.protective_factors, 5000, 'Protective factors')),
            concern_id, flag_id, created_by_id: user.id,
        } });
        await emitAudit({ actor: user, action: 'create', entity: 'BinderRecord', entity_id: r.id, target_label: `Record ${reference} (${learnerName(learner)})`, route_path: ROUTE }, tx);
        return r;
    });
    return jsonify({ id: r.id, reference: r.reference });
}

const recordFor = async (ctx: Ctx, id: string) => {
    const r = await prisma.binderRecord.findFirst({ where: { id, company_id: companyOf(ctx) } });
    if (!r) throw new Error('Record not found');
    const a = await restrictedFor(ctx, r.learner_id).catch((e) => { throw new Error(e.message === 'Learner not found' ? 'Record not found' : e.message); });
    return { r, a };
};
/** The full record (#73), for those allowed its content. Under emergency access the time left comes with it. */
export async function getRecord(ctx: Ctx, id: string) {
    const { r, a } = await recordFor(ctx, id);
    const [actions, shares, bg] = await Promise.all([
        prisma.binderRecordAction.findMany({ where: { record_id: r.id }, orderBy: { created_at: 'asc' } }),
        prisma.binderShare.findMany({ where: { record_id: r.id }, orderBy: { created_at: 'asc' } }),
        a.via === 'break_glass' ? activeBreakGlass(a.companyId, a.user.id, r.learner_id) : null,
    ]);
    const names = await userNames([r.owner_id, r.created_by_id, ...actions.flatMap((x) => [x.owner_id, x.created_by_id]), ...shares.map((s) => s.authorized_by_id)]);
    await auditRead(a, 'BinderRecord', r.id, `Record ${r.reference} (${learnerName(a.learner)})`);
    return jsonify({
        id: r.id, reference: r.reference, learner_id: r.learner_id, learner_name: learnerName(a.learner), type: r.type, status: r.status, risk: r.risk,
        owner_id: r.owner_id, owner: names.get(r.owner_id) ?? 'Unknown user', review_on: r.review_on, created_at: r.created_at, closed_at: r.closed_at,
        assessment: open(r.assessment), protective_factors: open(r.protective_factors), support_plan: open(r.support_plan), concern_id: r.concern_id, flag_id: r.flag_id,
        actions: actions.map((x) => ({ id: x.id, text: x.text, owner: x.owner_id ? names.get(x.owner_id) ?? null : null, due_on: x.due_on, done_at: x.done_at })),
        shares: shares.map((s) => ({ step: s.step, basis: s.basis, parent_concern: s.parent_concern, include_env: s.include_env, reason: open(s.reason), by: names.get(s.authorized_by_id) ?? 'Unknown user', at: s.created_at })),
        next_step: SHARE_STEPS.find((st) => !shares.some((s) => s.step === st)) ?? null,
        via: a.via, break_glass_ends_at: bg?.ends_at ?? null, can_edit: a.via !== 'break_glass' || isLead(a.roles),
    });
}
export async function updateRecord(ctx: Ctx, id: string, input: any) {
    const { r, a } = await recordFor(ctx, id);
    const data: Record<string, unknown> = {};
    if (input?.status !== undefined) { data.status = oneOf(input.status, RECORD_STATUSES, 'Status'); data.closed_at = data.status === 'closed' ? new Date() : null; }
    if (input?.risk !== undefined) data.risk = oneOf(input.risk, RISKS, 'Risk');
    if (input?.review_on !== undefined) data.review_on = input.review_on ? new Date(`${String(input.review_on).slice(0, 10)}T00:00:00Z`) : null;
    if (input?.assessment !== undefined) data.assessment = seal(text(input.assessment, 10000, 'Assessment', true));
    if (input?.protective_factors !== undefined) data.protective_factors = seal(text(input.protective_factors, 5000, 'Protective factors'));
    if (input?.support_plan !== undefined) data.support_plan = seal(text(input.support_plan, 10000, 'Support plan'));
    if (input?.owner_id !== undefined) {
        if (!(await canOpenRecords(a.companyId, String(input.owner_id), r.learner_id))) throw new Error('The owner must be a counselor or the safeguarding lead');
        data.owner_id = String(input.owner_id);
    }
    await prisma.$transaction(async (tx) => {
        await tx.binderRecord.update({ where: { id: r.id }, data });
        await emitAudit({ actor: a.user, action: a.via === 'break_glass' ? 'break_glass' : 'update', entity: 'BinderRecord', entity_id: r.id, target_label: `Updated record ${r.reference} (${Object.keys(data).filter((k) => k !== 'closed_at').join(', ')})`, route_path: ROUTE }, tx);
    });
    return true;
}
export async function addRecordAction(ctx: Ctx, recordId: string, input: any) {
    const { r, a } = await recordFor(ctx, recordId);
    await prisma.$transaction(async (tx) => {
        const x = await tx.binderRecordAction.create({ data: { record_id: r.id, text: text(input?.text, 300, 'Action', true)!, owner_id: input?.owner_id ? String(input.owner_id) : null, due_on: input?.due_on ? new Date(`${String(input.due_on).slice(0, 10)}T00:00:00Z`) : null, created_by_id: a.user.id } });
        await emitAudit({ actor: a.user, action: 'create', entity: 'BinderRecordAction', entity_id: x.id, target_label: `Action on ${r.reference}`, route_path: ROUTE }, tx);
    });
    return true;
}
export async function completeRecordAction(ctx: Ctx, actionId: string) {
    const x = await prisma.binderRecordAction.findFirst({ where: { id: actionId }, include: { record: true } });
    if (!x || x.record.company_id !== companyOf(ctx)) throw new Error('Action not found');
    const { a } = await recordFor(ctx, x.record_id);
    await prisma.$transaction(async (tx) => {
        await tx.binderRecordAction.update({ where: { id: x.id }, data: { done_at: x.done_at ? null : new Date() } });
        await emitAudit({ actor: a.user, action: 'update', entity: 'BinderRecordAction', entity_id: x.id, target_label: `${x.done_at ? 'Reopened' : 'Done'}: action on ${x.record.reference}`, route_path: ROUTE }, tx);
    });
    return true;
}

/**
 * The caseload (#49): records this user may see (all of them, status only, for the lead), with the counts on top.
 * Learners appear here only through a record, a concern sent to them, or their care team.
 */
export async function caseload(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const roles = await rolesOf(companyId, user.id);
    const care = (await prisma.binderCareTeamMember.findMany({ where: { company_id: companyId, user_id: user.id, role: 'counselor', ...activeOn() }, select: { learner_id: true } })).map((c) => c.learner_id);
    if (!isLead(roles) && !roles.includes('counselor') && !care.length) throw new Error('Records are for guidance counselors and the safeguarding lead');
    const where = isLead(roles) ? { company_id: companyId } : {
        company_id: companyId,
        OR: [{ owner_id: user.id }, { learner_id: { in: care } }, ...(roles.includes('counselor') ? [{ shares: { some: { step: 'guidance' } } }] : [])],
    };
    const rows = await prisma.binderRecord.findMany({ where, include: { learner: { select: { id: true, level_code: true, grade_label: true, ...nameSel } }, shares: { select: { step: true } } }, orderBy: [{ status: 'asc' }, { updated_at: 'desc' }], take: 300 });
    const flags = await prisma.binderFlag.findMany({ where: { company_id: companyId, closed_at: null }, select: { learner_id: true, reference: true } });
    const names = await userNames(rows.map((r) => r.owner_id));
    const soon = new Date(Date.now() + 7 * DAY);
    const open_ = rows.filter((r) => r.status !== 'closed');
    return jsonify({
        lead: isLead(roles),
        counts: {
            open: open_.length, plans: open_.filter((r) => r.support_plan).length,
            reviews_due: open_.filter((r) => r.review_on && r.review_on <= soon).length,
            shares_pending: open_.filter((r) => r.shares.length < SHARE_STEPS.length).length,
        },
        rows: rows.map((r) => ({
            id: r.id, reference: r.reference, learner_id: r.learner.id, learner_name: learnerName(r.learner), level: r.learner.level_code, grade: r.learner.grade_label,
            type: r.type, status: r.status, risk: r.risk, owner: names.get(r.owner_id) ?? 'Unknown user', mine: r.owner_id === user.id, review_on: r.review_on, has_plan: !!r.support_plan,
            next_step: SHARE_STEPS.find((st) => !r.shares.some((s) => s.step === st)) ?? null, flag: flags.find((f) => f.learner_id === r.learner.id)?.reference ?? null,
        })),
    });
}

/**
 * One timeline from every source (#9): observations, check-ins, A3 drops, concerns, flags and records. The pattern line
 * is a reason to look closer, never a conclusion.
 */
export async function chronology(ctx: Ctx, learnerId: string) {
    const a = await restrictedFor(ctx, learnerId);
    const id = a.learner.id;
    const [obs, checkins, concerns, flags, records, scores] = await Promise.all([
        prisma.binderObservation.findMany({ where: { learner_id: id }, orderBy: { observed_on: 'desc' }, take: 40, select: { id: true, observed_on: true, note: true, quote: true, criterion: true, observations: true, created_by_id: true } }),
        prisma.binderCheckin.findMany({ where: { learner_id: id }, orderBy: { created_at: 'desc' }, take: 40 }),
        prisma.binderConcern.findMany({ where: { learner_id: id }, orderBy: { created_at: 'desc' } }),
        prisma.binderFlag.findMany({ where: { learner_id: id }, orderBy: { raised_at: 'desc' } }),
        prisma.binderRecord.findMany({ where: { learner_id: id }, orderBy: { created_at: 'desc' } }),
        prisma.binderDimensionScore.findMany({ where: { learner_id: id }, include: { term: true }, orderBy: { computed_at: 'asc' } }),
    ]);
    const names = await userNames([...obs.map((o) => o.created_by_id), ...concerns.map((c) => c.created_by_id), ...records.map((r) => r.owner_id)]);
    const items: { at: Date; kind: string; title: string; detail: string | null; by: string | null }[] = [];
    for (const o of obs) {
        const picks = Object.entries((o.observations as Record<string, string>) ?? {}).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(' · ');
        if (o.note || picks) items.push({ at: o.observed_on, kind: 'observation', title: o.note ?? picks, detail: o.quote ? `“${o.quote}”` : o.note ? picks || null : null, by: names.get(o.created_by_id) ?? null });
    }
    for (const c of checkins) if (c.wants_talk || ['worried', 'sad', 'angry'].includes(c.mood)) items.push({ at: c.created_at, kind: 'checkin', title: c.wants_talk ? 'Kid check-in: asked to talk to a grown-up' : `Kid check-in: ${c.mood}`, detail: c.handled_at ? 'Answered' : c.wants_talk ? 'Not answered yet' : null, by: null });
    for (const c of concerns) items.push({ at: c.created_at, kind: 'concern', title: `Concern ${c.reference}${c.in_danger ? ' · in danger' : ''}`, detail: open(c.what), by: names.get(c.created_by_id) ?? null });
    for (const f of flags) items.push({ at: f.raised_at, kind: 'flag', title: `Safety flag ${f.reference}`, detail: f.closed_at ? 'Closed' : f.acknowledged_at ? 'Acknowledged' : 'Not acknowledged', by: null });
    for (const r of records) items.push({ at: r.created_at, kind: 'record', title: `Record ${r.reference} opened (${r.type.replace('_', ' ')})`, detail: `Owner ${names.get(r.owner_id) ?? 'unknown'} · ${r.status}`, by: null });
    // A3 at quarter close: falls of 10 points or more on a dimension.
    const byDim = new Map<string, typeof scores>();
    for (const s of scores) byDim.set(s.dimension, [...(byDim.get(s.dimension) ?? []), s]);
    for (const [dim, xs] of byDim) for (let i = 1; i < xs.length; i++) {
        const from = Number(xs[i - 1].score_pct), to = Number(xs[i].score_pct);
        if (from - to >= 10) items.push({ at: xs[i].computed_at, kind: 'score', title: `${dim.charAt(0).toUpperCase()}${dim.slice(1)} ${Math.round(from)} → ${Math.round(to)}`, detail: 'At quarter close', by: null });
    }
    items.sort((x, y) => +y.at - +x.at);
    // The pattern prompt (curriculum §9.5): strong academics with a falling attitude can be masking. A prompt only.
    const last = (dim: string) => byDim.get(dim)?.at(-1);
    const attitudeFell = (byDim.get('attitude')?.length ?? 0) >= 2 && Number(byDim.get('attitude')!.at(-2)!.score_pct) - Number(last('attitude')!.score_pct) >= 10;
    const pattern = last('academic')?.band === 'proficient' && attitudeFell ? 'Strong academics with a falling attitude: possibly masking. Consider a review for "Resilient but Overlooked".' : null;
    await auditRead(a, 'BinderChronology', id, `Chronology (${learnerName(a.learner)})`);
    return jsonify({ learner_id: id, learner_name: learnerName(a.learner), via: a.via, pattern, items: items.slice(0, 150) });
}

// ================= sharing, one step at a time (#17, S4.6) =================
/** The next step only, with a reason and a basis. If a parent may be the concern, only the safeguarding lead decides. */
export async function authorizeShare(ctx: Ctx, recordId: string, input: any) {
    const { r, a } = await recordFor(ctx, recordId);
    await requireStepUp((ctx as any).sessionId);
    const done = await prisma.binderShare.findMany({ where: { record_id: r.id }, select: { step: true, parent_concern: true } });
    const next = SHARE_STEPS.find((st) => !done.some((s) => s.step === st));
    const step = oneOf(input?.step, SHARE_STEPS, 'Step');
    if (!next) throw new Error('This record has been shared along the whole route');
    if (step !== next) throw new Error(`Share one step at a time: the next step is ${next}`);
    const parent_concern = input?.parent_concern === true || done.some((s) => s.parent_concern);
    let basis = oneOf(input?.basis, BASES, 'Basis');
    if (parent_concern) {
        if (!isLead(a.roles)) throw new Error('A parent or carer may be the concern, so the safeguarding lead decides this step');
        basis = 'lead_decision';
    } else if (basis === 'lead_decision' && !isLead(a.roles)) throw new Error('Only the safeguarding lead can share on a lead decision');
    await prisma.$transaction(async (tx) => {
        const s = await tx.binderShare.create({ data: { record_id: r.id, step, basis, parent_concern, include_env: input?.include_env === true, reason: seal(text(input?.reason, 2000, 'Reason', true))!, authorized_by_id: a.user.id } });
        await emitAudit({ actor: a.user, action: 'share', entity: 'BinderRecord', entity_id: r.id, target_label: `Shared ${r.reference} with ${step} (${basis})`, route_path: ROUTE, changes: { after: { share: s.id, step, basis, parent_concern } } }, tx);
    });
    return getRecord(ctx, recordId);
}

// ================= safety flags (#4, #74) =================
export async function listFlags(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const roles = await rolesOf(companyId, user.id);
    const care = (await prisma.binderCareTeamMember.findMany({ where: { company_id: companyId, user_id: user.id, role: 'counselor', ...activeOn() }, select: { learner_id: true } })).map((c) => c.learner_id);
    if (!isLead(roles) && !roles.includes('counselor') && !care.length) return [];
    const rows = await prisma.binderFlag.findMany({
        where: { company_id: companyId, closed_at: null, ...(isLead(roles) || roles.includes('counselor') ? {} : { learner_id: { in: care } }) },
        include: { learner: { select: { id: true, ...nameSel } } }, orderBy: { raised_at: 'asc' },
    });
    const names = await userNames(rows.map((f) => f.acknowledged_by_id));
    return jsonify(rows.map((f) => ({
        id: f.id, reference: f.reference, learner_id: f.learner.id, learner_name: learnerName(f.learner), source: f.source, raised_at: f.raised_at, ack_due_at: f.ack_due_at, escalated_at: f.escalated_at,
        acknowledged_at: f.acknowledged_at, acknowledged_by: f.acknowledged_by_id ? names.get(f.acknowledged_by_id) ?? null : null, checklist: f.checklist ?? {}, note: open(f.note),
    })));
}
const flagFor = async (ctx: Ctx, id: string) => {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const f = await prisma.binderFlag.findFirst({ where: { id, company_id: companyId }, include: { learner: { select: nameSel } } });
    if (!f) throw new Error('Flag not found');
    const roles = await rolesOf(companyId, user.id);
    if (!isLead(roles) && !roles.includes('counselor') && !(await careCounselor(f.learner_id, user.id))) throw new Error('Flag not found');
    return { user, f };
};
export async function acknowledgeFlag(ctx: Ctx, id: string) {
    const { user, f } = await flagFor(ctx, id);
    if (f.acknowledged_at) return true;
    await prisma.$transaction(async (tx) => {
        await tx.binderFlag.updateMany({ where: { id: f.id, acknowledged_at: null }, data: { acknowledged_at: new Date(), acknowledged_by_id: user.id } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderFlag', entity_id: f.id, target_label: `Acknowledged flag ${f.reference} (${learnerName(f.learner)})`, route_path: ROUTE }, tx);
    });
    return true;
}
/** The steps before closing (#74). A flag closes only once every one is done. */
export async function updateFlag(ctx: Ctx, id: string, input: any) {
    const { user, f } = await flagFor(ctx, id);
    if (!f.acknowledged_at) throw new Error('Acknowledge the flag first');
    if (f.closed_at) throw new Error('This flag is closed');
    const checklist = { ...((f.checklist as Record<string, boolean>) ?? {}) };
    for (const k of CHECKLIST) if (typeof input?.checklist?.[k] === 'boolean') checklist[k] = input.checklist[k];
    const close = input?.close === true;
    if (close && CHECKLIST.some((k) => !checklist[k])) throw new Error(`Finish every step first: ${CHECKLIST.filter((k) => !checklist[k]).length} left`);
    await prisma.$transaction(async (tx) => {
        await tx.binderFlag.update({ where: { id: f.id }, data: { checklist, ...(input?.note !== undefined ? { note: seal(text(input.note, 2000, 'Note')) } : {}), ...(close ? { closed_at: new Date(), closed_by_id: user.id } : {}) } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderFlag', entity_id: f.id, target_label: `${close ? 'Closed' : 'Updated'} flag ${f.reference}`, route_path: ROUTE, changes: { after: { checklist } } }, tx);
    });
    return true;
}
/**
 * Flags not acknowledged in time go to the backup contact, the lead and the administrators, once. Run every minute.
 * Flags are never held for review: if nothing else, administrators hear.
 */
export async function escalateDueFlags(now = new Date()) {
    const due = await prisma.binderFlag.findMany({ where: { acknowledged_at: null, closed_at: null, escalated_at: null, ack_due_at: { lt: now } } });
    for (const f of due) {
        const { count } = await prisma.binderFlag.updateMany({ where: { id: f.id, escalated_at: null }, data: { escalated_at: now } });
        if (!count) continue;
        const to = new Set([...(await staffWith(f.company_id, LEADS))]);
        for (const a of await prisma.userCompanyRole.findMany({ where: { company_id: f.company_id, user: { is_active: 1, permission: { hierarchy_rank: { gte: 90 } } } }, select: { user_id: true } })) to.add(a.user_id);
        await alert(to, 'URGENT: a safety flag was not acknowledged', `Flag ${f.reference} has waited over an hour. Acknowledge it in the Binder now.`, ROUTE);
        await runWithOrgContext({ companyId: f.company_id, branchId: null, userId: null }, () =>
            emitAudit({ actor: null, action: 'update', entity: 'BinderFlag', entity_id: f.id, target_label: `Escalated flag ${f.reference}: not acknowledged within the hour`, route_path: ROUTE }));
    }
    return due.length;
}
export function startFlagWatch(everyMs = 60_000) {
    const t = setInterval(() => { onlyOne('binder-flag-escalation', escalateDueFlags).catch((e) => console.error('[binder] flag escalation failed:', e)); }, everyMs);
    t.unref();
    return t;
}

// ================= emergency access (#22, S2.4) =================
/** The safeguarding lead (or backup) only, with a reason and a fresh re-check, for 30 minutes. Reviewed within 24 hours. */
export async function startBreakGlass(ctx: Ctx, input: any) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    if (!isLead(await rolesOf(companyId, user.id))) throw new Error('Emergency access is for the safeguarding lead and their backup only');
    await requireStepUp((ctx as any).sessionId);
    const learner = await prisma.binderLearner.findFirst({ where: { id: String(input?.learner_id ?? ''), company_id: companyId, deleted_at: null } });
    if (!learner) throw new Error('Learner not found');
    const reason = text(input?.reason, 2000, 'Reason', true)!;
    if (reason.length < 20) throw new Error('Say why you need the record now (at least 20 characters)');
    const flag_id = input?.flag_id ? String(input.flag_id) : null;
    const bg = await prisma.$transaction(async (tx) => {
        const b = await tx.binderBreakGlass.create({ data: { company_id: companyId, user_id: user.id, learner_id: learner.id, flag_id, reason: seal(reason)!, ends_at: new Date(Date.now() + BREAK_GLASS_MS) } });
        await emitAudit({ actor: user, action: 'break_glass', entity: 'BinderBreakGlass', entity_id: b.id, target_label: `Emergency access to ${learnerName(learner)} for 30 minutes`, route_path: ROUTE }, tx);
        return b;
    });
    // Reviewers: managers and administrators other than the person who used it.
    const reviewers = (await prisma.userCompanyRole.findMany({ where: { company_id: companyId, user: { is_active: 1, permission: { hierarchy_rank: { gte: 80 } } } }, select: { user_id: true } })).map((r) => r.user_id).filter((id) => id !== user.id);
    await alert(reviewers, 'Emergency access was used', 'Someone used emergency access to a restricted record. Review it in the Binder within 24 hours.', '/binder/staff');
    return jsonify({ id: bg.id, ends_at: bg.ends_at });
}
/** Unreviewed emergency access, for managers and administrators other than whoever used it. */
export async function breakGlassReviews(ctx: Ctx) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    const rows = await prisma.binderBreakGlass.findMany({ where: { company_id: companyId }, orderBy: { started_at: 'desc' }, take: 100 });
    const learners = await prisma.binderLearner.findMany({ where: { id: { in: rows.map((r) => r.learner_id) } }, select: { id: true, ...nameSel } });
    const names = await userNames(rows.flatMap((r) => [r.user_id, r.reviewed_by_id]));
    await emitAudit({ actor: user, action: 'view', entity: 'BinderBreakGlass', target_label: 'Emergency access reviews', route_path: '/binder/staff' });
    return jsonify(rows.map((r) => ({
        id: r.id, by: names.get(r.user_id) ?? 'Unknown user', mine: r.user_id === user.id, learner_name: learners.find((l) => l.id === r.learner_id) ? learnerName(learners.find((l) => l.id === r.learner_id)!) : '—',
        reason: open(r.reason), started_at: r.started_at, ends_at: r.ends_at, overdue: !r.reviewed_at && Date.now() - +r.started_at > DAY,
        reviewed_by: r.reviewed_by_id ? names.get(r.reviewed_by_id) ?? null : null, reviewed_at: r.reviewed_at, review_note: r.review_note,
    })));
}
export async function reviewBreakGlass(ctx: Ctx, id: string, note: string) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    const r = await prisma.binderBreakGlass.findFirst({ where: { id, company_id: companyId } });
    if (!r) throw new Error('Not found');
    if (r.user_id === user.id) throw new Error("Someone else reviews your own emergency access");
    if (r.reviewed_at) throw new Error('Already reviewed');
    await prisma.$transaction(async (tx) => {
        await tx.binderBreakGlass.update({ where: { id }, data: { reviewed_by_id: user.id, reviewed_at: new Date(), review_note: text(note, 1000, 'Review note', true) } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderBreakGlass', entity_id: id, target_label: 'Reviewed emergency access', route_path: '/binder/staff' }, tx);
    });
    return true;
}

/** Counts only, for administrators (#5): open records, open flags, concerns this month. No names. */
export async function safeguardingCounts(companyId: string) {
    const monthAgo = new Date(Date.now() - 30 * DAY);
    const [records, flags, concerns, unreviewed] = await Promise.all([
        prisma.binderRecord.count({ where: { company_id: companyId, status: { not: 'closed' } } }),
        prisma.binderFlag.count({ where: { company_id: companyId, closed_at: null } }),
        prisma.binderConcern.count({ where: { company_id: companyId, created_at: { gte: monthAgo } } }),
        prisma.binderBreakGlass.count({ where: { company_id: companyId, reviewed_at: null } }),
    ]);
    return { open_records: records, open_flags: flags, concerns_30d: concerns, unreviewed_emergency_access: unreviewed };
}

