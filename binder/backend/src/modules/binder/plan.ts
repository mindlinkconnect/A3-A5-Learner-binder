// ILC individual plans (docs/BINDER-PLAN.md W2, mockup #12): a plan with goals per strand, each measured against
// itself by dated checks, its status worked out by rule (plan-rules.ts). Only ILC learners have a plan. The learner's
// teachers write it; their care team reads it; rank opens nothing.
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { jsonify, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, dateStr, learnerName, oneOf, text, userNames } from './service.js';
import { learnerFor } from './progress.js';
import { goalProgress, standing, type GoalRule } from './plan-rules.js';

const PLAN_STATUSES = ['draft', 'active', 'ended'] as const;
const GOAL_STATUSES = ['active', 'met', 'discontinued'] as const;
const DAY = 864e5;
const utcDay = (s: string) => new Date(`${s}T00:00:00Z`);
const pct = (v: unknown, label: string, required = false) => {
    if (v == null || v === '') { if (required) throw new Error(`${label} is required`); return null; }
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error(`${label} must be a percent from 0 to 100`);
    return n;
};
const ruleOf = (g: { baseline: unknown; target: unknown; mastery_consecutive: number }): GoalRule =>
    ({ baseline: g.baseline == null ? null : Number(g.baseline), target: Number(g.target), mastery_consecutive: g.mastery_consecutive });

/** A goal with its checks, progress and where it stands. */
export function goalOut(g: any, names: Map<string, string>, userId?: string) {
    const checks = [...g.checks].sort((a: any, b: any) => +a.checked_on - +b.checked_on);
    const points = checks.map((c: any) => ({ value: Number(c.value), checked_on: c.checked_on }));
    const progress = goalProgress(ruleOf(g), points);
    const last = checks.length ? checks[checks.length - 1].checked_on : null;
    return {
        id: g.id, title: g.title, strand: g.strand, status: g.status, sort: g.sort,
        baseline: g.baseline == null ? null : Number(g.baseline), target: Number(g.target), mastery_consecutive: g.mastery_consecutive,
        progress, standing: g.status === 'active' ? standing(ruleOf(g), progress, last) : g.status, last_checked_on: last,
        checks: checks.map((c: any) => ({ id: c.id, checked_on: c.checked_on, value: Number(c.value), note: c.note, by: names.get(c.created_by_id) ?? 'Unknown user', mine: c.created_by_id === userId })),
    };
}

const withGoals = { goals: { include: { checks: true }, orderBy: [{ sort: 'asc' as const }, { created_at: 'asc' as const }] } };

/** The learner's plans, newest first, with every goal's standing. ILC learners only. */
export async function getPlans(ctx: Ctx, learnerId: string) {
    const { user, learner } = await learnerFor(ctx, learnerId);
    const plans = await prisma.binderPlan.findMany({ where: { learner_id: learner.id }, include: withGoals, orderBy: { starts_on: 'desc' } });
    const names = await userNames(plans.flatMap((p) => p.goals.flatMap((g) => g.checks.map((c) => c.created_by_id))));
    return jsonify({ ilc: learner.level_code === 'ILC', plans: plans.map(({ goals, company_id, ...p }) => ({ ...p, goals: goals.map((g) => goalOut(g, names, user.id)) })) });
}

/** A teacher starts or edits a plan. One active plan at a time per learner. */
export async function savePlan(ctx: Ctx, learnerId: string, id: string | null | undefined, input: any) {
    const { user, companyId, learner } = await learnerFor(ctx, learnerId, true);
    if (learner.level_code !== 'ILC') throw new Error('Individual plans are for ILC learners');
    if (id && !(await prisma.binderPlan.findFirst({ where: { id, learner_id: learner.id } }))) throw new Error('Plan not found');
    const data = {
        title: text(input?.title, 200, 'Title', true)!, starts_on: utcDay(dateStr(input?.starts_on, 'Start date')),
        ends_on: input?.ends_on ? utcDay(dateStr(input.ends_on, 'End date')) : null, status: oneOf(input?.status, PLAN_STATUSES, 'Status', 'active'),
    };
    if (data.ends_on && data.ends_on < data.starts_on) throw new Error('The end date is before the start date');
    if (data.status === 'active' && (await prisma.binderPlan.findFirst({ where: { learner_id: learner.id, status: 'active', ...(id ? { id: { not: id } } : {}) } }))) {
        throw new Error('This learner already has an active plan. End it first.');
    }
    const row = await prisma.$transaction(async (tx) => {
        const r = id ? await tx.binderPlan.update({ where: { id }, data }) : await tx.binderPlan.create({ data: { ...data, company_id: companyId, learner_id: learner.id, created_by_id: user.id } });
        await emitAudit({ actor: user, action: id ? 'update' : 'create', entity: 'BinderPlan', entity_id: r.id, target_label: `Plan: ${data.title} (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}?tab=plan` }, tx);
        return r;
    });
    return jsonify({ id: row.id });
}

const planFor = async (ctx: Ctx, planId: string) => {
    const plan = await prisma.binderPlan.findFirst({ where: { id: planId, company_id: companyOf(ctx) } });
    if (!plan) throw new Error('Plan not found');
    return { plan, ...(await learnerFor(ctx, plan.learner_id, true)) };
};
const goalFor = async (ctx: Ctx, goalId: string) => {
    const goal = await prisma.binderPlanGoal.findFirst({ where: { id: goalId, company_id: companyOf(ctx) } });
    if (!goal) throw new Error('Goal not found');
    return { goal, ...(await learnerFor(ctx, goal.learner_id, true)) };
};

export async function saveGoal(ctx: Ctx, planId: string, id: string | null | undefined, input: any) {
    const { user, companyId, learner, plan } = await planFor(ctx, planId);
    if (id && !(await prisma.binderPlanGoal.findFirst({ where: { id, plan_id: plan.id } }))) throw new Error('Goal not found');
    const mastery = Number(input?.mastery_consecutive ?? 3);
    if (!Number.isInteger(mastery) || mastery < 1 || mastery > 10) throw new Error('Mastery needs 1 to 10 checks in a row');
    const data = {
        title: text(input?.title, 200, 'Goal', true)!, strand: text(input?.strand, 100, 'Strand'),
        baseline: pct(input?.baseline, 'Baseline'), target: pct(input?.target, 'Target', true)!, mastery_consecutive: mastery,
        status: oneOf(input?.status, GOAL_STATUSES, 'Status', 'active'),
    };
    const row = await prisma.$transaction(async (tx) => {
        const r = id ? await tx.binderPlanGoal.update({ where: { id }, data })
            : await tx.binderPlanGoal.create({ data: { ...data, company_id: companyId, plan_id: plan.id, learner_id: learner.id, created_by_id: user.id, sort: await tx.binderPlanGoal.count({ where: { plan_id: plan.id } }) } });
        await emitAudit({ actor: user, action: id ? 'update' : 'create', entity: 'BinderPlanGoal', entity_id: r.id, target_label: `Plan goal: ${data.title} (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}?tab=plan` }, tx);
        return r;
    });
    return jsonify({ id: row.id });
}

export async function recordCheck(ctx: Ctx, goalId: string, input: any) {
    const { user, companyId, learner, goal } = await goalFor(ctx, goalId);
    const on = dateStr(input?.checked_on, 'Date');
    if (on > new Date(Date.now() + DAY).toISOString().slice(0, 10)) throw new Error("The date can't be in the future");
    const row = await prisma.$transaction(async (tx) => {
        const r = await tx.binderPlanCheck.create({ data: { company_id: companyId, goal_id: goal.id, checked_on: utcDay(on), value: pct(input?.value, 'Score', true)!, note: text(input?.note, 500, 'Note'), created_by_id: user.id } });
        await emitAudit({ actor: user, action: 'create', entity: 'BinderPlanCheck', entity_id: r.id, target_label: `Check on ${goal.title} (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}?tab=plan` }, tx);
        return r;
    });
    return jsonify({ id: row.id });
}

/** The author removes their own check. */
export async function deleteCheck(ctx: Ctx, id: string) {
    const user = requireUser(ctx);
    const check = await prisma.binderPlanCheck.findFirst({ where: { id, company_id: companyOf(ctx), created_by_id: user.id }, include: { goal: true } });
    if (!check) throw new Error('Check not found');
    const { learner } = await learnerFor(ctx, check.goal.learner_id, true);
    await prisma.$transaction(async (tx) => {
        await tx.binderPlanCheck.delete({ where: { id } });
        await emitAudit({ actor: user, action: 'delete', entity: 'BinderPlanCheck', entity_id: id, target_label: `Check on ${check.goal.title} (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}?tab=plan` }, tx);
    });
    return true;
}

/** Active plan goals that need attention, for the Today page's list. */
export async function planAttention(ids: string[]) {
    if (!ids.length) return new Map<string, string[]>();
    const goals = await prisma.binderPlanGoal.findMany({ where: { learner_id: { in: ids }, status: 'active', plan: { status: 'active' } }, include: { checks: true } });
    const out = new Map<string, string[]>();
    for (const g of goals) if (goalOut(g, new Map()).standing === 'needs_attention') out.set(g.learner_id, [...(out.get(g.learner_id) ?? []), g.title]);
    return out;
}
