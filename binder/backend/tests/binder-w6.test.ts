import { describe, expect, it, vi } from 'vitest';

vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: {} }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/notification.js', () => ({ sendNotification: vi.fn(async () => {}) }));
const { weekOf, mondayOf } = await import('../src/modules/binder/curriculum.js');
const { guard, MIN_GROUP } = await import('../src/modules/binder/exports.js');
const { checkRules, withFil, DEFAULT_RULES: R } = await import('../src/modules/binder/progress.js');
const { csvSafe, generateExport } = await import('@tracker/platform/core/exports/generate.js');

describe('pacing weeks (#16)', () => {
    it('counts weeks from the Monday of the quarter\'s first week', () => {
        const start = new Date('2026-10-21T00:00:00Z');  // a Wednesday
        expect(mondayOf(start).toISOString().slice(0, 10)).toBe('2026-10-19');
        expect(weekOf(start, start)).toBe(1);
        expect(weekOf(start, new Date('2026-10-25T00:00:00Z'))).toBe(1);  // that Sunday
        expect(weekOf(start, new Date('2026-10-26T00:00:00Z'))).toBe(2);
        expect(weekOf(start, new Date('2026-11-12T00:00:00Z'))).toBe(4);
    });
});

describe('counts export (#108, S4.4)', () => {
    it('blanks every number of a group under five learners, keeping only its name', () => {
        expect(MIN_GROUP).toBe(5);
        expect(guard(4, { group: 'ILC Primary', learners: 4, proficient: 1 }, ['group'])).toEqual({ group: 'ILC Primary', note: 'Hidden: fewer than 5 learners' });
        expect(guard(5, { group: 'Grade 2', learners: 5, proficient: 1 }, ['group'])).toEqual({ group: 'Grade 2', learners: 5, proficient: 1 });
    });
    it('puts the watermark in the file, and a cell starting with = stays text', async () => {
        const out = await generateExport({ title: 'T', watermark: 'Principal Dela Cruz · 2026-11-10', columns: [{ key: 'group', label: 'Grade' }], rows: [{ group: '=HYPERLINK("x")' }] }, 'csv');
        const text = out.buffer.toString('utf-8');
        expect(text.split('\n')[0]).toBe('"Principal Dela Cruz · 2026-11-10"');
        expect(text).toContain(`"${csvSafe('=HYPERLINK(""x"")')}"`);
    });
});

describe('rules: Filipino dropdowns and level hints (#105-106)', () => {
    it('needs Filipino words for every option, option for option', () => {
        expect(checkRules(R).observation_options_fil!.attention[0]).toBe('Nakatuon nang buo');
        expect(() => checkRules({ ...R, observation_options_fil: { ...R.observation_options_fil, behavior: ['Isa', 'Dalawa'] } })).toThrow(/Filipino words for every behavior/);
        const { observation_options_fil, ...noFil } = R;
        expect(() => checkRules(noFil)).toThrow(/Filipino/);
    });
    it('keeps level hints per criterion and level, and fills Filipino for rules saved before translations when the English is unchanged', () => {
        const r = checkRules({ ...R, level_hints: { academic: [[], ['Not yet', 'With help', 'Explains how they got the answer, with one example.', 'Explains and extends']] } });
        expect(r.level_hints!.academic![1][2]).toBe('Explains how they got the answer, with one example.');
        expect(r.level_hints!.academic![0]).toEqual(['', '', '', '']);
        const { observation_options_fil, ...old } = R;
        expect(withFil({ ...old, observation_options: { ...old.observation_options, behavior: ['Calm', 'Restless'] } } as any).observation_options_fil).toMatchObject({ attention: R.observation_options_fil!.attention });
        expect(withFil({ ...old, observation_options: { ...old.observation_options, behavior: ['Calm', 'Restless'] } } as any).observation_options_fil!.behavior).toBeUndefined();
    });
});
