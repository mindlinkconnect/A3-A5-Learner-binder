// Enroll, transfer, withdraw (docs/BINDER-PLAN.md W6; mockup #101). Rank 80 (the school office). A class assignment
// has a start day: until then the learner stays where they are, and from that day the new teacher sees them (an hourly
// job applies moves that are due). Leaving the school keeps every record (retention rules apply); it only takes the
// learner out of classes and active lists.
import { onlyOne } from '@tracker/platform/lib/jobLock.js';
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { sendNotification } from '@tracker/platform/lib/notification.js';
import { jsonify, requireRank, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, dateStr, learnerName, oneOf, text, userNames, ROUTE } from './service.js';

const utcDay = (s: string) => new Date(`${s}T00:00:00Z`);
const today = () => utcDay(new Date().toISOString().slice(0, 10));
const LEAVE = ['transfer', 'withdraw'] as const;
/** Only the last four characters of the learner number (LRN) are shown. */
export const maskNumber = (n: string | null) => (n ? `•••• ${n.slice(-4)}` : null);

async function learnerIn(ctx: Ctx, id: string) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    const learner = await prisma.binderLearner.findFirst({ where: { id, company_id: companyId, deleted_at: null } });
    if (!learner) throw new Error('Learner not found');
    return { user, companyId, learner };
}

/** The enrollment card: classes, a move waiting for its day, and the history (#101). */
export async function enrollment(ctx: Ctx, learnerId: string) {
    const { companyId, learner } = await learnerIn(ctx, learnerId);
    const [members, moves, classes, privacy, invites] = await Promise.all([
        prisma.binderClassLearner.findMany({ where: { learner_id: learner.id }, include: { class: { select: { id: true, name: true } } } }),
        prisma.binderClassMove.findMany({ where: { learner_id: learner.id }, orderBy: { created_at: 'asc' } }),
        prisma.binderClass.findMany({ where: { company_id: companyId, is_active: true }, include: { staff: { select: { user_id: true } } }, orderBy: { name: 'asc' } }),
        prisma.binderConsent.findFirst({ where: { learner_id: learner.id, type: 'privacy', status: 'signed' }, orderBy: { signed_at: 'asc' } }),
        prisma.binderGuardianInvite.findMany({ where: { guardian: { learner_id: learner.id } }, include: { guardian: { select: { name: true } } }, orderBy: { created_at: 'asc' } }),
    ]);
    const names = await userNames(classes.flatMap((c) => c.staff.map((s) => s.user_id)));
    const className = (id: string | null) => classes.find((c) => c.id === id)?.name ?? (id ? 'A class no longer active' : null);
    const history = [
        { at: learner.enrolled_on ?? learner.created_at, what: 'Enrolled', detail: privacy?.signed_at ? `privacy notice signed ${privacy.signed_at.toISOString().slice(0, 10)}` : 'privacy notice not signed yet' },
        ...invites.map((i) => ({ at: i.created_at, what: `Guardian invited (${i.guardian.name})`, detail: i.used_at ? `accepted ${i.used_at.toISOString().slice(0, 10)}` : i.expires_at < new Date() ? 'expired' : 'waiting' })),
        ...moves.filter((m) => m.applied_at).map((m) => ({ at: m.starts_on, what: m.to_class_id ? `Joined ${className(m.to_class_id)}` : 'Left all classes', detail: m.note })),
        ...(learner.left_on ? [{ at: learner.left_on, what: learner.left_reason === 'transfer' ? `Transferred${learner.transfer_school ? ` to ${learner.transfer_school}` : ''}` : 'Withdrawn', detail: 'Records kept by the retention rules' }] : []),
    ].sort((a, b) => new Date(a.at).toISOString().slice(0, 10).localeCompare(new Date(b.at).toISOString().slice(0, 10)));  // by day; same-day events keep their order
    return jsonify({
        name: learnerName(learner), learner_number: maskNumber(learner.learner_number), date_of_birth: learner.date_of_birth, level_code: learner.level_code, status: learner.status,
        left: learner.left_on ? { on: learner.left_on, reason: learner.left_reason, school: learner.transfer_school } : null,
        classes: members.map((m) => m.class),
        pending: moves.filter((m) => !m.applied_at).map((m) => ({ id: m.id, class_name: className(m.to_class_id), starts_on: m.starts_on })),
        options: classes.map((c) => ({ id: c.id, name: c.name, teachers: c.staff.map((s) => names.get(s.user_id) ?? '').filter(Boolean) })),
        history,
    });
}

/** Applies one move: the learner leaves their current classes and joins the new one; its teachers are told. */
async function applyMove(id: string) {
    const m = await prisma.binderClassMove.findUnique({ where: { id } });
    if (!m || m.applied_at) return;
    const applied = await prisma.$transaction(async (tx) => {
        const { count } = await tx.binderClassMove.updateMany({ where: { id, applied_at: null }, data: { applied_at: new Date() } });
        if (!count) return false;
        await tx.binderClassLearner.deleteMany({ where: { learner_id: m.learner_id, ...(m.to_class_id ? { class_id: { not: m.to_class_id } } : {}) } });
        if (m.to_class_id) await tx.binderClassLearner.upsert({ where: { class_id_learner_id: { class_id: m.to_class_id, learner_id: m.learner_id } }, update: {}, create: { company_id: m.company_id, class_id: m.to_class_id, learner_id: m.learner_id } });
        return true;
    });
    if (applied && m.to_class_id) {
        const staff = await prisma.binderClassStaff.findMany({ where: { class_id: m.to_class_id }, select: { user_id: true } });
        for (const s of staff) await sendNotification({ scope: 'self', target_user_id: s.user_id, type: 'info', title: 'A learner joined your class', message: 'Open Learners in the Binder to see your class list.', url: '/binder/learners', created_by: m.created_by_id }).catch(() => {});
    }
}
/** Moves whose day has come. */
export async function applyDueMoves() {
    const due = await prisma.binderClassMove.findMany({ where: { applied_at: null, starts_on: { lte: today() } }, select: { id: true } });
    for (const d of due) await applyMove(d.id).catch((e) => console.error('[binder] class move', d.id, e?.message ?? e));
    return due.length;
}
let watch: NodeJS.Timeout | null = null;
export function startMoveWatch() {
    if (watch) return;
    // Learners' class moves and staff homeroom assignments (staff.ts) both start and end on days.
    const tick = () => onlyOne('binder-moves', async () => { await applyDueMoves().catch(() => {}); const { applyStaffAssignments } = await import('./staff.js'); await applyStaffAssignments().catch((e) => console.error('[binder] staff assignments', e?.message ?? e)); });
    tick();
    watch = setInterval(tick, 60 * 60_000);
    watch.unref?.();
}

/** Assigns a class from a day (today or later). A move still waiting is replaced. */
export async function assignClass(ctx: Ctx, learnerId: string, input: any) {
    const { user, companyId, learner } = await learnerIn(ctx, learnerId);
    if (learner.left_on) throw new Error('This learner has left the school');
    const cls = await prisma.binderClass.findFirst({ where: { id: String(input?.class_id ?? ''), company_id: companyId, is_active: true } });
    if (!cls) throw new Error('Class not found');
    const starts = utcDay(dateStr(input?.starts_on, 'Start day'));
    if (starts < today()) throw new Error('The start day is today or later');
    const move = await prisma.$transaction(async (tx) => {
        await tx.binderClassMove.deleteMany({ where: { learner_id: learner.id, applied_at: null } });
        const m = await tx.binderClassMove.create({ data: { company_id: companyId, learner_id: learner.id, to_class_id: cls.id, starts_on: starts, note: text(input?.note, 200, 'Note'), created_by_id: user.id } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderLearner', entity_id: learner.id, target_label: `${learnerName(learner)} → ${cls.name} from ${starts.toISOString().slice(0, 10)}`, route_path: `${ROUTE}/${learner.id}` }, tx);
        return m;
    });
    if (starts <= today()) await applyMove(move.id);
    return enrollment(ctx, learnerId);
}

/** Transfer or withdraw: out of every class from that day, records kept. */
export async function leaveSchool(ctx: Ctx, learnerId: string, input: any) {
    const { user, companyId, learner } = await learnerIn(ctx, learnerId);
    if (learner.left_on) throw new Error('This learner has already left');
    const kind = oneOf(input?.kind, LEAVE, 'Transfer or withdraw');
    const on = utcDay(dateStr(input?.on, 'Last day'));
    const school = kind === 'transfer' ? text(input?.school, 150, 'New school') : null;
    const note = text(input?.note, 200, 'Note');
    await prisma.$transaction(async (tx) => {
        await tx.binderLearner.update({ where: { id: learner.id }, data: { status: 'inactive', left_on: on, left_reason: kind, transfer_school: school } });
        await tx.binderClassMove.deleteMany({ where: { learner_id: learner.id, applied_at: null } });
        await tx.binderClassLearner.deleteMany({ where: { learner_id: learner.id } });
        await tx.binderClassMove.create({ data: { company_id: companyId, learner_id: learner.id, to_class_id: null, starts_on: on, applied_at: new Date(), note: note ?? (kind === 'transfer' ? 'Transferred' : 'Withdrawn'), created_by_id: user.id } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderLearner', entity_id: learner.id, target_label: `${learnerName(learner)} ${kind === 'transfer' ? `transferred${school ? ` to ${school}` : ''}` : 'withdrawn'} (${on.toISOString().slice(0, 10)})`, route_path: `${ROUTE}/${learner.id}`, changes: { after: { kind, on, school, note } } }, tx);
    });
    return enrollment(ctx, learnerId);
}
