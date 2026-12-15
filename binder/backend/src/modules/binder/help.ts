// Help, support and search (docs/BINDER-PLAN.md W7; mockup #38, #43, #64; SECURITY-PHASES S5.7). Problem reports
// never carry learner data: learners' names in the text are replaced before it is stored, and the app adds only its
// version, the browser and the screen. Search covers only what the caller's role can open: their own classes' and care
// team's learners, their evidence and lessons; restricted records are never searchable, and rank opens nothing.
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { jsonify, requireRank, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { activeOn, companyOf, learnerName, oneOf, text, userNames } from './service.js';
import { registerAppSearch } from '@tracker/platform/core/org/app-search.js';

const STATUSES = ['open', 'resolved'] as const;

/** Replaces every word of a learner's name (first, last, preferred) with [learner] (S5.7). */
export function scrubNames(body: string, names: string[]) {
    const words = [...new Set(names.flatMap((n) => n.split(/\s+/)).filter((w) => w.length >= 2))].sort((a, b) => b.length - a.length);
    if (!words.length) return body;
    const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return body.replace(new RegExp(`(?<![\\p{L}])(${words.map(esc).join('|')})(?![\\p{L}])`, 'giu'), '[learner]');
}
async function learnerNames(companyId: string) {
    return (await prisma.binderLearner.findMany({ where: { company_id: companyId }, select: { first_name: true, last_name: true, preferred_name: true } })).flatMap((l) => [l.first_name, l.last_name, l.preferred_name ?? '']);
}

/** #64: describe the problem; the app adds its version and the browser, never learner records or notes. */
export async function reportProblem(ctx: Ctx, input: any) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const what = text(input?.what, 3000, 'What happened', true)!;
    const row = await prisma.binderProblemReport.create({ data: {
        company_id: companyId, user_id: user.id, screen: text(input?.screen, 100, 'Screen', true)!, what: scrubNames(what, await learnerNames(companyId)),
        app_version: text(input?.app_version, 40, 'App version'), browser: text(input?.browser, 300, 'Browser'), page: text(input?.page, 200, 'Page'),
    } });
    await emitAudit({ actor: user, action: 'create', entity: 'BinderProblemReport', entity_id: row.id, target_label: `Problem report: ${row.screen}`, route_path: '/binder/help' });
    return jsonify({ id: row.id, what: row.what });
}
/** IT (rank 90): the reports, newest first. */
export async function problemReports(ctx: Ctx) {
    requireRank(ctx, 90);
    const rows = await prisma.binderProblemReport.findMany({ where: { company_id: companyOf(ctx) }, orderBy: [{ status: 'asc' }, { created_at: 'desc' }], take: 100 });
    const names = await userNames(rows.map((r) => r.user_id));
    return jsonify(rows.map((r) => ({ ...r, by: names.get(r.user_id) ?? 'Unknown user' })));
}
export async function setProblemStatus(ctx: Ctx, id: string, status: string) {
    const user = requireRank(ctx, 90);
    const r = await prisma.binderProblemReport.findFirst({ where: { id, company_id: companyOf(ctx) } });
    if (!r) throw new Error('Report not found');
    await prisma.binderProblemReport.update({ where: { id }, data: { status: oneOf(status, STATUSES, 'Status') } });
    await emitAudit({ actor: user, action: 'update', entity: 'BinderProblemReport', entity_id: id, target_label: `Problem report ${status}`, route_path: '/binder/help' });
    return problemReports(ctx);
}

// ================= search (#38) =================
export type Hit = { kind: 'learner' | 'evidence' | 'lesson' | 'standard'; id: string; title: string; detail: string; link: string };
/** What the caller may search: learners in their own classes and care team, never more. */
registerAppSearch('binder', (user, q) => binderSearch({ user } as any, q));
export async function binderSearch(ctx: Ctx, q: string): Promise<Hit[]> {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const term = String(q ?? '').trim().slice(0, 60);
    if (term.length < 2) return [];
    const mine = { company_id: companyId, deleted_at: null, OR: [{ care_team: { some: { user_id: user.id, ...activeOn() } } }, { class_memberships: { some: { class: { staff: { some: { user_id: user.id } } } } } }] };
    const like = { contains: term };
    const [learners, evidence, lessons, standards] = await Promise.all([
        prisma.binderLearner.findMany({ where: { ...mine, AND: [{ OR: [{ first_name: like }, { last_name: like }, { preferred_name: like }] }] }, take: 8 }),
        prisma.binderEvidence.findMany({ where: { company_id: companyId, deleted_at: null, learner: mine, OR: [{ title: like }, { description: like }] }, include: { learner: true }, orderBy: { created_at: 'desc' }, take: 8 }),
        prisma.binderLesson.findMany({ where: { company_id: companyId, title: like, class_id: { in: (await prisma.binderClassStaff.findMany({ where: { user_id: user.id }, select: { class_id: true } })).map((c) => c.class_id) } }, orderBy: { on_date: 'desc' }, take: 6 }),
        prisma.binderStandard.findMany({ where: { company_id: companyId, OR: [{ code: like }, { statement: like }] }, take: 4 }),
    ]);
    return [
        ...learners.map((l): Hit => ({ kind: 'learner', id: l.id, title: learnerName(l), detail: [l.grade_label, l.learner_number].filter(Boolean).join(' · '), link: `/binder/learners/${l.id}` })),
        ...evidence.map((e): Hit => ({ kind: 'evidence', id: e.id, title: learnerName(e.learner), detail: `"${e.title}" · portfolio`, link: `/binder/learners/${e.learner_id}?tab=portfolio` })),
        ...lessons.map((l): Hit => ({ kind: 'lesson', id: l.id, title: l.title, detail: `Lesson · ${l.on_date.toISOString().slice(0, 10)}`, link: `/binder/pacing?lesson=${l.id}` })),
        ...standards.map((s): Hit => ({ kind: 'standard', id: s.id, title: s.code, detail: s.statement, link: '/binder/curriculum' })),
    ];
}
