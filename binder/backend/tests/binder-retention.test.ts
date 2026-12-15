// Retention (S5.3): nothing goes until the DPO sets a period; then a learner who left loses each kind of record once it
// is past its period, files first, with an audit row that never names the child. The learner record goes last.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const order: string[] = [];
let tables: Record<string, any[]> = {};
let companies: any[] = [];
let learners: any[] = [];
const matches = (row: any, where: any) => Object.entries(where).every(([f, v]: any) => (v && typeof v === 'object' && 'in' in v ? v.in.includes(row[f]) : row[f] === v));
const model = (name: string) => ({
    deleteMany: vi.fn(async ({ where }: any) => {
        const before = tables[name]?.length ?? 0;
        tables[name] = (tables[name] ?? []).filter((r) => !matches(r, where));
        order.push(`rows:${name}`);
        return { count: before - tables[name].length };
    }),
    count: vi.fn(async ({ where }: any) => (tables[name] ?? []).filter((r) => matches(r, where)).length),
    findMany: vi.fn(async ({ where }: any) => (tables[name] ?? []).filter((r) => matches(r, where))),
});
const db: any = new Proxy({}, {
    get: (t: any, k: string) => {
        if (k === '$transaction') return (fn: any) => fn(db);
        if (k === 'company') return { findMany: vi.fn(async () => companies) };
        if (k === 'binderLearner') return {
            findMany: vi.fn(async ({ where }: any) => learners.filter((l) => l.company_id === where.company_id)),
            delete: vi.fn(async ({ where }: any) => { learners = learners.filter((l) => l.id !== where.id); order.push(`learner:${where.id}`); }),
        };
        return (t[k] ??= model(k));
    },
});
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: db }));
const audits: string[] = [];
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async (a: any) => { audits.push(a.target_label); }) }));
vi.mock('@tracker/platform/lib/private-files.js', async (load) => ({ ...(await load<any>()), removeStoredFile: vi.fn(async (key: string) => { order.push(`file:${key}`); }) }));
const { checkPeriods, dueKinds, runRetention, KIND_NAMES } = await import('../src/modules/binder/retention.js');

const NOW = new Date('2026-11-28T12:00:00Z');
const yearsAgo = (n: number, days = 0) => new Date(Date.UTC(2026 - n, 10, 28 - days));
const none = Object.fromEntries(KIND_NAMES.map((k) => [k, null])) as any;
const periods = (p: Record<string, number>) => ({ ...none, ...p });

beforeEach(() => {
    order.length = 0; audits.length = 0;
    learners = [
        { id: 'gone', company_id: 'c1', first_name: 'Lia', status: 'inactive', left_on: yearsAgo(4), deleted_at: null },
        { id: 'back', company_id: 'c1', first_name: 'Ben', status: 'active', left_on: yearsAgo(9), deleted_at: null },
    ];
    tables = {
        binderEvidence: [{ learner_id: 'gone', storage_key: 'private/binder/a' }, { learner_id: 'gone', storage_key: 'private/binder/b' }, { learner_id: 'back', storage_key: 'private/binder/c' }],
        binderObservation: [{ learner_id: 'gone' }, { learner_id: 'gone' }, { learner_id: 'back' }],
        binderPeerFeedback: [{ from_learner_id: 'gone' }],
        binderConcern: [{ learner_id: 'gone' }],
    };
});

describe('retention rules', () => {
    it('takes whole years, 1 to 50, or empty to keep', () => {
        expect(checkPeriods({ portfolio: '3', learning: 7, wellbeing: '' })).toEqual(periods({ portfolio: 3, learning: 7 }));
        expect(checkPeriods(null)).toEqual(none);
        for (const bad of [0, 51, 2.5, 'abc', -1]) expect(() => checkPeriods({ portfolio: bad })).toThrow(/whole years/);
    });
    it('counts from the day the learner left (else archived), never for a learner at the school', () => {
        const p = periods({ portfolio: 1, learning: 4, wellbeing: 5 });
        expect(dueKinds({ status: 'inactive', left_on: yearsAgo(4), deleted_at: null }, p, NOW).kinds).toEqual(['portfolio', 'learning']);
        expect(dueKinds({ status: 'inactive', left_on: yearsAgo(4, -1), deleted_at: null }, p, NOW).kinds).toEqual(['portfolio']);  // a day short of 4 years
        expect(dueKinds({ status: 'archived', left_on: null, deleted_at: yearsAgo(2) }, p, NOW).kinds).toEqual(['portfolio']);
        expect(dueKinds({ status: 'active', left_on: yearsAgo(20), deleted_at: null }, p, NOW).kinds).toEqual([]);
        expect(dueKinds({ status: 'inactive', left_on: null, deleted_at: null }, p, NOW).kinds).toEqual([]);
        expect(dueKinds({ status: 'inactive', left_on: yearsAgo(9), deleted_at: null }, periods({ portfolio: 1, learning: 1, wellbeing: 1, safeguarding: 1, family: 1 }), NOW).all).toBe(true);
    });
});

describe('the retention job', () => {
    it('removes nothing while no period is set', async () => {
        companies = [{ id: 'c1', settings: {} }, { id: 'c2', settings: null }];
        expect(await runRetention(NOW)).toBe(0);
        expect(order).toEqual([]);
    });
    it('removes only kinds past their period, files before rows, and never names the child', async () => {
        companies = [{ id: 'c1', settings: { binder_retention: { portfolio: 1, learning: 3, safeguarding: 25 } } }];
        expect(await runRetention(NOW)).toBe(5);  // 2 portfolio pieces, 2 observations, 1 peer feedback
        expect(order.slice(0, 3)).toEqual(['file:private/binder/a', 'file:private/binder/b', 'rows:binderEvidence']);
        expect(tables.binderEvidence).toEqual([{ learner_id: 'back', storage_key: 'private/binder/c' }]);  // still at the school
        expect(tables.binderObservation).toEqual([{ learner_id: 'back' }]);
        expect(tables.binderPeerFeedback).toEqual([]);
        expect(tables.binderConcern).toHaveLength(1);  // safeguarding: 25 years
        expect(learners.map((l) => l.id)).toEqual(['gone', 'back']);
        expect(audits).toEqual(['Retention: removed 2 portfolio records, 1 year after the learner left', 'Retention: removed 3 learning records, 3 years after the learner left']);
        expect(audits.join(' ')).not.toMatch(/Lia|Ben/);
        // Again: nothing left to remove, and no new audit rows.
        audits.length = 0;
        expect(await runRetention(NOW)).toBe(0);
        expect(audits).toEqual([]);
    });
    it('removes the learner record once every kind is past its period', async () => {
        companies = [{ id: 'c1', settings: { binder_retention: { portfolio: 1, learning: 1, wellbeing: 2, safeguarding: 3, family: 4 } } }];
        await runRetention(NOW);
        expect(learners.map((l) => l.id)).toEqual(['back']);
        expect(order.at(-1)).toBe('learner:gone');
        expect(audits.at(-1)).toBe('Retention: removed the learner record, every kind of record being past its period');
    });
});
