// Where an ILC plan goal stands, worked out from its checks by rule, never by AI (mockup #12). Ported from the therapy
// app's goal progress. Several checks on one day count as that day's mean, so "the last 4" means days, not rows.
export type Point = { value: number; checked_on: string | Date };
export type GoalRule = { baseline: number | null; target: number | null; mastery_consecutive: number | null };
export type Progress = {
    /** Latest day's score */
    latest: number | null;
    /** Mean of the last `window` days */
    average: number | null;
    window: number;
    /** Direction over the window, read against the goal: 'up' = improving */
    trend: 'up' | 'down' | 'flat' | null;
    /** Days in a row, ending with the latest, that met the target */
    met_streak: number;
    mastered: boolean;
    /** Days with a check */
    count: number;
};
export type Standing = 'mastered' | 'on_track' | 'needs_attention' | 'no_data';
/** A goal with no check for this long needs attention. */
export const STALE_DAYS = 30;
const round = (n: number) => Math.round(n * 100) / 100;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function dayScores(points: Point[]): number[] {
    const byDay = new Map<string, number[]>();
    for (const p of [...points].sort((a, b) => +new Date(a.checked_on) - +new Date(b.checked_on))) {
        const key = new Date(p.checked_on).toISOString().slice(0, 10);
        byDay.set(key, [...(byDay.get(key) ?? []), Number(p.value)]);
    }
    return [...byDay.values()].map(mean);
}

// A goal whose target is below its baseline (e.g. fewer meltdowns) improves downwards.
const lowerIsBetter = (goal: GoalRule) => goal.baseline != null && goal.target != null && Number(goal.target) < Number(goal.baseline);
/** Whether a score reaches the goal's target, in the goal's direction. */
export const onTarget = (goal: GoalRule, score: number) =>
    goal.target != null && (lowerIsBetter(goal) ? score <= Number(goal.target) : score >= Number(goal.target));

export function goalProgress(goal: GoalRule, points: Point[], window = 4): Progress {
    const scores = dayScores(points);
    let met_streak = 0;
    for (let i = scores.length - 1; i >= 0 && onTarget(goal, scores[i]); i--) met_streak++;
    const recent = scores.slice(-window);
    let trend: Progress['trend'] = null;
    if (recent.length >= 2) {
        // Least-squares slope over the window; under 1% of the score range per check counts as flat.
        const xs = recent.map((_, i) => i);
        const mx = mean(xs), my = mean(recent);
        const slope = xs.reduce((a, x, i) => a + (x - mx) * (recent[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
        const span = Math.max(...recent, Number(goal.target ?? 0), Number(goal.baseline ?? 0)) || 1;
        const better = lowerIsBetter(goal) ? -slope : slope;
        trend = Math.abs(slope) < span * 0.01 ? 'flat' : better > 0 ? 'up' : 'down';
    }
    return {
        latest: scores.length ? round(scores[scores.length - 1]) : null,
        average: recent.length ? round(mean(recent)) : null,
        window, trend, met_streak,
        mastered: goal.mastery_consecutive != null && goal.mastery_consecutive > 0 && met_streak >= goal.mastery_consecutive,
        count: scores.length,
    };
}

/**
 * Mastered; needs attention when it's slipping, flat below target, or has had no check for 30 days; on track otherwise
 * (including a single check: too early to call).
 */
export function standing(goal: GoalRule, p: Progress, lastCheckedOn: Date | string | null, now = new Date()): Standing {
    if (p.mastered) return 'mastered';
    if (!p.count || !lastCheckedOn) return 'no_data';
    if (+now - +new Date(lastCheckedOn) > STALE_DAYS * 864e5) return 'needs_attention';
    if (p.trend === 'down') return 'needs_attention';
    if (p.trend === 'flat' && p.latest != null && goal.target != null && !onTarget(goal, p.latest)) return 'needs_attention';
    return 'on_track';
}
