// The Education Binder's Progress loop (docs/binder/README.md): versioned scoring rules, quarters, observation logs
// and the A³ scores (aptitude, attitude, academic) worked out from them. Who sees what, from the binder's role matrix:
//  - a learner's teachers (staff of a class the learner is in, or care-team role "teacher") log observations;
//  - anyone on the learner's care team reads the observations and A³ scores;
//  - managers and administrators get counts per level and band, never a learner's own scores. Rank opens nothing here.
// Nothing in this file assigns a personality or safeguarding profile: scores are evidence for staff, not a verdict.
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { jsonify, requireUser, requireRank, type Ctx } from '@tracker/platform/modules/_shared.js';
import { talkRequestsFor } from './voice.js';
import { planAttention } from './plan.js';
import { safeguardingCounts } from './safeguarding.js';
import { weekOf } from './curriculum.js';
import { companyOf, careRoles, dateStr, text, oneOf, userNames, learnerName, rankOf, activeOn, nameSel, LEVELS } from './service.js';

export const DIMENSIONS = ['aptitude', 'attitude', 'academic'] as const;
export type Dimension = (typeof DIMENSIONS)[number];
const KINDS = ['formative', 'summative'] as const;
const BANDS = ['proficient', 'approaching', 'beginner'] as const;
const PAGE = '/binder/quarters';
/** Casa has its own work-cycle record (casa.ts) and is kept out of grade-band scoring (mockup #29, #103). */
const NOT_CASA = { OR: [{ level_code: null }, { level_code: { not: 'CASA' } }] };
/** The most recent of two dates, either of which may be missing. */
const later = (a?: Date | null, b?: Date | null) => (a && b ? (a > b ? a : b) : a ?? b ?? null);

export type Rules = {
    /** Ratings run from 1 to this */
    scale_max: number;
    bands: { proficient_min_pct: number; approaching_min_pct: number };
    academic_weights: { formative: number; summative: number };
    criteria: Record<Dimension, string[]>;
    /** The observation dropdowns: key → the options to pick from */
    observation_options: Record<string, string[]>;
    /** The same dropdowns in Filipino, option for option (mockup #106): both languages are required */
    observation_options_fil?: Record<string, string[]>;
    /** Per criterion, a short description of each rating level, shown to teachers as a hint (mockup #105) */
    level_hints?: Partial<Record<Dimension, string[][]>>;
};
/** The starting values from the OLPMC drafts, in use (as version 0) until a school publishes its own. */
export const DEFAULT_RULES: Rules = {
    scale_max: 4,
    bands: { proficient_min_pct: 80, approaching_min_pct: 60 },
    academic_weights: { formative: 0.4, summative: 0.6 },
    criteria: {
        aptitude: ['Quick uptake of new ideas', 'Depth of interest', 'Originality', 'Transfer to new tasks'],
        attitude: ['Curiosity', 'Focus and persistence', 'Self-regulation', 'Collaboration'],
        academic: ['Accuracy', 'Reasoning', 'Communication', 'Effort and independence'],
    },
    observation_options: {
        attention: ['Fully focused', 'Mostly focused', 'Sometimes distracted', 'Often distracted'],
        participation: ['Leads', 'Contributes often', 'Contributes when asked', 'Rarely joins in'],
        behavior: ['Self-regulated', 'Needs reminders', 'Needs support to settle'],
        peer_interaction: ['Collaborative', 'Works alongside others', 'Prefers to work alone', 'In conflict'],
        support_needed: ['None', 'Occasional', 'Frequent', 'Constant'],
    },
    observation_options_fil: {
        attention: ['Nakatuon nang buo', 'Halos nakatuon', 'Paminsan-minsang nalilihis', 'Madalas nalilihis'],
        participation: ['Nangunguna', 'Madalas mag-ambag', 'Nag-aambag kapag tinanong', 'Bihirang sumali'],
        behavior: ['Kayang pamahalaan ang sarili', 'Kailangan ng paalala', 'Kailangan ng tulong para kumalma'],
        peer_interaction: ['Nakikipagtulungan', 'Gumagawa kasabay ng iba', 'Mas gustong gumawa nang mag-isa', 'May hidwaan'],
        support_needed: ['Wala', 'Paminsan-minsan', 'Madalas', 'Palagi'],
    },
};
/** Rules saved before translations existed get the starting Filipino words where the English list is unchanged. */
export function withFil(r: Rules): Rules {
    const fil = { ...(r.observation_options_fil ?? {}) };
    for (const [k, v] of Object.entries(r.observation_options)) {
        const d = DEFAULT_RULES.observation_options[k];
        if (!fil[k] && d && d.join('|') === v.join('|')) fil[k] = DEFAULT_RULES.observation_options_fil![k];
    }
    return { ...r, observation_options_fil: fil };
}

// ---- Scoring: pure, so the binder's fixtures run as unit tests (tests/binder.test.ts) ----
const round2 = (n: number) => Math.round(n * 100) / 100;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
/** Ratings as a percent of the most they could add up to: 4, 3, 3, 3 on a 1-4 scale is 13 of 16. */
export const ratingsPct = (ratings: number[], rules: Rules) => round2((ratings.reduce((a, b) => a + b, 0) / (ratings.length * rules.scale_max)) * 100);
export const bandOf = (pct: number, rules: Rules) => (pct >= rules.bands.proficient_min_pct ? 'proficient' : pct >= rules.bands.approaching_min_pct ? 'approaching' : 'beginner');
/** Formative and summative weighted together; with only one kind of entry, that kind is the score. */
export const academicQuarter = (formative: number | null, summative: number | null, w: Rules['academic_weights']) =>
    (formative != null && summative != null ? w.formative * formative + w.summative * summative : formative ?? summative);

export type Entry = { kind: string; ratings?: Partial<Record<Dimension, number[]>> | null; points?: unknown; total?: unknown };
export type Score = { score_pct: number; band: string; entries: number };
/** One entry's percent on a dimension, or null if it didn't touch it. A quiz score counts toward academic only, averaged with the rubric when the entry has both. */
export function entryPct(e: Entry, dim: Dimension, rules: Rules): number | null {
    const r = e.ratings?.[dim];
    const parts: number[] = [];
    if (Array.isArray(r) && r.length) parts.push(ratingsPct(r, rules));
    if (dim === 'academic' && e.points != null && Number(e.total) > 0) parts.push((Number(e.points) / Number(e.total)) * 100);
    return parts.length ? round2(mean(parts)) : null;
}
/** A quarter's score on each dimension: the average of the entries that touched it; academic weighs formative against summative. */
export function quarterScores(entries: Entry[], rules: Rules): Record<Dimension, Score | null> {
    const out = {} as Record<Dimension, Score | null>;
    for (const dim of DIMENSIONS) {
        const scored = entries.map((e) => ({ kind: e.kind, pct: entryPct(e, dim, rules) })).filter((e): e is { kind: string; pct: number } => e.pct != null);
        const avg = (kind?: string) => { const xs = scored.filter((e) => !kind || e.kind === kind).map((e) => e.pct); return xs.length ? mean(xs) : null; };
        const score = dim === 'academic' ? academicQuarter(avg('formative'), avg('summative'), rules.academic_weights) : avg();
        out[dim] = score == null ? null : { score_pct: round2(score), band: bandOf(round2(score), rules), entries: scored.length };
    }
    return out;
}
/** The average rating on each criterion of a dimension, from entries rated on the criteria in use now. */
function criteriaAvg(entries: Entry[], dim: Dimension, rules: Rules) {
    const n = rules.criteria[dim].length;
    const rated = entries.map((e) => e.ratings?.[dim]).filter((r): r is number[] => Array.isArray(r) && r.length === n);
    return rated.length ? rules.criteria[dim].map((_, i) => round2(mean(rated.map((r) => r[i])))) : null;
}

/** Rules from input, checked. Every value a school may change is here; nothing about scoring is fixed in code. */
export function checkRules(input: any): Rules {
    const n = (v: unknown, label: string, min: number, max: number) => {
        const x = Number(v);
        if (v == null || v === '' || !Number.isFinite(x) || x < min || x > max) throw new Error(`${label} must be between ${min} and ${max}`);
        return x;
    };
    const list = (v: unknown, label: string, min: number) => {
        const xs = Array.isArray(v) ? v.map((x) => text(x, 60, label, true)!) : [];
        if (xs.length < min || xs.length > 8 || new Set(xs).size !== xs.length) throw new Error(`${label} needs ${min} to 8 different entries`);
        return xs;
    };
    const scale_max = n(input?.scale_max ?? 4, 'Top rating', 2, 10);
    if (!Number.isInteger(scale_max)) throw new Error('Top rating must be a whole number');
    const proficient_min_pct = n(input?.bands?.proficient_min_pct, 'Proficient cutoff', 1, 100);
    const approaching_min_pct = n(input?.bands?.approaching_min_pct, 'Approaching cutoff', 0, 99);
    if (approaching_min_pct >= proficient_min_pct) throw new Error('The Approaching cutoff must be below the Proficient cutoff');
    const formative = n(input?.academic_weights?.formative, 'Formative weight', 0, 1);
    const options = Object.entries(input?.observation_options && typeof input.observation_options === 'object' ? input.observation_options : {});
    if (!options.length || options.length > 10 || options.some(([k]) => !/^[a-z][a-z_]{0,29}$/.test(k))) throw new Error('Observations need 1 to 10 dropdowns, each with a lowercase key');
    const criteria = Object.fromEntries(DIMENSIONS.map((d) => [d, list(input?.criteria?.[d], `The ${d} criteria`, 1)])) as Rules['criteria'];
    const observation_options = Object.fromEntries(options.map(([k, v]) => [k, list(v, `The ${k.replace(/_/g, ' ')} options`, 2)]));
    // Filipino words for every option, in the same order (mockup #106: both languages are required).
    const observation_options_fil = Object.fromEntries(Object.entries(observation_options).map(([k, en]) => {
        const fil = input?.observation_options_fil?.[k];
        if (!Array.isArray(fil) || fil.length !== en.length || fil.some((x: unknown) => !String(x ?? '').trim())) throw new Error(`Add the Filipino words for every ${k.replace(/_/g, ' ')} option`);
        return [k, fil.map((x: unknown) => text(x, 60, 'Filipino option', true)!)];
    }));
    // Level hints are optional: per criterion, one short line per rating level.
    const level_hints = Object.fromEntries(DIMENSIONS.map((d) => [d, criteria[d].map((_, i) => {
        const h = input?.level_hints?.[d]?.[i];
        return Array.from({ length: scale_max }, (_, l) => text(Array.isArray(h) ? h[l] : null, 200, 'Level hint') ?? '');
    })])) as Rules['level_hints'];
    return { scale_max, bands: { proficient_min_pct, approaching_min_pct }, academic_weights: { formative, summative: round2(1 - formative) }, criteria, observation_options, observation_options_fil, level_hints };
}

// ---- Access ----
/**
 * The learner, for someone who teaches or supports them: an active care-team row, or staff of a class they are in.
 * Writing needs a teacher. Anyone else, an administrator included, fails like a missing learner.
 */
export async function learnerFor(ctx: Ctx, learnerId: string, write = false) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const learner = await prisma.binderLearner.findFirst({ where: { id: learnerId, company_id: companyId, deleted_at: null } });
    const roles = learner ? await careRoles(user.id, learnerId) : [];
    const teaches = learner ? await prisma.binderClassLearner.findFirst({ where: { learner_id: learnerId, class: { staff: { some: { user_id: user.id } } } }, select: { class_id: true } }) : null;
    if (!learner || (!roles.length && !teaches)) throw new Error('Learner not found');
    if (write && !teaches && !roles.includes('teacher')) throw new Error("Only the learner's teachers can log observations");
    return { user, companyId, learner };
}

// ---- Rules ----
export async function rulesOf(companyId: string) {
    const row = await prisma.binderRuleSet.findFirst({ where: { company_id: companyId }, orderBy: { version: 'desc' } });
    return { version: row?.version ?? 0, rules: withFil((row?.rules ?? DEFAULT_RULES) as unknown as Rules), note: row?.note ?? null, published_at: row?.created_at ?? null };
}
/** The rules, and each version with the closed quarters scored by it (mockup #105: "v1 for Q1-Q2"). */
export async function getRules(ctx: Ctx) {
    const companyId = companyOf(ctx);
    const [current, history, closed] = await Promise.all([
        rulesOf(companyId),
        prisma.binderRuleSet.findMany({ where: { company_id: companyId }, orderBy: { version: 'desc' }, take: 20, select: { version: true, note: true, created_by_id: true, created_at: true } }),
        prisma.binderTerm.findMany({ where: { company_id: companyId, locked_at: { not: null } }, orderBy: { starts_on: 'asc' }, select: { school_year: true, quarter: true, rule_set_version: true } }),
    ]);
    const names = await userNames(history.map((h) => h.created_by_id));
    return jsonify({ ...current, levels: LEVELS, history: history.map(({ created_by_id, ...h }) => ({ ...h, by: names.get(created_by_id) ?? 'Unknown user', quarters: closed.filter((t) => t.rule_set_version === h.version).map(termLabel) })) });
}
/** Rank 90. Adds a version; open quarters score with it from now on, closed ones keep the version they closed with. */
export async function publishRules(ctx: Ctx, input: unknown, note?: string | null) {
    const user = requireRank(ctx, 90);
    const companyId = companyOf(ctx);
    const rules = checkRules(input);
    const version = (await rulesOf(companyId)).version + 1;
    await prisma.$transaction(async (tx) => {
        // Two people publishing at once: the unique (company, version) lets one through and fails the other.
        const row = await tx.binderRuleSet.create({ data: { company_id: companyId, version, rules, note: text(note, 500, 'Note'), created_by_id: user.id } });
        await emitAudit({ actor: user, action: 'create', entity: 'BinderRuleSet', entity_id: row.id, target_label: `Scoring rules v${version}`, route_path: PAGE, changes: { after: rules } }, tx);
    });
    return getRules(ctx);
}

// ---- Quarters ----
type Term = { id: string; school_year: string; quarter: number; starts_on: Date; ends_on: Date; locked_at: Date | null; rule_set_version: number | null };
const termLabel = (t: { school_year: string; quarter: number }) => `${t.school_year} Q${t.quarter}`;
const utcDay = (s: string) => new Date(`${s}T00:00:00Z`);
const inTerm = (t: { starts_on: Date; ends_on: Date }) => ({ gte: t.starts_on, lte: t.ends_on });

export async function listTerms(ctx: Ctx) {
    return jsonify(await prisma.binderTerm.findMany({ where: { company_id: companyOf(ctx) }, orderBy: { starts_on: 'desc' } }));
}
/** Rank 90. A closed quarter can't be edited (reopen it first), and quarters can't overlap, so every date has one quarter. */
export async function saveTerm(ctx: Ctx, id: string | null | undefined, input: any) {
    const user = requireRank(ctx, 90);
    const companyId = companyOf(ctx);
    const before = id ? await prisma.binderTerm.findFirst({ where: { id, company_id: companyId } }) : null;
    if (id && !before) throw new Error('Quarter not found');
    if (before?.locked_at) throw new Error('This quarter is closed. Reopen it to change it.');
    const quarter = Number(input?.quarter);
    if (!Number.isInteger(quarter) || quarter < 1 || quarter > 4) throw new Error('Quarter must be 1 to 4');
    const data = {
        school_year: text(input?.school_year, 20, 'School year', true)!, quarter, theme: text(input?.theme, 100, 'Theme'),
        starts_on: utcDay(dateStr(input?.starts_on, 'Start date')), ends_on: utcDay(dateStr(input?.ends_on, 'End date')),
    };
    if (data.ends_on < data.starts_on) throw new Error('The end date is before the start date');
    const others = { company_id: companyId, ...(id ? { id: { not: id } } : {}) };
    if (await prisma.binderTerm.findFirst({ where: { ...others, school_year: data.school_year, quarter } })) throw new Error(`${termLabel(data)} already exists`);
    const clash = await prisma.binderTerm.findFirst({ where: { ...others, starts_on: { lte: data.ends_on }, ends_on: { gte: data.starts_on } } });
    if (clash) throw new Error(`These dates overlap ${termLabel(clash)}`);
    const row = await prisma.$transaction(async (tx) => {
        const t = id ? await tx.binderTerm.update({ where: { id }, data }) : await tx.binderTerm.create({ data: { ...data, company_id: companyId, created_by_id: user.id } });
        await emitAudit({ actor: user, action: id ? 'update' : 'create', entity: 'BinderTerm', entity_id: t.id, target_label: termLabel(t), route_path: PAGE, changes: id ? { before, after: data } : undefined }, tx);
        return t;
    });
    return jsonify(row);
}

// ---- Observation log ----
const asEntry = (o: { kind: string; ratings: unknown; points: unknown; total: unknown }): Entry => ({ kind: o.kind, ratings: o.ratings as Entry['ratings'], points: o.points, total: o.total });

export async function logObservation(ctx: Ctx, input: any) {
    const { user, companyId, learner } = await learnerFor(ctx, String(input?.learner_id ?? ''), true);
    // The mobile app's offline queue resends an entry whose reply was lost: hand back the first one, never a second.
    const client_id = input.client_id == null ? null : text(input.client_id, 64, 'Client id');
    if (client_id) {
        const seen = await prisma.binderObservation.findUnique({ where: { company_id_client_id: { company_id: companyId, client_id } } });
        if (seen) {
            if (seen.created_by_id !== user.id || seen.learner_id !== learner.id) throw new Error('This entry id is already taken');
            return { id: seen.id, term: null, repeat: true };
        }
    }
    if (learner.level_code === 'CASA') throw new Error('Casa learners have their own work-cycle record, with no rubric or band. Pick their Casa class to log it.');
    const { rules } = await rulesOf(companyId);
    const on = dateStr(input.observed_on, 'Date');
    // A day of slack: the server's date is UTC, and a school east of it is already on tomorrow in the morning.
    if (on > new Date(Date.now() + 864e5).toISOString().slice(0, 10)) throw new Error("The date can't be in the future");
    const observed_on = utcDay(on);
    const term = await prisma.binderTerm.findFirst({ where: { company_id: companyId, starts_on: { lte: observed_on }, ends_on: { gte: observed_on } } });
    if (term?.locked_at) throw new Error(`${termLabel(term)} is closed, so nothing can be added to it`);

    const observations: Record<string, string> = {};
    for (const [k, v] of Object.entries(input.observations ?? {})) {
        if (v == null || v === '') continue;
        if (!rules.observation_options[k]?.includes(String(v))) throw new Error(`"${v}" isn't one of the ${k.replace(/_/g, ' ')} options`);
        observations[k] = String(v);
    }
    const ratings: Partial<Record<Dimension, number[]>> = {};
    for (const d of DIMENSIONS) {
        const r = input.ratings?.[d];
        if (r == null) continue;
        if (!Array.isArray(r) || r.length !== rules.criteria[d].length || r.some((x) => !Number.isInteger(x) || x < 1 || x > rules.scale_max)) {
            throw new Error(`Rate every ${d} criterion from 1 to ${rules.scale_max}`);
        }
        ratings[d] = r;
    }
    const hasScore = input.points != null && input.points !== '' || input.total != null && input.total !== '';
    const points = hasScore ? Number(input.points) : null, total = hasScore ? Number(input.total) : null;
    if (hasScore && !(Number.isFinite(points) && Number.isFinite(total) && total! > 0 && points! >= 0 && points! <= total!)) throw new Error('The score needs points from 0 up to a total above 0');
    const note = text(input.note, 1000, 'Note');
    if (!Object.keys(observations).length && !Object.keys(ratings).length && !hasScore && !note) throw new Error('Pick at least one observation, rating or score');
    const class_id = input.class_id ? String(input.class_id) : null;
    if (class_id && !(await prisma.binderClassLearner.findFirst({ where: { class_id, learner_id: learner.id, company_id: companyId } }))) throw new Error('Class not found');

    const row = await prisma.$transaction(async (tx) => {
        const r = await tx.binderObservation.create({ data: {
            company_id: companyId, learner_id: learner.id, class_id, observed_on, subject: text(input.subject, 100, 'Subject'), kind: oneOf(input.kind, KINDS, 'Type', 'formative'),
            observations, ratings, points, total, note, created_by_id: user.id, client_id,
        } });
        await emitAudit({ actor: user, action: 'create', entity: 'BinderObservation', entity_id: r.id, target_label: `Observation (${learnerName(learner)})`, route_path: '/binder/observations' }, tx);
        return r;
    });
    return { id: row.id, term: term ? termLabel(term) : null };
}

/** The author removes their own entry, while its quarter is open. Someone else's fails like a missing one. */
export async function deleteObservation(ctx: Ctx, id: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const row = await prisma.binderObservation.findFirst({ where: { id, company_id: companyId, created_by_id: user.id }, include: { learner: true } });
    if (!row) throw new Error('Observation not found');
    const term = await prisma.binderTerm.findFirst({ where: { company_id: companyId, starts_on: { lte: row.observed_on }, ends_on: { gte: row.observed_on } } });
    if (term?.locked_at) throw new Error(`${termLabel(term)} is closed, so its entries can't be removed`);
    await prisma.$transaction(async (tx) => {
        await tx.binderObservation.delete({ where: { id } });
        await emitAudit({ actor: user, action: 'delete', entity: 'BinderObservation', entity_id: id, target_label: `Observation (${learnerName(row.learner)})`, route_path: '/binder/observations' }, tx);
    });
    return true;
}

export async function listObservations(ctx: Ctx, learnerId: string) {
    const { user } = await learnerFor(ctx, learnerId);
    const rows = await prisma.binderObservation.findMany({ where: { learner_id: learnerId }, orderBy: [{ observed_on: 'desc' }, { created_at: 'desc' }], take: 100 });
    const names = await userNames(rows.map((r) => r.created_by_id));
    return jsonify(rows.map(({ created_by_id, company_id, ...r }) => ({ ...r, points: r.points == null ? null : Number(r.points), total: r.total == null ? null : Number(r.total), by: names.get(created_by_id) ?? 'Unknown user', mine: created_by_id === user.id })));
}

/** A learner's three scores for every quarter, oldest first: stored ones for closed quarters, worked out now for open ones. */
export async function a3(ctx: Ctx, learnerId: string) {
    const { companyId } = await learnerFor(ctx, learnerId);
    const [{ rules, version }, terms, obs, stored] = await Promise.all([
        rulesOf(companyId),
        prisma.binderTerm.findMany({ where: { company_id: companyId }, orderBy: { starts_on: 'asc' } }),
        prisma.binderObservation.findMany({ where: { learner_id: learnerId }, select: { kind: true, ratings: true, points: true, total: true, observed_on: true, subject: true } }),
        prisma.binderDimensionScore.findMany({ where: { learner_id: learnerId } }),
    ]);
    // Mastery (#79): academic for formative and summative entries apart, then per subject.
    const academicOf = (rows: typeof obs) => rows.map((o) => entryPct(asEntry(o), 'academic', rules)).filter((x): x is number => x != null);
    const avgOf = (xs: number[]) => (xs.length ? round2(mean(xs)) : null);
    return jsonify({
        rules: { criteria: rules.criteria, bands: rules.bands, scale_max: rules.scale_max, academic_weights: rules.academic_weights }, version,
        terms: terms.map((t) => {
            const raw = obs.filter((o) => o.observed_on >= t.starts_on && o.observed_on <= t.ends_on);
            const mine = raw.map(asEntry);
            const live = quarterScores(mine, rules);
            const subjects = [...new Set(raw.map((o) => o.subject ?? 'Other'))].sort();
            return {
                id: t.id, label: termLabel(t), theme: t.theme, locked: !!t.locked_at, entries: mine.length, starts_on: t.starts_on, ends_on: t.ends_on,
                academic: {
                    formative: avgOf(academicOf(raw.filter((o) => o.kind === 'formative'))),
                    summative: avgOf(academicOf(raw.filter((o) => o.kind === 'summative'))),
                    by_subject: subjects.map((subject) => { const xs = academicOf(raw.filter((o) => (o.subject ?? 'Other') === subject)); return { subject, pct: avgOf(xs), entries: xs.length }; }).filter((x) => x.entries > 0),
                },
                scores: Object.fromEntries(DIMENSIONS.map((d) => {
                    const s = stored.find((x) => x.term_id === t.id && x.dimension === d);
                    const score = t.locked_at ? (s ? { score_pct: Number(s.score_pct), band: s.band, entries: s.entries } : null) : live[d];
                    return [d, score && { ...score, criteria_avg: criteriaAvg(mine, d, rules) }];
                })),
            };
        }),
    });
}

/**
 * The class list's extras (#44): when each learner was last observed, and the current quarter's band on each dimension
 * as chips, only for learners this user teaches or supports (rank opens no learner's scores; others get no bands).
 */
export async function withBands<T extends { id: string }>(ctx: Ctx, rows: T[]) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const ids = rows.map((r) => r.id);
    if (!ids.length) return rows;
    const readable = new Set(rankOf(user) < 80 ? ids : [
        ...(await prisma.binderClassLearner.findMany({ where: { learner_id: { in: ids }, class: { staff: { some: { user_id: user.id } } } }, select: { learner_id: true } })).map((m) => m.learner_id),
        ...(await prisma.binderCareTeamMember.findMany({ where: { learner_id: { in: ids }, user_id: user.id, ...activeOn() }, select: { learner_id: true } })).map((m) => m.learner_id),
    ]);
    const today = utcDay(new Date().toISOString().slice(0, 10));
    const [{ rules }, term, last] = await Promise.all([
        rulesOf(companyId),
        prisma.binderTerm.findFirst({ where: { company_id: companyId, starts_on: { lte: today }, ends_on: { gte: today } } }),
        prisma.binderObservation.groupBy({ by: ['learner_id'], where: { learner_id: { in: ids } }, _max: { observed_on: true } }),
    ]);
    const mine = [...readable];
    const bands = new Map<string, Record<Dimension, string | null>>();
    if (term && mine.length) {
        if (term.locked_at) {
            for (const s of await prisma.binderDimensionScore.findMany({ where: { term_id: term.id, learner_id: { in: mine } } })) {
                bands.set(s.learner_id, { ...(bands.get(s.learner_id) ?? { aptitude: null, attitude: null, academic: null }), [s.dimension]: s.band });
            }
        } else {
            const obs = await prisma.binderObservation.findMany({ where: { learner_id: { in: mine }, observed_on: inTerm(term) }, select: { learner_id: true, kind: true, ratings: true, points: true, total: true } });
            for (const id of mine) {
                const entries = obs.filter((o) => o.learner_id === id).map(asEntry);
                if (!entries.length) continue;
                const q = quarterScores(entries, rules);
                bands.set(id, Object.fromEntries(DIMENSIONS.map((d) => [d, q[d]?.band ?? null])) as Record<Dimension, string | null>);
            }
        }
    }
    const lastOf = new Map(last.map((l) => [l.learner_id, l._max.observed_on]));
    for (const c of await prisma.binderWorkCycle.groupBy({ by: ['learner_id'], where: { learner_id: { in: ids } }, _max: { observed_on: true } })) lastOf.set(c.learner_id, later(lastOf.get(c.learner_id), c._max.observed_on));
    return jsonify(rows.map((r) => ({ ...r, last_observed: lastOf.get(r.id) ?? null, bands: readable.has(r.id) ? bands.get(r.id) ?? null : undefined })));
}

// ---- Quarter close and counts ----
/** Every active learner's scores for a quarter: stored if it is closed, else worked out from its entries with the rules in use. */
export async function termScores(companyId: string, term: Term) {
    const learners = await prisma.binderLearner.findMany({ where: { company_id: companyId, deleted_at: null, status: 'active', ...NOT_CASA }, select: { id: true, level_code: true } });
    const { rules, version } = await rulesOf(companyId);
    const by = new Map<string, Record<Dimension, Score | null>>();
    if (term.locked_at) {
        const rows = await prisma.binderDimensionScore.findMany({ where: { company_id: companyId, term_id: term.id } });
        for (const r of rows) by.set(r.learner_id, { ...(by.get(r.learner_id) ?? { aptitude: null, attitude: null, academic: null }), [r.dimension]: { score_pct: Number(r.score_pct), band: r.band, entries: r.entries } });
    } else {
        const obs = await prisma.binderObservation.findMany({ where: { company_id: companyId, observed_on: inTerm(term) }, select: { learner_id: true, kind: true, ratings: true, points: true, total: true } });
        const grouped = new Map<string, Entry[]>();
        for (const o of obs) grouped.set(o.learner_id, [...(grouped.get(o.learner_id) ?? []), asEntry(o)]);
        for (const [id, entries] of grouped) by.set(id, quarterScores(entries, rules));
    }
    return { learners, by, version: term.locked_at ? term.rule_set_version ?? 0 : version };
}

/**
 * Rank 80. The counts an administrator may see, per level: learners, how many have a score, and how many sit in each
 * band of each dimension. Levels are never added together (ILC isn't compared with General Education).
 */
export async function termSummary(ctx: Ctx, id: string) {
    requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    const term = await prisma.binderTerm.findFirst({ where: { id, company_id: companyId } });
    if (!term) throw new Error('Quarter not found');
    const { learners, by, version } = await termScores(companyId, term);
    const levels = [...LEVELS.filter((l) => l !== 'CASA'), null].map((level) => {
        const mine = learners.filter((s) => (s.level_code ?? null) === level);
        const scored = mine.map((s) => by.get(s.id)).filter((s): s is Record<Dimension, Score | null> => !!s && DIMENSIONS.some((d) => s[d]));
        return {
            level, learners: mine.length, with_scores: scored.length,
            bands: Object.fromEntries(DIMENSIONS.map((d) => [d, Object.fromEntries(BANDS.map((b) => [b, scored.filter((s) => s[d]?.band === b).length]))])),
        };
    }).filter((l) => l.learners > 0);
    // Which classes still have learners with nothing logged, so their teachers can be reminded before the quarter closes.
    const members = term.locked_at ? [] : await prisma.binderClassLearner.findMany({ where: { company_id: companyId, class: { is_active: true }, learner: { deleted_at: null, status: 'active', ...NOT_CASA } }, select: { learner_id: true, class: { select: { id: true, name: true } } } });
    const missing = new Map<string, { class_id: string; name: string; missing: number }>();
    for (const m of members) if (!by.has(m.learner_id)) missing.set(m.class.id, { class_id: m.class.id, name: m.class.name, missing: (missing.get(m.class.id)?.missing ?? 0) + 1 });
    // Casa is counted apart: how many learners and work cycles, never a band.
    const [casaLearners, casaCycles] = await Promise.all([
        prisma.binderLearner.count({ where: { company_id: companyId, deleted_at: null, status: 'active', level_code: 'CASA' } }),
        prisma.binderWorkCycle.count({ where: { company_id: companyId, observed_on: inTerm(term) } }),
    ]);
    // Worth a look before locking (#104): learners falling BIG_DROP points or more on a dimension since the last closed quarter.
    const prevTerm = await prisma.binderTerm.findFirst({ where: { company_id: companyId, locked_at: { not: null }, ends_on: { lt: term.starts_on } }, orderBy: { ends_on: 'desc' } });
    const prev = prevTerm ? await prisma.binderDimensionScore.findMany({ where: { term_id: prevTerm.id }, select: { learner_id: true, dimension: true, score_pct: true } }) : [];
    const bigDrops = new Set(prev.filter((p) => { const now = by.get(p.learner_id)?.[p.dimension as Dimension]; return now && Number(p.score_pct) - now.score_pct >= BIG_DROP; }).map((p) => p.learner_id)).size;
    const total = levels.reduce((n, l) => n + l.learners, 0), ready = levels.reduce((n, l) => n + l.with_scores, 0);
    const requester = term.lock_requested_by_id ? (await userNames([term.lock_requested_by_id])).get(term.lock_requested_by_id) ?? 'Someone' : null;
    return jsonify({
        id: term.id, label: termLabel(term), locked: !!term.locked_at, rule_set_version: version, levels, casa: { learners: casaLearners, work_cycles: casaCycles },
        classes_missing: [...missing.values()].sort((a, b) => b.missing - a.missing),
        ready, total, ready_pct: total ? Math.round((ready / total) * 100) : 0, big_drops: bigDrops, compared_with: prevTerm ? termLabel(prevTerm) : null,
        lock_requested: term.lock_requested_at ? { by: requester, at: term.lock_requested_at, mine: term.lock_requested_by_id === (ctx as any).user?.id } : null,
    });
}
const BIG_DROP = 20;

/** Rank 80. Reminds the teachers of classes with learners who have nothing logged this quarter (#103). */
export async function remindTermTeachers(ctx: Ctx, id: string) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    const term = await prisma.binderTerm.findFirst({ where: { id, company_id: companyId, locked_at: null } });
    if (!term) throw new Error('Quarter not found, or already closed');
    const summary: any = await termSummary(ctx, id);
    const classIds = summary.classes_missing.map((c: any) => c.class_id);
    const staff = [...new Set((await prisma.binderClassStaff.findMany({ where: { class_id: { in: classIds } }, select: { user_id: true } })).map((s) => s.user_id))];
    const { sendNotification } = await import('@tracker/platform/lib/notification.js');
    for (const t of staff) await sendNotification({ scope: 'self', target_user_id: t, type: 'warning', title: `${termLabel(term)} closes soon`, message: 'Some of your learners have nothing logged yet this quarter. Open the observation log.', url: '/binder/observations', created_by: user.id }).catch(() => {});
    return staff.length;
}

/** Rank 80. The first of two people asks to close the quarter after looking at the preview (#104). */
export async function requestLock(ctx: Ctx, id: string, cancel = false) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    const term = await prisma.binderTerm.findFirst({ where: { id, company_id: companyId, locked_at: null } });
    if (!term) throw new Error('Quarter not found, or already closed');
    if (cancel) {
        if (term.lock_requested_by_id !== user.id && rankOf(user) < 90) throw new Error('Only the person who asked, or an administrator, can withdraw the request');
        await prisma.binderTerm.update({ where: { id }, data: { lock_requested_by_id: null, lock_requested_at: null } });
    } else {
        const { count } = await prisma.binderTerm.updateMany({ where: { id, lock_requested_at: null }, data: { lock_requested_by_id: user.id, lock_requested_at: new Date() } });
        if (!count) throw new Error('Someone already asked to close this quarter');
    }
    await emitAudit({ actor: user, action: 'update', entity: 'BinderTerm', entity_id: id, target_label: `${cancel ? 'Withdrew the request to close' : 'Asked to close'} ${termLabel(term)}`, route_path: PAGE });
    return termSummary(ctx, id);
}

/** Rank 80, and not the person who asked: stores every learner's scores with the rules version in use, and closes the quarter. */
export async function lockTerm(ctx: Ctx, id: string) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    const term = await prisma.binderTerm.findFirst({ where: { id, company_id: companyId } });
    if (!term) throw new Error('Quarter not found');
    if (term.locked_at) throw new Error('This quarter is already closed');
    if (!term.lock_requested_by_id) throw new Error('Closing needs two people: ask first, then a second person locks it');
    if (term.lock_requested_by_id === user.id) throw new Error('A second person must lock it: you asked to close this quarter');
    const { by, version } = await termScores(companyId, term);
    const rows = [...by].flatMap(([learner_id, scores]) => DIMENSIONS.flatMap((dimension) => {
        const s = scores[dimension];
        return s ? [{ company_id: companyId, learner_id, term_id: id, dimension, score_pct: s.score_pct, band: s.band, entries: s.entries, rule_set_version: version }] : [];
    }));
    await prisma.$transaction(async (tx) => {
        // Compare-and-set: two people closing at once store the scores once.
        const { count } = await tx.binderTerm.updateMany({ where: { id, locked_at: null, lock_requested_by_id: term.lock_requested_by_id }, data: { locked_at: new Date(), locked_by_id: user.id, rule_set_version: version } });
        if (!count) throw new Error('This quarter is already closed');
        await tx.binderDimensionScore.deleteMany({ where: { term_id: id } });
        if (rows.length) await tx.binderDimensionScore.createMany({ data: rows });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderTerm', entity_id: id, target_label: `Closed ${termLabel(term)}`, route_path: PAGE, changes: { after: { scores: rows.length, rule_set_version: version, asked_by: term.lock_requested_by_id } } }, tx);
    });
    return termSummary(ctx, id);
}

/** Rank 90, with a reason. Opens a closed quarter again and drops its stored scores; they are worked out again when it is next closed. */
export async function reopenTerm(ctx: Ctx, id: string, reason?: string | null) {
    const user = requireRank(ctx, 90);
    const why = text(reason, 500, 'Reason', true)!;
    const companyId = companyOf(ctx);
    const term = await prisma.binderTerm.findFirst({ where: { id, company_id: companyId } });
    if (!term?.locked_at) throw new Error('Quarter not found, or not closed');
    await prisma.$transaction(async (tx) => {
        await tx.binderTerm.update({ where: { id }, data: { locked_at: null, locked_by_id: null, rule_set_version: null, lock_requested_by_id: null, lock_requested_at: null } });
        await tx.binderDimensionScore.deleteMany({ where: { term_id: id } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderTerm', entity_id: id, target_label: `Reopened ${termLabel(term)}: ${why}`, route_path: PAGE, changes: { after: { reason: why } } }, tx);
    });
    return true;
}

// ---- Home (mockup #1 teacher home, #24 needs attention, #5 administrator overview) ----
const DAY = 864e5;
/** Learners not observed for this many days come up under Needs attention. */
export const GAP_DAYS = 14;
/** A dimension falling at least this many points from last quarter comes up too. */
export const DROP_POINTS = 10;
/** And a learner who checked in worried, sad or angry this many times in the last 7 days. */
export const HARD_FEELINGS = 3;
export const HARD_MOODS = ['worried', 'sad', 'angry'];
export type Attention = { kind: 'gap'; days: number | null } | { kind: 'drop'; dimension: Dimension; from: number; to: number } | { kind: 'feelings'; count: number } | { kind: 'plan'; goals: string[] };
/** Why a learner needs a closer look: a long gap since the last entry, or a fall on a dimension since last quarter. Not a label. */
export function attentionFor(lastObserved: Date | null, today: Date, prev: Record<Dimension, Score | null> | null, cur: Record<Dimension, Score | null> | null, hardFeelings = 0): Attention[] {
    const out: Attention[] = [];
    const days = lastObserved ? Math.floor((+today - +lastObserved) / DAY) : null;
    if (days == null || days >= GAP_DAYS) out.push({ kind: 'gap', days });
    for (const dimension of DIMENSIONS) {
        const from = prev?.[dimension]?.score_pct, to = cur?.[dimension]?.score_pct;
        if (from != null && to != null && from - to >= DROP_POINTS) out.push({ kind: 'drop', dimension, from: Math.round(from), to: Math.round(to) });
    }
    if (hardFeelings >= HARD_FEELINGS) out.push({ kind: 'feelings', count: hardFeelings });
    return out;
}

/** Consents a family withdrew since a date and hasn't signed again: the latest of each learner's type, if withdrawn. */
export function recentlyWithdrawn<T extends { learner_id: string; type: string; status: string; withdrawn_at: Date | null; created_at: Date }>(rows: readonly T[], since: Date): T[] {
    const latest = new Map<string, T>();
    for (const c of [...rows].sort((a, b) => +a.created_at - +b.created_at)) latest.set(`${c.learner_id}|${c.type}`, c);
    return [...latest.values()].filter((c) => c.status === 'withdrawn' && c.withdrawn_at && c.withdrawn_at >= since);
}

/**
 * A teacher's day: the current quarter, each class they teach with who is logged today, and their learners who need a
 * closer look. Managers (rank 80+) also get the school's counts for the quarter. Only learners this user teaches or
 * supports are listed, so rank opens no learner here either.
 */
export async function home(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const today = utcDay(new Date().toISOString().slice(0, 10));
    const [{ rules }, terms] = await Promise.all([rulesOf(companyId), prisma.binderTerm.findMany({ where: { company_id: companyId }, orderBy: { starts_on: 'asc' } })]);
    const current = terms.find((t) => t.starts_on <= today && t.ends_on >= today) ?? null;
    const prev = current ? terms.filter((t) => t.ends_on < current.starts_on).at(-1) ?? null : null;

    const live = { deleted_at: null, status: 'active' };
    const [classes, team] = await Promise.all([
        prisma.binderClass.findMany({
            where: { company_id: companyId, is_active: true, staff: { some: { user_id: user.id } } },
            select: { id: true, name: true, learners: { where: { learner: live }, select: { learner: { select: { id: true, ...nameSel } } }, orderBy: { created_at: 'asc' } } },
            orderBy: { name: 'asc' },
        }),
        prisma.binderCareTeamMember.findMany({ where: { company_id: companyId, user_id: user.id, ...activeOn(), learner: live }, select: { learner: { select: { id: true, ...nameSel } } } }),
    ]);
    const names = new Map<string, string>();
    for (const c of classes) for (const m of c.learners) names.set(m.learner.id, learnerName(m.learner));
    for (const m of team) names.set(m.learner.id, learnerName(m.learner));
    const ids = [...names.keys()];
    const span = prev ?? current;

    const [todays, last, recent, stored] = ids.length ? await Promise.all([
        prisma.binderObservation.findMany({ where: { learner_id: { in: ids }, observed_on: today }, select: { learner_id: true, subject: true, created_at: true }, orderBy: { created_at: 'desc' } }),
        prisma.binderObservation.groupBy({ by: ['learner_id'], where: { learner_id: { in: ids } }, _max: { observed_on: true } }),
        span ? prisma.binderObservation.findMany({ where: { learner_id: { in: ids }, observed_on: { gte: span.starts_on, lte: (current ?? span).ends_on } }, select: { learner_id: true, observed_on: true, kind: true, ratings: true, points: true, total: true } }) : Promise.resolve([]),
        prisma.binderDimensionScore.findMany({ where: { learner_id: { in: ids }, term_id: { in: [prev?.id, current?.id].filter((x): x is string => !!x) } } }),
    ]) : [[], [], [], []] as const;

    // A closed quarter's stored scores, else worked out from its entries now.
    const scoresIn = (term: Term | null, id: string): Record<Dimension, Score | null> | null => {
        if (!term) return null;
        if (term.locked_at) {
            const rows = stored.filter((s) => s.term_id === term.id && s.learner_id === id);
            if (!rows.length) return null;
            return Object.fromEntries(DIMENSIONS.map((d) => { const s = rows.find((r) => r.dimension === d); return [d, s ? { score_pct: Number(s.score_pct), band: s.band, entries: s.entries } : null]; })) as Record<Dimension, Score | null>;
        }
        const mine = recent.filter((o) => o.learner_id === id && o.observed_on >= term.starts_on && o.observed_on <= term.ends_on).map(asEntry);
        return mine.length ? quarterScores(mine, rules) : null;
    };
    const [cyclesToday, cyclesLast] = ids.length ? await Promise.all([
        prisma.binderWorkCycle.findMany({ where: { learner_id: { in: ids }, observed_on: today }, select: { learner_id: true, work: true, created_at: true }, orderBy: { created_at: 'desc' } }),
        prisma.binderWorkCycle.groupBy({ by: ['learner_id'], where: { learner_id: { in: ids } }, _max: { observed_on: true } }),
    ]) : [[], []];
    const loggedToday = [...todays, ...cyclesToday.map((c) => ({ learner_id: c.learner_id, subject: c.work, created_at: c.created_at }))];
    const lastOf = new Map(last.map((l) => [l.learner_id, l._max.observed_on]));
    for (const c of cyclesLast) lastOf.set(c.learner_id, later(lastOf.get(c.learner_id), c._max.observed_on));
    const hard = ids.length ? await prisma.binderCheckin.groupBy({ by: ['learner_id'], where: { learner_id: { in: ids }, mood: { in: HARD_MOODS }, created_at: { gte: new Date(+today - 6 * DAY) } }, _count: { _all: true } }) : [];
    const hardOf = new Map(hard.map((h) => [h.learner_id, h._count._all]));
    const planOf = await planAttention(ids);
    const attention = ids
        .map((id) => ({ learner_id: id, name: names.get(id)!, reasons: [...attentionFor(lastOf.get(id) ?? null, today, scoresIn(prev, id), scoresIn(current, id), hardOf.get(id) ?? 0), ...(planOf.has(id) ? [{ kind: 'plan' as const, goals: planOf.get(id)! }] : [])] }))
        .filter((a) => a.reasons.length)
        .sort((a, b) => b.reasons.length - a.reasons.length || a.name.localeCompare(b.name));

    // #24 Needs attention beyond single learners, for the learners in this teacher's classes: consent a family withdrew
    // in the last 30 days, summatives planned this week (with how many learners have a summative entry since Monday),
    // and this week's coverage (an observation or a work cycle in the last 7 days).
    const inClasses = [...new Set(classes.flatMap((c) => c.learners.map((m) => m.learner.id)))];
    const monday = new Date(+today - ((today.getUTCDay() + 6) % 7) * DAY), friday = new Date(+monday + 4 * DAY);
    const [consents, summativeLessons, summativeSeen, seenObs, seenCycles] = inClasses.length ? await Promise.all([
        prisma.binderConsent.findMany({ where: { learner_id: { in: inClasses }, type: { in: ['mlcat', 'photos'] } }, select: { learner_id: true, type: true, status: true, withdrawn_at: true, created_at: true } }),
        prisma.binderLesson.findMany({ where: { class_id: { in: classes.map((c) => c.id) }, kind: 'summative', on_date: { gte: monday, lte: friday } }, select: { id: true, class_id: true, title: true, on_date: true }, orderBy: { on_date: 'asc' } }),
        prisma.binderObservation.findMany({ where: { learner_id: { in: inClasses }, kind: 'summative', observed_on: { gte: monday } }, select: { learner_id: true }, distinct: ['learner_id'] }),
        prisma.binderObservation.findMany({ where: { learner_id: { in: inClasses }, observed_on: { gte: new Date(+today - 6 * DAY) } }, select: { learner_id: true }, distinct: ['learner_id'] }),
        prisma.binderWorkCycle.findMany({ where: { learner_id: { in: inClasses }, observed_on: { gte: new Date(+today - 6 * DAY) } }, select: { learner_id: true }, distinct: ['learner_id'] }),
    ]) : [[], [], [], [], []] as const;
    const summed = new Set(summativeSeen.map((o) => o.learner_id));
    const tasks = {
        withdrawn: recentlyWithdrawn(consents, new Date(+today - 30 * DAY)).map((c) => ({ learner_id: c.learner_id, name: names.get(c.learner_id) ?? '', type: c.type, at: c.withdrawn_at })),
        summatives: summativeLessons.map((l) => {
            const members = classes.find((c) => c.id === l.class_id)?.learners.map((m) => m.learner.id) ?? [];
            return { id: l.id, title: l.title, class_name: classes.find((c) => c.id === l.class_id)?.name ?? '', on_date: l.on_date, entered: members.filter((id) => summed.has(id)).length, total: members.length };
        }),
        coverage: { seen: new Set([...seenObs, ...seenCycles].map((o) => o.learner_id)).size, total: inClasses.length },
    };

    // Calendar weeks from the quarter's first Monday: the same numbers as the pacing planner (curriculum.ts).
    const weeks = current ? weekOf(current.starts_on, current.ends_on) : 0;
    let overview = null;
    if (rankOf(user) >= 80 && current) {
        // Observation coverage: active class learners with an entry in the last 7 days.
        const members = await prisma.binderClassLearner.findMany({ where: { company_id: companyId, class: { is_active: true }, learner: live }, select: { learner_id: true }, distinct: ['learner_id'] });
        const seen = members.length ? await prisma.binderObservation.findMany({ where: { learner_id: { in: members.map((m) => m.learner_id) }, observed_on: { gte: new Date(+today - 6 * DAY) } }, select: { learner_id: true }, distinct: ['learner_id'] }) : [];
        // Safeguarding for administrators: counts only, never names (mockup #5).
        overview = { summary: await termSummary(ctx, current.id), coverage: { logged: seen.length, total: members.length }, safeguarding: await safeguardingCounts(companyId) };
    }
    return jsonify({
        first_name: user.first_name ?? null, last_name: user.last_name ?? null,
        term: current && {
            id: current.id, label: termLabel(current), theme: current.theme, locked: !!current.locked_at, weeks,
            week: Math.min(weeks, Math.max(1, weekOf(current.starts_on, today))), prev_label: prev ? `Q${prev.quarter}` : null,
        },
        classes: classes.map((c) => ({
            id: c.id, name: c.name,
            learners: c.learners.map(({ learner: l }) => {
                const t = loggedToday.find((o) => o.learner_id === l.id);
                // #1 A summative planned for this class this week that the learner has no summative entry for yet.
                const due = summed.has(l.id) ? null : summativeLessons.find((x) => x.class_id === c.id && x.on_date >= today) ?? null;
                return { learner_id: l.id, name: learnerName(l), logged: t ? { subject: t.subject, at: t.created_at } : null, summative_due: due && { title: due.title, on: due.on_date } };
            }),
        })),
        attention, overview, tasks,
        talk: await talkRequestsFor(user.id, companyId),
    });
}
