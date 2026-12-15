import { describe, expect, it, vi } from 'vitest';

vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: {} }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
const { progressByArea, concentrationTrend } = await import('../src/modules/binder/casa.js');
const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe('Casa progress (mockup #30)', () => {
    it("keeps each work's latest stage, counts stages per area, and lists next lessons not yet mastered", () => {
        const areas = progressByArea([
            { area: 'sensorial', work: 'Pink tower', stage: 'presented', next_lesson: null, observed_on: d('2026-10-01') },
            { area: 'sensorial', work: 'pink tower', stage: 'mastered', next_lesson: 'Brown stair', observed_on: d('2026-11-01') },
            { area: 'language', work: 'Sandpaper letters', stage: 'practicing', next_lesson: 'Moveable alphabet', observed_on: d('2026-11-03') },
        ]);
        const sensorial = areas.find((a) => a.area === 'sensorial')!;
        expect(sensorial.stages).toEqual({ presented: 0, practicing: 0, mastered: 1 });
        expect(sensorial.next).toEqual([]);  // mastered works don't suggest a next lesson
        expect(areas.find((a) => a.area === 'language')!.next).toEqual(['Moveable alphabet']);
        expect(areas.map((a) => a.area)).toEqual(['practical_life', 'sensorial', 'language', 'math', 'culture']);
    });

    it('averages concentration by week over the last eight weeks', () => {
        const today = d('2026-11-12');
        const t = concentrationTrend([
            { observed_on: d('2026-11-10'), concentration: 'deep', minutes: 30 },
            { observed_on: d('2026-11-11'), concentration: 'brief', minutes: 10 },
            { observed_on: d('2026-09-01'), concentration: 'deep', minutes: 50 },  // older than eight weeks
        ], today);
        expect(t).toHaveLength(8);
        expect(t[7]).toMatchObject({ cycles: 2, deep: 1, avg_minutes: 20 });
        expect(t.reduce((n, w) => n + w.cycles, 0)).toBe(2);
    });
});
