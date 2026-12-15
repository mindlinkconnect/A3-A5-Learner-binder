// #29 Casa work cycles from the phone's offline queue: a resend of the same entry (its reply was lost) returns the
// first one and never counts twice; another guide or another child can't reuse an id.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const findUnique = vi.fn(async (_: any) => null as any);
const create = vi.fn(async (a: any) => ({ id: 'w1', ...a.data }));
const db = {
    binderWorkCycle: { findUnique, create },
    binderTerm: { findFirst: vi.fn(async () => null) },
    $transaction: async (f: any) => f(db),
};
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: db }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('../src/modules/binder/progress.js', () => ({ learnerFor: async () => ({ user: { id: 'guide1' }, companyId: 'c1', learner: { id: 'nina', level_code: 'CASA', first_name: 'Nina' } }) }));
const { logWorkCycle } = await import('../src/modules/binder/casa.js');
const input = { learner_id: 'nina', observed_on: '2026-11-20', area: 'sensorial', work: 'Pink tower', concentration: 'deep', stage: 'practicing', client_id: 'abc-1' };

beforeEach(() => vi.clearAllMocks());

describe('work cycle resend', () => {
    it('saves the client id with a new entry', async () => {
        expect(await logWorkCycle({} as any, input)).toEqual({ id: 'w1' });
        expect(create.mock.calls[0][0].data).toMatchObject({ client_id: 'abc-1', created_by_id: 'guide1' });
    });
    it('returns the first entry for a resend, without a second one', async () => {
        findUnique.mockResolvedValueOnce({ id: 'w1', created_by_id: 'guide1', learner_id: 'nina' });
        expect(await logWorkCycle({} as any, input)).toEqual({ id: 'w1', repeat: true });
        expect(findUnique.mock.calls[0][0].where).toEqual({ company_id_client_id: { company_id: 'c1', client_id: 'abc-1' } });
        expect(create).not.toHaveBeenCalled();
    });
    it("refuses an id taken by another guide's or another child's entry", async () => {
        findUnique.mockResolvedValueOnce({ id: 'w9', created_by_id: 'guide2', learner_id: 'nina' });
        await expect(logWorkCycle({} as any, input)).rejects.toThrow('already taken');
        expect(create).not.toHaveBeenCalled();
    });
});

describe('how the child worked (#29)', () => {
    it('keeps one of the listed ways, or none, and refuses anything else', async () => {
        await logWorkCycle({} as any, { ...input, client_id: null, social: 'with_friend' });
        expect(create.mock.calls[0][0].data.social).toBe('with_friend');
        await logWorkCycle({} as any, { ...input, client_id: null });
        expect(create.mock.calls[1][0].data.social).toBeNull();
        await expect(logWorkCycle({} as any, { ...input, client_id: null, social: 'naughty' })).rejects.toThrow();
    });
});
