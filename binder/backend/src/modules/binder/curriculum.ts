// Curriculum (docs/BINDER-PLAN.md W6). Standards & crosswalk (#46): the curriculum lead (a school role) or an
// administrator writes them, every teacher reads them. Pacing (#16) and lessons (#87): a class's own teachers plan its
// units and days; managers and the curriculum lead read them. No learner data lives here.
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { jsonify, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, dateStr, learnerName, nameSel, oneOf, rankOf, text } from './service.js';
import { rolesOf } from './safeguarding.js';

export const STAGES = ['CASA', 'G1', 'G2', 'G3'] as const;
export const APPROACHES = ['waldorf', 'montessori', 'reggio', 'direct'] as const;
const KINDS = ['lesson', 'summative'] as const;
const STATUSES = ['draft', 'approved'] as const;
const DAY = 864e5;
const utcDay = (s: string) => new Date(`${s}T00:00:00Z`);

async function curriculumLead(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const lead = rankOf(user) >= 90 || (await rolesOf(companyId, user.id)).includes('curriculum_lead');
    return { user, companyId, lead };
}

// ================= standards & crosswalk (#46) =================
export async function listStandards(ctx: Ctx, subject?: string | null) {
    const { companyId, lead } = await curriculumLead(ctx);
    const rows = await prisma.binderStandard.findMany({ where: { company_id: companyId, ...(subject ? { subject } : {}) }, orderBy: [{ subject: 'asc' }, { strand: 'asc' }, { code: 'asc' }] });
    const subjects = (await prisma.binderStandard.findMany({ where: { company_id: companyId }, distinct: ['subject'], select: { subject: true }, orderBy: { subject: 'asc' } })).map((s) => s.subject);
    return jsonify({ can_edit: lead, subjects, stages: STAGES, standards: rows });
}
export async function saveStandard(ctx: Ctx, id: string | null | undefined, input: any) {
    const { user, companyId, lead } = await curriculumLead(ctx);
    if (!lead) throw new Error('Only the curriculum lead edits standards; teachers read them');
    const before = id ? await prisma.binderStandard.findFirst({ where: { id, company_id: companyId } }) : null;
    if (id && !before) throw new Error('Standard not found');
    const code = text(input?.code, 40, 'Code', true)!.toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9.\-]{1,39}$/.test(code)) throw new Error('Codes use letters, digits, dots and dashes, e.g. SCI-2.LT.1');
    const data = {
        subject: text(input?.subject, 40, 'Subject', true)!, strand: text(input?.strand, 100, 'Strand', true)!, stage: oneOf(input?.stage, STAGES, 'Stage'), code,
        statement: text(input?.statement, 500, 'Statement', true)!, outcome: text(input?.outcome, 300, 'Outcome'), deped_code: text(input?.deped_code, 40, 'DepEd code'),
        method: text(input?.method, 200, 'Method'), evidence: text(input?.evidence, 200, 'Evidence'), status: oneOf(input?.status, STATUSES, 'Status', 'draft'),
    };
    if (await prisma.binderStandard.findFirst({ where: { company_id: companyId, code, ...(id ? { id: { not: id } } : {}) } })) throw new Error(`${code} is already used`);
    const row = await prisma.$transaction(async (tx) => {
        const r = id ? await tx.binderStandard.update({ where: { id }, data }) : await tx.binderStandard.create({ data: { ...data, company_id: companyId, created_by_id: user.id } });
        await emitAudit({ actor: user, action: id ? 'update' : 'create', entity: 'BinderStandard', entity_id: r.id, target_label: `Standard ${code}`, route_path: '/binder/curriculum', changes: id ? { before, after: data } : undefined }, tx);
        return r;
    });
    return jsonify(row);
}
export async function deleteStandard(ctx: Ctx, id: string) {
    const { user, companyId, lead } = await curriculumLead(ctx);
    if (!lead) throw new Error('Only the curriculum lead edits standards');
    const s = await prisma.binderStandard.findFirst({ where: { id, company_id: companyId } });
    if (!s) throw new Error('Standard not found');
    if (s.status === 'approved') throw new Error('An approved standard can be set back to draft first, then removed');
    await prisma.binderStandard.delete({ where: { id } });
    await emitAudit({ actor: user, action: 'delete', entity: 'BinderStandard', entity_id: id, target_label: `Standard ${s.code}`, route_path: '/binder/curriculum' });
    return true;
}

// ================= pacing (#16) and lessons (#87) =================
/** A class for its teachers (write), or for managers and the curriculum lead (read). Anyone else: not found. */
async function classFor(ctx: Ctx, classId: string, write = false) {
    const { user, companyId, lead } = await curriculumLead(ctx);
    const cls = await prisma.binderClass.findFirst({ where: { id: classId, company_id: companyId }, include: { staff: { select: { user_id: true } } } });
    const teaches = !!cls?.staff.some((s) => s.user_id === user.id);
    if (!cls || (!teaches && !lead && rankOf(user) < 80)) throw new Error('Class not found');
    if (write && !teaches) throw new Error("Only the class's teachers plan its lessons");
    return { user, companyId, cls, teaches };
}
/** Week 1 starts on the Monday of the quarter's first week. */
export const weekOf = (termStart: Date, d: Date) => Math.floor((+d - +mondayOf(termStart)) / (7 * DAY)) + 1;
export const mondayOf = (d: Date) => new Date(+d - ((d.getUTCDay() + 6) % 7) * DAY);
const termLabel = (t: { school_year: string; quarter: number }) => `${t.school_year} Q${t.quarter}`;

/** A class's quarter: the year's themes, units by week, and one week's days with their lessons. */
export async function pacing(ctx: Ctx, classId: string, termId?: string | null, week?: number | null) {
    const { companyId, cls, teaches } = await classFor(ctx, classId);
    const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
    const terms = await prisma.binderTerm.findMany({ where: { company_id: companyId }, orderBy: { starts_on: 'asc' } });
    const term = (termId ? terms.find((t) => t.id === termId) : null) ?? terms.find((t) => t.starts_on <= today && t.ends_on >= today) ?? terms.at(-1);
    if (!term) return jsonify({ class_name: cls.name, can_edit: teaches, term: null, terms: [], units: [], week: null });
    const weeks = weekOf(term.starts_on, term.ends_on);
    const current = today >= term.starts_on && today <= term.ends_on ? weekOf(term.starts_on, today) : null;
    const n = Math.min(Math.max(Number(week) || current || 1, 1), weeks);
    const monday = new Date(+mondayOf(term.starts_on) + (n - 1) * 7 * DAY);
    const [units, lessons] = await Promise.all([
        prisma.binderUnit.findMany({ where: { class_id: cls.id, term_id: term.id }, orderBy: { week_from: 'asc' } }),
        prisma.binderLesson.findMany({ where: { class_id: cls.id, on_date: { gte: monday, lt: new Date(+monday + 5 * DAY) } }, orderBy: [{ on_date: 'asc' }, { created_at: 'asc' }] }),
    ]);
    const steps = lessons.map((l) => l.steps as Record<string, string | null>);
    return jsonify({
        class_name: cls.name, can_edit: teaches,
        term: { id: term.id, label: termLabel(term), theme: term.theme, weeks, current_week: current },
        terms: terms.filter((t) => t.school_year === term.school_year).map((t) => ({ id: t.id, quarter: t.quarter, theme: t.theme })),
        units: units.map((u) => ({ ...u, now: n >= u.week_from && n <= u.week_to })),
        week: {
            n, monday,
            days: Array.from({ length: 5 }, (_, i) => { const d = new Date(+monday + i * DAY); return { date: d, lessons: lessons.filter((l) => +l.on_date === +d) }; }),
            standards: [...new Set(lessons.flatMap((l) => (l.standards as string[]) ?? []))],
            scaffold: { model: steps.filter((s) => s?.model).length, group: steps.filter((s) => s?.group).length, alone: steps.filter((s) => s?.alone).length },
            spiral: units.filter((u) => n >= u.week_from && n <= u.week_to && u.spiral_note).map((u) => ({ unit: u.title, note: u.spiral_note })),
        },
    });
}
export async function saveUnit(ctx: Ctx, classId: string, id: string | null | undefined, input: any) {
    const { user, companyId, cls } = await classFor(ctx, classId, true);
    const term = await prisma.binderTerm.findFirst({ where: { id: String(input?.term_id ?? ''), company_id: companyId } });
    if (!term) throw new Error('Quarter not found');
    const weeks = weekOf(term.starts_on, term.ends_on);
    const from = Number(input?.week_from), to = Number(input?.week_to);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > weeks) throw new Error(`Weeks run from 1 to ${weeks}, the first no later than the last`);
    if (id && !(await prisma.binderUnit.findFirst({ where: { id, class_id: cls.id } }))) throw new Error('Unit not found');
    const data = { term_id: term.id, title: text(input?.title, 100, 'Title', true)!, week_from: from, week_to: to, spiral_note: text(input?.spiral_note, 200, 'Spiral') };
    const row = id ? await prisma.binderUnit.update({ where: { id }, data }) : await prisma.binderUnit.create({ data: { ...data, company_id: companyId, class_id: cls.id, created_by_id: user.id } });
    return jsonify(row);
}
export async function deleteUnit(ctx: Ctx, id: string) {
    const u = await prisma.binderUnit.findFirst({ where: { id, company_id: companyOf(ctx) } });
    if (!u) throw new Error('Unit not found');
    await classFor(ctx, u.class_id, true);
    await prisma.binderUnit.delete({ where: { id } });
    return true;
}

export async function getLesson(ctx: Ctx, id: string) {
    const l = await prisma.binderLesson.findFirst({ where: { id, company_id: companyOf(ctx) } });
    if (!l) throw new Error('Lesson not found');
    const { cls, teaches } = await classFor(ctx, l.class_id);
    const codes = (l.standards as string[]) ?? [];
    const standards = await prisma.binderStandard.findMany({ where: { company_id: l.company_id, code: { in: codes } }, select: { code: true, statement: true, status: true } });
    // #87 The learners on the extension, by name (only those still in the class).
    const ids = Array.isArray(l.extension_learners) ? (l.extension_learners as string[]) : [];
    const ext = ids.length ? await prisma.binderClassLearner.findMany({ where: { class_id: cls.id, learner_id: { in: ids } }, select: { learner: { select: { id: true, ...nameSel } } } }) : [];
    return jsonify({ ...l, class_name: cls.name, can_edit: teaches, standard_details: standards, extension_learners: ext.map((m) => ({ learner_id: m.learner.id, name: learnerName(m.learner) })) });
}
/** #87 Which learners get the extension: ids from this class only, each once. */
async function extensionLearners(classId: string, v: unknown) {
    const ids = [...new Set((Array.isArray(v) ? v : []).map(String))].slice(0, 60);
    if (!ids.length) return [];
    const inClass = new Set((await prisma.binderClassLearner.findMany({ where: { class_id: classId, learner_id: { in: ids } }, select: { learner_id: true } })).map((m) => m.learner_id));
    if (ids.some((id) => !inClass.has(id))) throw new Error('Pick extension learners from this class');
    return ids;
}
export async function saveLesson(ctx: Ctx, classId: string, id: string | null | undefined, input: any) {
    const { user, companyId, cls } = await classFor(ctx, classId, true);
    if (id && !(await prisma.binderLesson.findFirst({ where: { id, class_id: cls.id } }))) throw new Error('Lesson not found');
    const codes = [...new Set((Array.isArray(input?.standards) ? input.standards : []).map((c: unknown) => String(c).trim().toUpperCase()).filter(Boolean))].slice(0, 8) as string[];
    const known = new Set((await prisma.binderStandard.findMany({ where: { company_id: companyId, code: { in: codes } }, select: { code: true } })).map((s) => s.code));
    const unknown = codes.filter((c) => !known.has(c));
    if (unknown.length) throw new Error(`Not in the standards list: ${unknown.join(', ')}`);
    const minutes = input?.minutes == null || input.minutes === '' ? null : Number(input.minutes);
    if (minutes != null && (!Number.isInteger(minutes) || minutes < 5 || minutes > 300)) throw new Error('Minutes must be 5 to 300');
    const data = {
        on_date: utcDay(dateStr(input?.on_date, 'Day')), title: text(input?.title, 150, 'Title', true)!, approach: oneOf(input?.approach, APPROACHES, 'Approach'), kind: oneOf(input?.kind, KINDS, 'Kind', 'lesson'), minutes,
        standards: codes, steps: { model: text(input?.steps?.model, 300, 'Model step'), group: text(input?.steps?.group, 300, 'Group step'), alone: text(input?.steps?.alone, 300, 'Alone step') },
        materials: text(input?.materials, 500, 'Materials'), extension: text(input?.extension, 300, 'Extension'), support: text(input?.support, 300, 'Support'),
        extension_learners: await extensionLearners(cls.id, input?.extension_learners),
    };
    const row = id ? await prisma.binderLesson.update({ where: { id }, data }) : await prisma.binderLesson.create({ data: { ...data, company_id: companyId, class_id: cls.id, created_by_id: user.id } });
    return jsonify(row);
}
export async function deleteLesson(ctx: Ctx, id: string) {
    const l = await prisma.binderLesson.findFirst({ where: { id, company_id: companyOf(ctx) } });
    if (!l) throw new Error('Lesson not found');
    await classFor(ctx, l.class_id, true);
    await prisma.binderLesson.delete({ where: { id } });
    return true;
}
