import { describe, expect, it } from 'vitest';
import { goalProgress, standing, dayScores } from '../src/modules/binder/plan-rules.js';

const now = new Date('2026-11-12T00:00:00Z');
const daysAgo = (n: number) => new Date(+now - n * 864e5);
const checks = (values: number[], lastDaysAgo = 1) => values.map((value, i) => ({ value, checked_on: daysAgo(lastDaysAgo + (values.length - 1 - i) * 7) }));
const where = (goal: { baseline: number | null; target: number; mastery_consecutive: number }, values: number[], lastDaysAgo = 1) => {
    const pts = checks(values, lastDaysAgo);
    return standing(goal, goalProgress(goal, pts), pts.length ? pts[pts.length - 1].checked_on : null, now);
};

describe('ILC plan goal status, by rule (mockup #12)', () => {
    const reads = { baseline: 40, target: 80, mastery_consecutive: 3 };

    it('is mastered after the set number of checks in a row at target', () => {
        expect(where(reads, [70, 80, 85, 90])).toBe('mastered');
        expect(where(reads, [80, 85, 79, 82])).toBe('on_track');  // the streak broke at 79, but it isn't slipping
    });

    it('is on track while rising toward the target', () => {
        expect(where(reads, [50, 60, 70, 75])).toBe('on_track');
    });

    it('needs attention when flat below target, slipping, or not checked for 30 days', () => {
        expect(where({ baseline: null, target: 90, mastery_consecutive: 3 }, [60, 61, 60])).toBe('needs_attention');
        expect(where(reads, [75, 70, 62])).toBe('needs_attention');
        expect(where(reads, [60, 70], 31)).toBe('needs_attention');
    });

    it('has no data before the first check', () => {
        expect(where(reads, [])).toBe('no_data');
    });

    it('improves downward when the target is below the baseline', () => {
        const fewer = { baseline: 60, target: 20, mastery_consecutive: 2 };
        expect(where(fewer, [50, 35, 25])).toBe('on_track');
        expect(where(fewer, [30, 20, 15])).toBe('mastered');
    });

    it('averages several checks on one day', () => {
        expect(dayScores([{ value: 60, checked_on: '2026-11-01' }, { value: 80, checked_on: '2026-11-01' }, { value: 90, checked_on: '2026-11-02' }])).toEqual([70, 90]);
    });
});
