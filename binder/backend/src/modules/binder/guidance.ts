// Guidance for a learner's teachers (docs/BINDER-PLAN.md W3; mockup #80, #81, #84, #85, #115). The counselor sends
// classroom strategies and a check-in plan; the teacher sees those and the check-in timing, never results, notes or
// records. Ask Guidance is a short planning thread; anything that sounds like a concern is pointed to the concern form.
// Home & context is the counselor's panel only, sealed, and never used to blame a family.
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { sendNotification } from '@tracker/platform/lib/notification.js';
import { seal, open } from '@tracker/platform/lib/sealed.js';
import { jsonify, type Ctx } from '@tracker/platform/modules/_shared.js';
import { learnerName, oneOf, text, userNames } from './service.js';
import { learnerFor } from './progress.js';
import { restrictedFor } from './safeguarding.js';

const FREQUENCIES = ['daily', 'weekly', 'biweekly'] as const;
const FORMATS = ['drawing', 'walk_talk', 'lunch_bunch', 'feelings_cards'] as const;
/** Suggested strategies (curriculum §9.4 program responses); the counselor can add their own. */
export const SUGGESTED_STRATEGIES = [
    'Offer a real choice of role in group projects', 'Ask for their ideas first, in small groups', 'Praise effort and questions, not only answers',
    'Keep routines predictable and give warning before changes', 'Offer a break card and a calm corner', 'Use creative expression (drawing, story, movement) to share ideas',
    'Pair them with a steady, kind partner', 'Check in privately, not in front of the class',
];
const RED_FLAGS = /\b(hit|hits|hitting|hurt|hurts|bruise|bruises|abuse|unsafe|scared of|afraid of|touched|touching|cut|cutting|self[- ]harm|home alone|no food|hungry all|kill|die|secret)\b/i;
const DAY = 864e5;
const utcDay = (s: string) => new Date(`${String(s).slice(0, 10)}T00:00:00Z`);

/** The class teachers of a learner, for notices about strategies. */
const teachersOf = async (learnerId: string) => [...new Set((await prisma.binderClassStaff.findMany({ where: { class: { is_active: true, learners: { some: { learner_id: learnerId } } } }, select: { user_id: true } })).map((s) => s.user_id))];

// ================= strategies (#85) and the check-in plan (#84) =================
export async function sendStrategies(ctx: Ctx, learnerId: string, input: any) {
    const a = await restrictedFor(ctx, learnerId);
    const items = (Array.isArray(input?.items) ? input.items : []).map((x: unknown, i: number) => text(x, 200, `Strategy ${i + 1}`, true)!);
    if (!items.length || items.length > 8) throw new Error('Send 1 to 8 strategies');
    await prisma.$transaction(async (tx) => {
        await tx.binderStrategy.updateMany({ where: { learner_id: a.learner.id, active: true }, data: { active: false } });
        const s = await tx.binderStrategy.create({ data: { company_id: a.companyId, learner_id: a.learner.id, items, note: text(input?.note, 500, 'Note'), sent_by_id: a.user.id } });
        await emitAudit({ actor: a.user, action: 'create', entity: 'BinderStrategy', entity_id: s.id, target_label: `Classroom strategies for ${learnerName(a.learner)}`, route_path: `/binder/learners/${a.learner.id}?tab=wellbeing` }, tx);
    });
    for (const id of await teachersOf(a.learner.id)) {
        await sendNotification({ scope: 'self', target_user_id: id, type: 'info', title: 'New classroom strategies', message: 'Guidance sent strategies for a learner in your class. Open their Wellbeing tab.', url: `/binder/learners/${a.learner.id}?tab=wellbeing` }).catch(() => {});
    }
    return true;
}
export async function planCheckins(ctx: Ctx, learnerId: string, input: any) {
    const a = await restrictedFor(ctx, learnerId);
    const frequency = oneOf(input?.frequency, FREQUENCIES, 'How often');
    const weekday = frequency === 'daily' ? null : Number(input?.weekday);
    if (weekday !== null && (!Number.isInteger(weekday) || weekday < 1 || weekday > 5)) throw new Error('Pick a school day');
    const time = String(input?.time ?? '');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Pick a time');
    const weeks = Number(input?.weeks);
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 20) throw new Error('Plan 1 to 20 weeks');
    const starts_on = utcDay(input?.starts_on ?? new Date().toISOString());
    const ends_on = new Date(+starts_on + weeks * 7 * DAY - DAY);
    await prisma.$transaction(async (tx) => {
        await tx.binderCheckinPlan.updateMany({ where: { learner_id: a.learner.id, ended_at: null }, data: { ended_at: new Date() } });
        const p = await tx.binderCheckinPlan.create({ data: {
            company_id: a.companyId, learner_id: a.learner.id, frequency, weekday, time, starts_on, ends_on,
            format: oneOf(input?.format, FORMATS, 'Format'), tell_teacher: input?.tell_teacher !== false, created_by_id: a.user.id,
        } });
        await emitAudit({ actor: a.user, action: 'create', entity: 'BinderCheckinPlan', entity_id: p.id, target_label: `Check-in plan for ${learnerName(a.learner)}`, route_path: `/binder/learners/${a.learner.id}?tab=wellbeing` }, tx);
    });
    return true;
}

/**
 * The Wellbeing tab (#80). Teachers get the strategies and, if told, the check-in timing, never results or notes.
 * The counselor's view adds the format and who planned it.
 */
export async function wellbeing(ctx: Ctx, learnerId: string) {
    let counselor = false;
    let learner: any;
    try { learner = (await restrictedFor(ctx, learnerId)).learner; counselor = true; } catch { learner = (await learnerFor(ctx, learnerId)).learner; }
    const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
    const [strategy, plan] = await Promise.all([
        prisma.binderStrategy.findFirst({ where: { learner_id: learner.id, active: true }, orderBy: { created_at: 'desc' } }),
        prisma.binderCheckinPlan.findFirst({ where: { learner_id: learner.id, ended_at: null, ends_on: { gte: today } }, orderBy: { created_at: 'desc' } }),
    ]);
    const names = await userNames([strategy?.sent_by_id, plan?.created_by_id]);
    const showPlan = plan && (counselor || plan.tell_teacher);
    return jsonify({
        counselor,
        strategies: strategy ? { items: strategy.items, note: strategy.note, from: names.get(strategy.sent_by_id) ?? 'Guidance', at: strategy.created_at } : null,
        plan: showPlan ? { frequency: plan.frequency, weekday: plan.weekday, time: plan.time, starts_on: plan.starts_on, ends_on: plan.ends_on, ...(counselor ? { format: plan.format, by: names.get(plan.created_by_id) ?? null } : {}) } : null,
        suggested: counselor ? SUGGESTED_STRATEGIES : [],
    });
}

// ================= Ask Guidance (#115) =================
/** A learner's teachers and their counselors (or the record's owner) take part; nobody else. */
async function threadFor(ctx: Ctx, learnerId: string) {
    try { const a = await restrictedFor(ctx, learnerId); return { user: a.user, companyId: a.companyId, learner: a.learner, guidance: true }; } catch { /* not guidance */ }
    const t = await learnerFor(ctx, learnerId);
    return { ...t, guidance: false };
}
export async function guidanceThread(ctx: Ctx, learnerId: string) {
    const t = await threadFor(ctx, learnerId);
    const rows = await prisma.binderGuidanceMessage.findMany({ where: { learner_id: t.learner.id }, orderBy: { created_at: 'asc' }, take: 200 });
    for (const m of rows) {
        const read = (m.read_by as string[] | null) ?? [];
        if (!read.includes(t.user.id)) await prisma.binderGuidanceMessage.update({ where: { id: m.id }, data: { read_by: [...read, t.user.id] } });
    }
    const names = await userNames(rows.flatMap((m) => [m.author_id, ...(((m.read_by as string[] | null) ?? []))]));
    return jsonify(rows.map((m) => ({
        id: m.id, body: m.body, by: names.get(m.author_id) ?? 'Unknown user', mine: m.author_id === t.user.id, at: m.created_at,
        // The counselor can see who has read it (#115).
        read_by: t.guidance ? (((m.read_by as string[] | null) ?? []).filter((u) => u !== m.author_id).map((u) => names.get(u) ?? 'Unknown user')) : undefined,
    })));
}
/** Posts a planning question. Anything that sounds like a concern is stopped and pointed to the concern form first. */
export async function askGuidance(ctx: Ctx, learnerId: string, body: string, notAConcern = false) {
    const t = await threadFor(ctx, learnerId);
    const msg = text(body, 2000, 'Message', true)!;
    if (!notAConcern && RED_FLAGS.test(msg)) return { posted: false, concern: true };
    await prisma.binderGuidanceMessage.create({ data: { company_id: t.companyId, learner_id: t.learner.id, author_id: t.user.id, body: msg, read_by: [t.user.id] } });
    return { posted: true, concern: false };
}

// ================= Home & context (#81) =================
export async function homeContext(ctx: Ctx, learnerId: string) {
    const a = await restrictedFor(ctx, learnerId);
    const row = await prisma.binderHomeContext.findUnique({ where: { learner_id: a.learner.id } });
    await emitAudit({ actor: a.user, action: a.via === 'break_glass' ? 'break_glass' : 'view', entity: 'BinderHomeContext', entity_id: a.learner.id, target_label: `Home & context (${learnerName(a.learner)})`, route_path: `/binder/learners/${a.learner.id}?tab=home` });
    const names = await userNames([row?.updated_by_id]);
    return jsonify({ data: row ? JSON.parse(open(row.data) ?? '{}') : {}, updated_at: row?.updated_at ?? null, by: row ? names.get(row.updated_by_id) ?? null : null });
}
const CHECK = ['unknown', 'confirmed', 'concern'] as const;
export async function saveHomeContext(ctx: Ctx, learnerId: string, input: any) {
    const a = await restrictedFor(ctx, learnerId);
    const data = {
        languages: text(input?.languages, 200, 'Languages at home'), quiet_place: input?.quiet_place == null ? null : !!input.quiet_place,
        responsibilities: oneOf(input?.responsibilities, CHECK, 'Responsibilities beyond age', 'unknown'),
        online_supervised: oneOf(input?.online_supervised, CHECK, 'Online contact supervised', 'unknown'),
        notes: text(input?.notes, 3000, 'Notes'),
    };
    await prisma.$transaction(async (tx) => {
        await tx.binderHomeContext.upsert({ where: { learner_id: a.learner.id }, update: { data: seal(JSON.stringify(data))!, updated_by_id: a.user.id }, create: { company_id: a.companyId, learner_id: a.learner.id, data: seal(JSON.stringify(data))!, updated_by_id: a.user.id } });
        await emitAudit({ actor: a.user, action: 'update', entity: 'BinderHomeContext', entity_id: a.learner.id, target_label: `Home & context (${learnerName(a.learner)})`, route_path: `/binder/learners/${a.learner.id}?tab=home` }, tx);
    });
    return true;
}
