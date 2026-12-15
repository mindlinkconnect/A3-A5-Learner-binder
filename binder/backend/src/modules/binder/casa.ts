// Casa's own workflow (docs/BINDER-PLAN.md W2, mockup #29, #30): the work cycle a Casa guide observes, and progress by
// Montessori area and lesson stage. No rubric, no quiz score and no 1-4 band: Casa is kept out of grade-band scoring.
// Same access as every learner record: the learner's class staff and care team; rank opens nothing.
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { jsonify, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, dateStr, learnerName, oneOf, text, userNames } from './service.js';
import { learnerFor } from './progress.js';

export const AREAS = ['practical_life', 'sensorial', 'language', 'math', 'culture'] as const;
export const CONCENTRATION = ['brief', 'sustained', 'deep'] as const;
export const STAGES = ['presented', 'practicing', 'mastered'] as const;
/** How the child worked (#29), observed, never a score. */
export const SOCIAL = ['alone_calm', 'alone_help', 'with_friend', 'small_group', 'watching'] as const;
const DAY = 864e5;
const utcDay = (s: string) => new Date(`${s}T00:00:00Z`);
const closedTerm = (companyId: string, on: Date) => prisma.binderTerm.findFirst({ where: { company_id: companyId, starts_on: { lte: on }, ends_on: { gte: on }, locked_at: { not: null } } });
const count = (v: unknown, label: string, max: number) => {
    if (v == null || v === '') return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > max) throw new Error(`${label} must be a whole number from 0 to ${max}`);
    return n;
};

/** A guide logs one work cycle for a Casa learner (#29). Only Casa learners have this record. */
export async function logWorkCycle(ctx: Ctx, input: any) {
    const { user, companyId, learner } = await learnerFor(ctx, String(input?.learner_id ?? ''), true);
    if (learner.level_code !== 'CASA') throw new Error('The work-cycle record is for Casa learners. Log other learners under Observations.');
    // The mobile app's offline queue resends an entry whose reply was lost: hand back the first one, never a second.
    const client_id = input.client_id == null ? null : text(input.client_id, 64, 'Client id');
    if (client_id) {
        const seen = await prisma.binderWorkCycle.findUnique({ where: { company_id_client_id: { company_id: companyId, client_id } } });
        if (seen) {
            if (seen.created_by_id !== user.id || seen.learner_id !== learner.id) throw new Error('This entry id is already taken');
            return { id: seen.id, repeat: true };
        }
    }
    const on = dateStr(input.observed_on, 'Date');
    if (on > new Date(Date.now() + DAY).toISOString().slice(0, 10)) throw new Error("The date can't be in the future");
    const observed_on = utcDay(on);
    if (await closedTerm(companyId, observed_on)) throw new Error('That quarter is closed, so nothing can be added to it');
    const class_id = input.class_id ? String(input.class_id) : null;
    if (class_id && !(await prisma.binderClassLearner.findFirst({ where: { class_id, learner_id: learner.id } }))) throw new Error('Class not found');
    const row = await prisma.$transaction(async (tx) => {
        const r = await tx.binderWorkCycle.create({ data: {
            company_id: companyId, learner_id: learner.id, class_id, observed_on,
            area: oneOf(input.area, AREAS, 'Area'), work: text(input.work, 120, 'Work', true)!, chosen_freely: input.chosen_freely !== false,
            concentration: oneOf(input.concentration, CONCENTRATION, 'Concentration'), minutes: count(input.minutes, 'Minutes', 240), repetitions: count(input.repetitions, 'Repetitions', 50),
            stage: oneOf(input.stage, STAGES, 'Lesson stage'), next_lesson: text(input.next_lesson, 120, 'Next lesson'), note: text(input.note, 1000, 'Note'), created_by_id: user.id, client_id,
            social: input.social ? oneOf(input.social, SOCIAL, 'How they worked') : null,
        } });
        await emitAudit({ actor: user, action: 'create', entity: 'BinderWorkCycle', entity_id: r.id, target_label: `Work cycle (${learnerName(learner)})`, route_path: '/binder/observations' }, tx);
        return r;
    });
    return { id: row.id };
}

/** The author removes their own entry while its quarter is open. */
export async function deleteWorkCycle(ctx: Ctx, id: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const row = await prisma.binderWorkCycle.findFirst({ where: { id, company_id: companyId, created_by_id: user.id }, include: { learner: true } });
    if (!row) throw new Error('Entry not found');
    if (await closedTerm(companyId, row.observed_on)) throw new Error("That quarter is closed, so its entries can't be removed");
    await prisma.$transaction(async (tx) => {
        await tx.binderWorkCycle.delete({ where: { id } });
        await emitAudit({ actor: user, action: 'delete', entity: 'BinderWorkCycle', entity_id: id, target_label: `Work cycle (${learnerName(row.learner)})`, route_path: '/binder/observations' }, tx);
    });
    return true;
}

/** Each work's latest stage, the stage counts per area, and the lessons the guide noted to present next. */
export function progressByArea(rows: { area: string; work: string; stage: string; next_lesson: string | null; observed_on: Date }[]) {
    const latest = new Map<string, (typeof rows)[number]>();
    for (const r of [...rows].sort((a, b) => +a.observed_on - +b.observed_on)) latest.set(`${r.area}|${r.work.toLowerCase()}`, r);
    const works = [...latest.values()];
    return AREAS.map((area) => {
        const mine = works.filter((w) => w.area === area);
        return {
            area,
            stages: Object.fromEntries(STAGES.map((s) => [s, mine.filter((w) => w.stage === s).length])) as Record<(typeof STAGES)[number], number>,
            works: mine.map((w) => ({ work: w.work, stage: w.stage, since: w.observed_on })),
            next: [...new Set(mine.filter((w) => w.stage !== 'mastered' && w.next_lesson).map((w) => w.next_lesson!))],
        };
    });
}

/** Weekly concentration for the last eight weeks: how many cycles, how many deep, and the average length. */
export function concentrationTrend(rows: { observed_on: Date; concentration: string; minutes: number | null }[], today = new Date()) {
    const start = +new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) - 55 * DAY;
    return Array.from({ length: 8 }, (_, i) => {
        const from = start + i * 7 * DAY, to = from + 7 * DAY;
        const wk = rows.filter((r) => +r.observed_on >= from && +r.observed_on < to);
        const mins = wk.map((r) => r.minutes).filter((m): m is number => m != null);
        return { week_of: new Date(from).toISOString().slice(0, 10), cycles: wk.length, deep: wk.filter((r) => r.concentration === 'deep').length, avg_minutes: mins.length ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) : null };
    });
}

/** A Casa learner's progress (#30) and their recent work cycles, for their guides and care team. */
export async function casaProgress(ctx: Ctx, learnerId: string) {
    const { user, learner } = await learnerFor(ctx, learnerId);
    const rows = await prisma.binderWorkCycle.findMany({ where: { learner_id: learner.id }, orderBy: [{ observed_on: 'desc' }, { created_at: 'desc' }], take: 300 });
    const names = await userNames(rows.map((r) => r.created_by_id));
    return jsonify({
        areas: progressByArea(rows), trend: concentrationTrend(rows),
        recent: rows.slice(0, 30).map(({ company_id, created_by_id, ...r }) => ({ ...r, by: names.get(created_by_id) ?? 'Unknown user', mine: created_by_id === user.id })),
    });
}
