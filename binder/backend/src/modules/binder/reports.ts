// Quarter reports (docs/BINDER-PLAN.md W6; mockup #47, #14, #116, #86). Reports open once a quarter is closed: a
// class teacher drafts them from the data the Binder already holds (bands stored at close, observation and portfolio
// counts, the showcase pick), edits the words, finalizes (locked, fingerprinted) and shares to the family app. Wellbeing
// and MLCAT are never in a report. Families read the shared report and a plain-language guide in English or Filipino
// built from it, which never changes the report.
import crypto from 'node:crypto';
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { sendNotification } from '@tracker/platform/lib/notification.js';
import { jsonify, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, learnerName, text, userNames } from './service.js';
import { DIMENSIONS, learnerFor, type Dimension } from './progress.js';
import { guardianOf, auditIn } from './family.js';

const firstName = (l: { first_name: string; preferred_name?: string | null }) => l.preferred_name || l.first_name;
const termLabel = (t: { school_year: string; quarter: number }) => `${t.school_year} Q${t.quarter}`;

/** A class for one of its teachers: reports hold learners' scores, so rank opens nothing here. */
async function myClass(ctx: Ctx, classId: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const cls = await prisma.binderClass.findFirst({ where: { id: classId, company_id: companyId, staff: { some: { user_id: user.id } } }, include: { learners: { where: { learner: { deleted_at: null } }, include: { learner: true } } } });
    if (!cls) throw new Error('Class not found');
    return { user, companyId, cls };
}
/** The closed quarter reports are for: the one asked for, else the latest closed. */
async function closedTerm(companyId: string, termId?: string | null) {
    const term = await prisma.binderTerm.findFirst({ where: { company_id: companyId, locked_at: { not: null }, ...(termId ? { id: termId } : {}) }, orderBy: { ends_on: 'desc' } });
    if (!term) throw new Error('Reports open once a quarter is closed');
    return term;
}

// ---- words: pure, so they are unit tested ----
const DIM_EN: Record<Dimension, string> = { aptitude: 'taking up new ideas', attitude: 'how they approach learning', academic: 'schoolwork' };
const DIM_FIL: Record<Dimension, string> = { aptitude: 'pagkatuto ng bagong ideya', attitude: 'paraan ng pagkatuto', academic: 'mga aralin' };
const NEXT_STEP: Record<Dimension, string> = {
    aptitude: 'More chances to try new ideas in different tasks, and to say how they connect.',
    attitude: 'More chances to share their own questions in small groups.',
    academic: 'Practice explaining how they got an answer, with one example.',
};
const HOME: Record<'en' | 'fil', Record<Dimension, string>> = {
    en: { aptitude: 'Ask what they learned today and how it connects to something at home.', attitude: 'Ask for their opinion at dinner, and listen to the whole answer.', academic: 'Read together for 15 minutes and ask them to explain one part.' },
    fil: { aptitude: 'Tanungin kung ano ang natutunan niya ngayon at paano ito konektado sa bahay.', attitude: 'Tanungin ang opinyon niya sa hapunan, at pakinggan ang buong sagot.', academic: 'Magbasa nang magkasama nang 15 minuto at hilingin na ipaliwanag niya ang isang bahagi.' },
};
type Scores = Partial<Record<Dimension, { score_pct: number; band: string }>>;
/** Strongest and growing dimension by score; null when there is no score. */
export function strongAndGrowing(scores: Scores) {
    const xs = DIMENSIONS.filter((d) => scores[d]).sort((a, b) => scores[b]!.score_pct - scores[a]!.score_pct);
    return { strong: xs[0] ?? null, growing: xs.length > 1 ? xs[xs.length - 1] : null };
}
/** The draft's words from the data; the teacher rewrites them in the school's house style. */
export function draftText(first: string, scores: Scores, piece: { title: string; description: string | null } | null) {
    const { strong, growing } = strongAndGrowing(scores);
    const strengths = [
        strong ? `${first} is strongest in ${DIM_EN[strong]} this quarter.` : `${first} has a few entries this quarter.`,
        piece ? `In "${piece.title}"${piece.description ? `, ${piece.description.replace(/\.$/, '')}` : ''}.` : null,
    ].filter(Boolean).join(' ');
    return { strengths, next_steps: growing ? NEXT_STEP[growing] : 'Keep building on this quarter\'s work.' };
}
/** The family's plain-language guide (#116), from the finalized report only. */
export function explain(lang: 'en' | 'fil', first: string, scores: Scores) {
    const { strong, growing } = strongAndGrowing(scores);
    const D = lang === 'fil' ? DIM_FIL : DIM_EN;
    const short = lang === 'fil'
        ? [strong && `Mahusay si ${first} sa ${D[strong]}.`, growing && `Lumalago pa si ${first} sa ${D[growing]}.`]
        : [strong && `${first} is doing well in ${D[strong]}.`, growing && `${first} is still growing in ${D[growing]}.`];
    return {
        in_short: short.filter(Boolean).join(' '),
        strong: strong ? D[strong] : null, growing: growing ? D[growing] : null,
        home: HOME[lang][growing ?? strong ?? 'attitude'],
        questions: lang === 'fil' ? ['Paano siya sa grupo?', 'Ano ang susunod?'] : ['How are they in group work?', 'What comes next?'],
        note: lang === 'fil' ? 'Mula sa pinal na ulat lamang · hindi nito binabago ang ulat' : 'From the finalized report only · it never changes the report',
    };
}
export const reportFingerprint = (r: { learner_id: string; term_id: string; strengths: string; next_steps: string; built_from: unknown; at: string }) => crypto.createHash('sha256').update(JSON.stringify(r)).digest('hex');

// ---- staff ----
/** One learner's data for a quarter: what a draft is built from. */
async function buildFrom(learnerId: string, term: { id: string; starts_on: Date; ends_on: Date; rule_set_version: number | null }) {
    const range = { gte: term.starts_on, lte: term.ends_on };
    const [entries, portfolio, scores, pick] = await Promise.all([
        prisma.binderObservation.findMany({ where: { learner_id: learnerId, observed_on: range }, select: { ratings: true } }),
        prisma.binderEvidence.findMany({ where: { learner_id: learnerId, status: 'approved', deleted_at: null, created_at: { gte: term.starts_on, lte: new Date(+term.ends_on + 864e5) } }, orderBy: { created_at: 'desc' }, select: { id: true, title: true, description: true } }),
        prisma.binderDimensionScore.findMany({ where: { learner_id: learnerId, term_id: term.id } }),
        prisma.binderShowcasePick.findFirst({ where: { learner_id: learnerId, term_id: term.id } }),
    ]);
    const bands: Scores = Object.fromEntries(scores.map((s) => [s.dimension, { score_pct: Number(s.score_pct), band: s.band }]));
    const picked = pick ? portfolio.find((p) => p.id === pick.evidence_id) ?? null : null;
    const checks = entries.filter((e) => e.ratings && Object.values(e.ratings as object).some((x) => Array.isArray(x) && x.length)).length;
    return { observations: entries.length, rubric_checks: checks, portfolio: portfolio.length, bands, rules_version: term.rule_set_version, showcase: picked ? { title: picked.title, reflection: pick!.reflection } : null, piece: picked ?? portfolio[0] ?? null };
}

/** #47: a class's reports for a closed quarter, with each learner's status. */
export async function listReports(ctx: Ctx, classId: string, termId?: string | null) {
    const { companyId, cls } = await myClass(ctx, classId);
    const term = await closedTerm(companyId, termId);
    const reports = await prisma.binderReport.findMany({ where: { term_id: term.id, learner_id: { in: cls.learners.map((m) => m.learner_id) } } });
    const scored = new Set((await prisma.binderDimensionScore.findMany({ where: { term_id: term.id, learner_id: { in: cls.learners.map((m) => m.learner_id) } }, select: { learner_id: true } })).map((s) => s.learner_id));
    const terms = await prisma.binderTerm.findMany({ where: { company_id: companyId, locked_at: { not: null } }, orderBy: { ends_on: 'desc' }, select: { id: true, school_year: true, quarter: true } });
    const rows = cls.learners.map(({ learner: l }) => {
        const r = reports.find((x) => x.learner_id === l.id);
        // Casa keeps its own record (no bands), so it isn't blocked for having no score.
        const blocked = !r && l.level_code !== 'CASA' && !scored.has(l.id) ? 'No scores stored for this quarter: too few observations when it closed' : null;
        return { learner_id: l.id, name: learnerName(l), report_id: r?.id ?? null, status: r?.status ?? (blocked ? 'blocked' : 'not_started'), blocked, finalized_at: r?.finalized_at ?? null, shared_at: r?.shared_at ?? null };
    });
    return jsonify({ class_name: cls.name, term: { id: term.id, label: termLabel(term) }, terms: terms.map((t) => ({ id: t.id, label: termLabel(t) })), done: rows.filter((r) => r.status === 'final' || r.status === 'shared').length, rows });
}
/** Drafts every report not yet started (and not blocked) from the data. Each is still reviewed and finalized one by one. */
export async function draftReports(ctx: Ctx, classId: string, termId?: string | null) {
    const { user, companyId, cls } = await myClass(ctx, classId);
    const term = await closedTerm(companyId, termId);
    const list: any = await listReports(ctx, classId, term.id);
    let made = 0;
    for (const row of list.rows.filter((r: any) => r.status === 'not_started')) {
        const l = cls.learners.find((m) => m.learner_id === row.learner_id)!.learner;
        const { piece, ...from } = await buildFrom(l.id, term);
        const words = draftText(firstName(l), from.bands, piece);
        await prisma.binderReport.create({ data: { company_id: companyId, learner_id: l.id, term_id: term.id, class_id: cls.id, ...words, built_from: from as any, created_by_id: user.id } }).then(() => made++).catch(() => {});  // a parallel draft wins
    }
    await emitAudit({ actor: user, action: 'create', entity: 'BinderReport', entity_id: cls.id, target_label: `${made} report drafts for ${cls.name} (${termLabel(term)})`, route_path: '/binder/reports' });
    return made;
}
const reportFor = async (ctx: Ctx, id: string, write = false) => {
    const r = await prisma.binderReport.findFirst({ where: { id, company_id: companyOf(ctx) } });
    if (!r) throw new Error('Report not found');
    const { user, learner } = await learnerFor(ctx, r.learner_id, write);
    return { r, user, learner };
};
/** #14: the report for its editor; `print` logs a print (Word/PDF come from the print view). */
export async function getReport(ctx: Ctx, id: string, print = false) {
    const { r, user, learner } = await reportFor(ctx, id);
    const term = await prisma.binderTerm.findUniqueOrThrow({ where: { id: r.term_id } });
    const names = await userNames([r.finalized_by_id, r.shared_by_id, user.id]);
    if (print) await emitAudit({ actor: user, action: 'print', entity: 'BinderReport', entity_id: r.id, target_label: `Report ${learnerName(learner)} (${termLabel(term)})`, route_path: '/binder/reports' });
    return jsonify({
        ...r, learner_name: learnerName(learner), first_name: firstName(learner), grade: learner.grade_label, term_label: termLabel(term),
        finalized_by: r.finalized_by_id ? names.get(r.finalized_by_id) ?? null : null, shared_by: r.shared_by_id ? names.get(r.shared_by_id) ?? null : null,
        printed_by: print ? names.get(user.id) ?? null : null, explain: { en: explain('en', firstName(learner), (r.built_from as any).bands ?? {}), fil: explain('fil', firstName(learner), (r.built_from as any).bands ?? {}) },
    });
}
export async function saveReport(ctx: Ctx, id: string, input: any) {
    const { r } = await reportFor(ctx, id, true);
    if (r.status !== 'draft') throw new Error('A finalized report is locked');
    const { count } = await prisma.binderReport.updateMany({ where: { id, status: 'draft' }, data: { strengths: text(input?.strengths, 3000, 'Strengths', true)!, next_steps: text(input?.next_steps, 3000, 'Next steps', true)! } });
    if (!count) throw new Error('A finalized report is locked');
    return getReport(ctx, id);
}
/** Locks the report: from here its words and data never change, and the fingerprint proves it. */
export async function finalizeReport(ctx: Ctx, id: string) {
    const { r, user, learner } = await reportFor(ctx, id, true);
    if (r.status !== 'draft') throw new Error('This report is already finalized');
    const at = new Date();
    const fingerprint = reportFingerprint({ learner_id: r.learner_id, term_id: r.term_id, strengths: r.strengths, next_steps: r.next_steps, built_from: r.built_from, at: at.toISOString() });
    await prisma.$transaction(async (tx) => {
        const { count } = await tx.binderReport.updateMany({ where: { id, status: 'draft', updated_at: r.updated_at }, data: { status: 'final', finalized_at: at, finalized_by_id: user.id, fingerprint } });
        if (!count) throw new Error('The report changed while you were finalizing. Open it again.');
        await emitAudit({ actor: user, action: 'sign', entity: 'BinderReport', entity_id: id, target_label: `Report finalized: ${learnerName(learner)}`, route_path: '/binder/reports', changes: { after: { fingerprint } } }, tx);
    });
    return getReport(ctx, id);
}
/** Shares a finalized report to the family app and tells the child's guardians, without naming the child. */
export async function shareReport(ctx: Ctx, id: string) {
    const { r, user, learner } = await reportFor(ctx, id, true);
    if (r.status !== 'final') throw new Error(r.status === 'shared' ? 'Already shared' : 'Finalize the report first');
    await prisma.$transaction(async (tx) => {
        await tx.binderReport.update({ where: { id }, data: { status: 'shared', shared_at: new Date(), shared_by_id: user.id } });
        await emitAudit({ actor: user, action: 'share', entity: 'BinderReport', entity_id: id, target_label: `Report shared with the family: ${learnerName(learner)}`, route_path: '/binder/reports' }, tx);
    });
    const guardians = await prisma.binderGuardian.findMany({ where: { learner_id: r.learner_id, user_id: { not: null }, access: 'full', paused_at: null }, select: { user_id: true } });
    for (const g of guardians) await sendNotification({ scope: 'self', target_user_id: g.user_id!, type: 'info', title: 'A new report is ready', message: 'Open the family app to read it, with a plain-language guide.', url: `/family?child=${r.learner_id}`, created_by: user.id }).catch(() => {});
    return getReport(ctx, id);
}

// ---- showcase picks (#86) ----
export async function showcase(ctx: Ctx, classId: string, termId?: string | null) {
    const { companyId, cls } = await myClass(ctx, classId);
    const terms = await prisma.binderTerm.findMany({ where: { company_id: companyId }, orderBy: { starts_on: 'desc' } });
    const today = new Date();
    const term = (termId ? terms.find((t) => t.id === termId) : null) ?? terms.find((t) => t.starts_on <= today && t.ends_on >= today) ?? terms[0];
    if (!term) throw new Error('Add the school\'s quarters first');
    const ids = cls.learners.map((m) => m.learner_id);
    const [picks, pieces] = await Promise.all([
        prisma.binderShowcasePick.findMany({ where: { term_id: term.id, learner_id: { in: ids } } }),
        prisma.binderEvidence.findMany({ where: { learner_id: { in: ids }, status: 'approved', deleted_at: null }, orderBy: { created_at: 'desc' }, select: { id: true, learner_id: true, title: true, mime_type: true, created_at: true } }),
    ]);
    return jsonify({
        term: { id: term.id, label: termLabel(term), theme: term.theme }, picked: picks.length, learners: ids.length,
        rows: cls.learners.map(({ learner: l }) => {
            const p = picks.find((x) => x.learner_id === l.id);
            const mine = pieces.filter((x) => x.learner_id === l.id);
            return { learner_id: l.id, name: learnerName(l), grade: l.grade_label, pick: p ? { ...p, title: mine.find((x) => x.id === p.evidence_id)?.title ?? '(removed)' } : null, pieces: mine };
        }),
    });
}
export async function savePick(ctx: Ctx, input: any) {
    const { user, learner, companyId } = await learnerFor(ctx, String(input?.learner_id ?? ''), true);
    const term = await prisma.binderTerm.findFirst({ where: { id: String(input?.term_id ?? ''), company_id: companyId } });
    if (!term) throw new Error('Quarter not found');
    const piece = await prisma.binderEvidence.findFirst({ where: { id: String(input?.evidence_id ?? ''), learner_id: learner.id, status: 'approved', deleted_at: null } });
    if (!piece) throw new Error('Pick one of their approved portfolio pieces');
    const voice = input?.reflection_evidence_id ? await prisma.binderEvidence.findFirst({ where: { id: String(input.reflection_evidence_id), learner_id: learner.id, deleted_at: null } }) : null;
    if (input?.reflection_evidence_id && !voice) throw new Error('The reflection must be one of their own portfolio pieces');
    const reflection = text(input?.reflection, 500, 'Reflection');
    if (!reflection && !voice) throw new Error('Add their reflection: in their words, or a voice note or picture');
    const data = { evidence_id: piece.id, reflection, reflection_evidence_id: voice?.id ?? null, chosen_with_id: user.id };
    await prisma.binderShowcasePick.upsert({ where: { learner_id_term_id: { learner_id: learner.id, term_id: term.id } }, update: data, create: { ...data, company_id: companyId, learner_id: learner.id, term_id: term.id } });
    return true;
}

// ---- family (#116) ----
/** The family's shared reports for a child. */
export async function familyReports(ctx: Ctx, learnerId: string) {
    const { learner } = await guardianOf(ctx, learnerId);
    const rows = await prisma.binderReport.findMany({ where: { learner_id: learner.id, status: 'shared' }, orderBy: { shared_at: 'desc' } });
    const terms = await prisma.binderTerm.findMany({ where: { id: { in: rows.map((r) => r.term_id) } } });
    return jsonify(rows.map((r) => ({ id: r.id, term_label: termLabel(terms.find((t) => t.id === r.term_id)!), shared_at: r.shared_at })));
}
export async function familyReport(ctx: Ctx, id: string, lang?: string | null) {
    const r = await prisma.binderReport.findFirst({ where: { id, status: 'shared' } });
    if (!r) throw new Error('Not found');
    const { user, learner, companyId } = await guardianOf(ctx, r.learner_id);
    const term = await prisma.binderTerm.findUniqueOrThrow({ where: { id: r.term_id } });
    const L = lang === 'fil' ? 'fil' : 'en';
    const from = r.built_from as any;
    await auditIn(companyId, { actor: { id: user.id }, action: 'view', entity: 'BinderReport', entity_id: r.id, target_label: `Family read the report (${learnerName(learner)})`, route_path: '/family' });
    return jsonify({
        id: r.id, first_name: firstName(learner), term_label: termLabel(term), strengths: r.strengths, next_steps: r.next_steps, finalized_at: r.finalized_at, fingerprint: r.fingerprint,
        bands: Object.fromEntries(Object.entries(from.bands ?? {}).map(([d, s]: any) => [d, s.band])), showcase: from.showcase ?? null,
        explain: explain(L, firstName(learner), from.bands ?? {}),
    });
}
