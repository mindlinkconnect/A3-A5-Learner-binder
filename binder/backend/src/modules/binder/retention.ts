// Retention (SECURITY-PHASES S5.3; the OLPMC flow's yearly "Archive Portfolio Data"). The data protection officer sets
// how many years each kind of record is kept after a learner leaves the school (or their record is archived). Nothing
// is removed until a period is set, and the DPO sees what a change removes before saving it. Every few hours the job
// removes what is past its period, stored files included, and writes one audit row per learner and kind, without the
// child's name. Once every kind is past, the learner's record itself goes too. The audit log is kept (append-only).
import { onlyOne } from '@tracker/platform/lib/jobLock.js';
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { setSchoolSettings } from './school.js';
import { runWithOrgContext } from '@tracker/platform/core/org/context.js';
import { requireStepUp } from '@tracker/platform/core/auth/security.js';
import { removeStoredFile } from '@tracker/platform/lib/private-files.js';
import { jsonify, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf } from './service.js';
import { rolesOf } from './safeguarding.js';

const T = (model: string, field = 'learner_id') => ({ model, field });
/** What each kind holds. Child rows (story replies, plan goals, record shares, concern receipts …) go with their parent. */
export const KINDS = {
    portfolio: { label: 'Portfolio: photos, voice notes, moments from home, showcase picks', tables: [T('binderEvidence'), T('binderShowcasePick')] },
    learning: { label: 'Learning: observations, A³ scores, reports, plans, Casa work cycles, Kid mode, class moves', tables: [T('binderObservation'), T('binderDimensionScore'), T('binderReport'), T('binderWorkCycle'), T('binderPlan'), T('binderCheckin'), T('binderGoal'), T('binderPeerFeedback', 'from_learner_id'), T('binderClassMove')] },
    wellbeing: { label: 'Wellbeing: MLCAT results and referrals, strategies, check-ins, guidance, home context, profiles', tables: [T('binderMlcatResult'), T('binderReferral'), T('binderScreeningMember'), T('binderStrategy'), T('binderCheckinPlan'), T('binderGuidanceMessage'), T('binderHomeContext'), T('binderProfile'), T('binderReviewMeeting')] },
    safeguarding: { label: 'Safeguarding: concerns, records, flags, emergency access', tables: [T('binderRecord'), T('binderFlag'), T('binderConcern'), T('binderBreakGlass')] },
    family: { label: 'Family: guardians, consents and signed forms, data requests, conference bookings', tables: [T('binderGuardian'), T('binderConsent'), T('binderDataRequest'), T('binderConferenceSlot')] },
} as const;
export type Kind = keyof typeof KINDS;
export const KIND_NAMES = Object.keys(KINDS) as Kind[];
export type Periods = Record<Kind, number | null>;
const SETTING = 'binder_retention';
const ROUTE = '/binder/privacy';

/** Whole years, 1 to 50, per kind; empty keeps that kind until a period is set. */
export function checkPeriods(input: any): Periods {
    return Object.fromEntries(KIND_NAMES.map((k) => {
        const v = input?.[k];
        if (v == null || v === '') return [k, null];
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > 50) throw new Error(`${KINDS[k].label.split(':')[0]}: whole years from 1 to 50, or empty to keep`);
        return [k, n];
    })) as Periods;
}
const periodsOf = (settings: unknown): Periods => {
    try { return checkPeriods((settings as Record<string, unknown> | null)?.[SETTING]); } catch { return checkPeriods(null); }
};
const addYears = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear() + n, d.getUTCMonth(), d.getUTCDate()));
type Left = { status: string; left_on: Date | null; deleted_at: Date | null };
/** The kinds past their period for one learner, and whether every kind is. Learners still at the school: none. */
export function dueKinds(l: Left, periods: Periods, now: Date) {
    const start = l.status === 'active' ? null : l.left_on ?? l.deleted_at;
    const kinds = start ? KIND_NAMES.filter((k) => periods[k] != null && addYears(start, periods[k]!) <= now) : [];
    return { kinds, all: kinds.length === KIND_NAMES.length };
}
const leavers = (companyId: string) => prisma.binderLearner.findMany({
    where: { company_id: companyId, status: { not: 'active' }, OR: [{ left_on: { not: null } }, { deleted_at: { not: null } }] },
    select: { id: true, status: true, left_on: true, deleted_at: true },
});
const where = (t: { field: string }, ids: string | string[]) => ({ where: { [t.field]: typeof ids === 'string' ? ids : { in: ids } } });

/** Removes one kind of a learner's records. Files go first: a stop part-way leaves rows the next run finds again. */
export async function purgeKind(kind: Kind, learnerId: string) {
    if (kind === 'portfolio') {
        for (const f of await prisma.binderEvidence.findMany({ where: { learner_id: learnerId }, select: { storage_key: true } })) await removeStoredFile(f.storage_key);
    }
    return prisma.$transaction(async (tx: any) => {
        let removed = 0;
        for (const t of KINDS[kind].tables) removed += (await tx[t.model].deleteMany(where(t, learnerId))).count;
        return removed;
    });
}
const audit = (companyId: string, learnerId: string, label: string) => runWithOrgContext({ companyId, branchId: null, userId: null }, () =>
    emitAudit({ actor: null, action: 'delete', entity: 'BinderLearner', entity_id: learnerId, target_label: label, route_path: ROUTE }));

/** The job: every school with a period set. Safe to run any number of times. */
export async function runRetention(now = new Date()) {
    let removed = 0;
    for (const c of await prisma.company.findMany({ select: { id: true, settings: true } })) {
        const periods = periodsOf(c.settings);
        if (!KIND_NAMES.some((k) => periods[k] != null)) continue;
        for (const l of await leavers(c.id)) {
            try {
                const { kinds, all } = dueKinds(l, periods, now);
                for (const k of kinds) {
                    const n = await purgeKind(k, l.id);
                    if (n) { removed += n; await audit(c.id, l.id, `Retention: removed ${n} ${k} record${n === 1 ? '' : 's'}, ${periods[k]} year${periods[k] === 1 ? '' : 's'} after the learner left`); }
                }
                if (all) {
                    await prisma.binderLearner.delete({ where: { id: l.id } });
                    await audit(c.id, l.id, 'Retention: removed the learner record, every kind of record being past its period');
                }
            } catch (e: any) { console.error('[binder] retention', l.id, e?.message ?? e); }
        }
    }
    return removed;
}
let watch: NodeJS.Timeout | null = null;
export function startRetentionWatch(everyMs = 6 * 60 * 60_000) {
    if (watch) return;
    const tick = () => onlyOne('binder-retention', runRetention).catch((e) => console.error('[binder] retention failed:', e?.message ?? e));
    tick();
    watch = setInterval(tick, everyMs);
    watch.unref?.();
}

// ================= the DPO's settings =================
async function dpo(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    if (!(await rolesOf(companyId, user.id)).includes('dpo')) throw new Error('Retention is set by the data protection officer');
    return { user, companyId };
}
/** The saved periods, and what the given periods (else the saved ones) remove on the next run. */
export async function retention(ctx: Ctx, proposed?: unknown) {
    const { companyId } = await dpo(ctx);
    const c = await prisma.company.findUnique({ where: { id: companyId }, select: { settings: true } });
    const saved = periodsOf(c?.settings);
    const periods = proposed == null ? saved : checkPeriods(proposed);
    const left = await leavers(companyId);
    const now = new Date();
    const kinds = await Promise.all(KIND_NAMES.map(async (k) => {
        const ids = left.filter((l) => dueKinds(l, periods, now).kinds.includes(k)).map((l) => l.id);
        let records = 0;
        if (ids.length) for (const t of KINDS[k].tables) records += await (prisma as any)[t.model].count(where(t, ids));
        return { kind: k, label: KINDS[k].label, years: periods[k], learners: ids.length, records };
    }));
    return jsonify({ saved, periods, kinds, whole_records: left.filter((l) => dueKinds(l, periods, now).all).length, left: left.length });
}
export async function saveRetention(ctx: Ctx, input: unknown) {
    const { user, companyId } = await dpo(ctx);
    await requireStepUp((ctx as any).sessionId);
    const periods = checkPeriods(input);
    await setSchoolSettings(companyId, { [SETTING]: periods });
    await emitAudit({ actor: user, action: 'update', entity: 'Company', entity_id: companyId, target_label: `Retention after leaving: ${KIND_NAMES.map((k) => `${k} ${periods[k] == null ? 'kept' : `${periods[k]} y`}`).join(', ')}`, route_path: ROUTE });
    return retention(ctx);
}
