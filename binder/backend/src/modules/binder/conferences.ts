// Parent-teacher conferences (docs/BINDER-PLAN.md W5; mockup #109, #110, #117). A class teacher opens times once; a family
// books a free one for their own child with how, a topic and a language; the teacher sees who booked and who hasn't,
// and opens prep notes built from the learner's page. Prep notes never carry restricted content, only what has been
// shared with that family.
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { sendNotification } from '@tracker/platform/lib/notification.js';
import { jsonify, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, learnerName, oneOf, shownNames, shownPhotos, text, userNames } from './service.js';
import { DIMENSIONS } from './progress.js';
import { auditIn, guardianOf } from './family.js';

const MODES = ['at_school', 'video', 'phone'] as const;
const LANGS = ['en', 'fil'] as const;
const firstName = (l: { first_name: string; preferred_name?: string | null }) => l.preferred_name || l.first_name;

/** The class, for one of its teachers. */
async function myClass(ctx: Ctx, classId: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const cls = await prisma.binderClass.findFirst({ where: { id: classId, company_id: companyId, staff: { some: { user_id: user.id } } }, include: { learners: { where: { learner: { deleted_at: null, status: 'active' } }, include: { learner: true } } } });
    if (!cls) throw new Error('Class not found');
    return { user, companyId, cls };
}

/** The teacher opens times (#110): each start time becomes a slot of `minutes`, skipping ones already open. */
export async function openSlots(ctx: Ctx, classId: string, input: any) {
    const { user, companyId, cls } = await myClass(ctx, classId);
    const minutes = Number(input?.minutes ?? 15);
    if (![10, 15, 20, 30].includes(minutes)) throw new Error('Slots are 10, 15, 20 or 30 minutes');
    const starts = (Array.isArray(input?.starts) ? input.starts : []).map((s: unknown) => new Date(String(s))).filter((d: Date) => !Number.isNaN(+d) && +d > Date.now());
    if (!starts.length || starts.length > 60) throw new Error('Open 1 to 60 future times');
    const room = text(input?.room, 60, 'Room');
    const { count } = await prisma.binderConferenceSlot.createMany({ data: starts.map((starts_at: Date) => ({ company_id: companyId, class_id: cls.id, teacher_id: user.id, starts_at, minutes, room })), skipDuplicates: true });
    await emitAudit({ actor: user, action: 'create', entity: 'BinderConferenceSlot', entity_id: cls.id, target_label: `${count} conference times for ${cls.name}`, route_path: '/binder/conferences' });
    return count;
}

/** The teacher's view (#110): open times with who booked, and the learners whose families haven't. */
export async function teacherConferences(ctx: Ctx, classId: string) {
    const { user, cls } = await myClass(ctx, classId);
    const slots = await prisma.binderConferenceSlot.findMany({ where: { class_id: cls.id, teacher_id: user.id, starts_at: { gte: new Date(Date.now() - 864e5) } }, orderBy: { starts_at: 'asc' } });
    const learners = cls.learners.map((m) => m.learner);
    const families = await userNames(slots.map((s) => s.guardian_user));
    const booked = new Set(slots.filter((s) => s.learner_id).map((s) => s.learner_id));
    return jsonify({
        class_name: cls.name, booked: booked.size, learners: learners.length,
        slots: slots.map((s) => ({ id: s.id, starts_at: s.starts_at, minutes: s.minutes, room: s.room, learner_id: s.learner_id, learner_name: s.learner_id ? learnerName(learners.find((l) => l.id === s.learner_id) ?? { first_name: '—', last_name: '' }) : null, family: s.guardian_user ? families.get(s.guardian_user) ?? null : null, mode: s.mode, topic: s.topic, language: s.language })),
        not_booked: learners.filter((l) => !booked.has(l.id)).map((l) => ({ learner_id: l.id, name: learnerName(l) })),
    });
}
/** Reminds the families of learners without a booking, in the family app. */
export async function remindFamilies(ctx: Ctx, classId: string) {
    const { user, cls } = await (async () => { const r = await myClass(ctx, classId); return r; })();
    const booked = new Set((await prisma.binderConferenceSlot.findMany({ where: { class_id: cls.id, learner_id: { not: null }, starts_at: { gte: new Date() } }, select: { learner_id: true } })).map((s) => s.learner_id));
    const waiting = cls.learners.filter((m) => !booked.has(m.learner_id)).map((m) => m.learner_id);
    const guardians = await prisma.binderGuardian.findMany({ where: { learner_id: { in: waiting }, user_id: { not: null }, access: 'full', paused_at: null }, select: { user_id: true } });
    for (const g of guardians) await sendNotification({ scope: 'self', target_user_id: g.user_id!, type: 'info', title: 'Book a parent–teacher conference', message: 'Pick a time in the family app calendar.', url: '/family/calendar', created_by: user.id }).catch(() => {});
    return guardians.length;
}

/** Free times with a child's class teachers (#109), for their family. */
export async function familySlots(ctx: Ctx, learnerId: string) {
    const { user, learner } = await guardianOf(ctx, learnerId);
    const classIds = (await prisma.binderClassLearner.findMany({ where: { learner_id: learner.id, class: { is_active: true } }, select: { class_id: true } })).map((m) => m.class_id);
    const slots = await prisma.binderConferenceSlot.findMany({ where: { class_id: { in: classIds }, learner_id: null, starts_at: { gt: new Date() } }, orderBy: { starts_at: 'asc' }, take: 120 });
    const [names, photos] = await Promise.all([shownNames(slots.map((s) => s.teacher_id)), shownPhotos(slots.map((s) => s.teacher_id), user.id)]);
    return jsonify(slots.map((s) => ({ id: s.id, starts_at: s.starts_at, minutes: s.minutes, room: s.room, teacher: names.get(s.teacher_id) ?? 'Teacher', teacher_photo: photos.get(s.teacher_id) ?? null })));
}
export async function bookSlot(ctx: Ctx, slotId: string, input: any) {
    const { user, learner, companyId } = await guardianOf(ctx, String(input?.learner_id ?? ''));
    const slot = await prisma.binderConferenceSlot.findUnique({ where: { id: slotId } });
    if (!slot || !(await prisma.binderClassLearner.findFirst({ where: { class_id: slot.class_id, learner_id: learner.id } }))) throw new Error('That time is not available');
    if (await prisma.binderConferenceSlot.findFirst({ where: { learner_id: learner.id, teacher_id: slot.teacher_id, starts_at: { gt: new Date() } } })) throw new Error(`${firstName(learner)} already has a conference booked with this teacher`);
    // Compare-and-set: two families picking the same time, one gets it.
    const { count } = await prisma.binderConferenceSlot.updateMany({ where: { id: slot.id, learner_id: null, starts_at: { gt: new Date() } }, data: {
        learner_id: learner.id, guardian_user: user.id, mode: oneOf(input?.mode, MODES, 'How', 'at_school'), topic: text(input?.topic, 300, 'Topic'), language: oneOf(input?.language, LANGS, 'Language', 'en'), booked_at: new Date(),
    } });
    if (!count) throw new Error('Someone just booked that time. Pick another.');
    await auditIn(companyId, { actor: { id: user.id }, action: 'create', entity: 'BinderConferenceSlot', entity_id: slot.id, target_label: `Conference booked for ${learnerName(learner)}`, route_path: '/binder/conferences' });
    await sendNotification({ scope: 'self', target_user_id: slot.teacher_id, type: 'info', title: 'A conference was booked', message: 'A family booked a conference time. Open Conferences in the Binder.', url: '/binder/conferences' }).catch(() => {});
    return true;
}
export async function cancelBooking(ctx: Ctx, slotId: string) {
    const user = requireUser(ctx);
    const slot = await prisma.binderConferenceSlot.findFirst({ where: { id: slotId, guardian_user: user.id } });
    if (!slot) throw new Error('Not found');
    await prisma.binderConferenceSlot.update({ where: { id: slot.id }, data: { learner_id: null, guardian_user: null, mode: null, topic: null, language: null, booked_at: null } });
    await auditIn(slot.company_id, { actor: { id: user.id }, action: 'update', entity: 'BinderConferenceSlot', entity_id: slot.id, target_label: 'Conference booking cancelled by the family', route_path: '/binder/conferences' });
    return true;
}

/**
 * Prep notes (#117): the family's topic and language, strengths and growing areas from the last closed quarter, the
 * portfolio pieces shared with them, and what has and hasn't been shared. Nothing restricted is shown to the teacher.
 */
export async function prepNotes(ctx: Ctx, slotId: string) {
    const user = requireUser(ctx);
    const slot = await prisma.binderConferenceSlot.findFirst({ where: { id: slotId, teacher_id: user.id, company_id: companyOf(ctx) } });
    if (!slot?.learner_id) throw new Error('Not found');
    const learner = await prisma.binderLearner.findUniqueOrThrow({ where: { id: slot.learner_id } });
    const [scores, shared, latestShare] = await Promise.all([
        prisma.binderDimensionScore.findMany({ where: { learner_id: learner.id, term: { locked_at: { not: null } } }, include: { term: true }, orderBy: { computed_at: 'desc' } }),
        prisma.binderEvidence.findMany({ where: { learner_id: learner.id, shared_at: { not: null }, deleted_at: null }, orderBy: { shared_at: 'desc' }, take: 5, select: { title: true, description: true } }),
        prisma.binderShare.findFirst({ where: { step: 'parents', record: { learner_id: learner.id } }, orderBy: { created_at: 'desc' }, select: { created_at: true } }),
    ]);
    const lastTerm = scores[0]?.term_id;
    const last = DIMENSIONS.map((d) => scores.find((s) => s.term_id === lastTerm && s.dimension === d)).filter((s): s is NonNullable<typeof s> => !!s);
    const sorted = [...last].sort((a, b) => Number(b.score_pct) - Number(a.score_pct));
    const family = (await userNames([slot.guardian_user])).get(slot.guardian_user!) ?? 'The family';
    await emitAudit({ actor: user, action: 'view', entity: 'BinderConferenceSlot', entity_id: slot.id, target_label: `Conference prep (${learnerName(learner)})`, route_path: '/binder/conferences' });
    return jsonify({
        learner_name: learnerName(learner), starts_at: slot.starts_at, room: slot.room, family, language: slot.language, mode: slot.mode, topic: slot.topic, notes: slot.notes,
        strength: sorted[0] ? sorted[0].dimension : null, growing: sorted.length > 1 ? sorted[sorted.length - 1].dimension : null, quarter: scores[0] ? `${scores[0].term.school_year} Q${scores[0].term.quarter}` : null,
        portfolio: shared,
        shared: [
            { what: scores[0] ? `${scores[0].term.school_year} Q${scores[0].term.quarter} bands in the family app` : 'No closed quarter yet', yes: !!scores[0] },
            { what: latestShare ? `Support plan summary (authorized ${latestShare.created_at.toISOString().slice(0, 10)})` : 'No support plan has been shared', yes: !!latestShare },
            { what: 'MLCAT results: never shared in conferences — don\'t discuss', yes: false },
        ],
        ask: ['What does your child enjoy at home?', 'When do they speak up most?', 'What would you like us to work on together?'],
    });
}
export async function saveConferenceNotes(ctx: Ctx, slotId: string, notes: string) {
    const user = requireUser(ctx);
    const slot = await prisma.binderConferenceSlot.findFirst({ where: { id: slotId, teacher_id: user.id, company_id: companyOf(ctx) } });
    if (!slot) throw new Error('Not found');
    await prisma.binderConferenceSlot.update({ where: { id: slot.id }, data: { notes: text(notes, 5000, 'Notes') } });
    return true;
}
