// Database per app, step 5: the ledger is finance's. The other apps (pos, ops) post by event, in their own
// transaction, and finance posts it; what can be refused at once (unbalanced, a closed period) still is.
import { beforeEach, expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
vi.mock('../../src/platform/lib/prisma.js', () => ({ default: db }));
const { postJournal, reverseJournal } = await import('../../src/platform/core/accounting/journal.js');
const { eventBus } = await import('../../src/platform/core/events/bus.js');

const published: { input: any; tx: unknown }[] = [];
vi.spyOn(eventBus, 'publish').mockImplementation(async (input: any, tx?: unknown) => { published.push({ input, tx }); return { id: `ev-${published.length}` } as any; });
beforeEach(() => { db._reset(); published.length = 0; });

const lines = [{ account_id: 'cash', debit: 112 }, { account_id: 'sales', credit: 100 }, { account_id: 'vat', credit: 12 }];

it('asks finance to post, in the caller\'s transaction, and gives back the request', async () => {
    const tx = { ...db, marker: 'tx' };
    const r = await postJournal(tx as any, 't1', 'c1', { memo: 'POS sale S-1', ref_type: 'PosOrder', ref_id: 'o1', created_by: 'u1', entry_date: new Date('2026-12-13T05:00:00Z'), lines });
    expect(r).toEqual({ request_id: 'ev-1' });
    expect(published).toEqual([{ tx, input: { type: 'journal.requested', tenantId: 't1', actorId: 'u1', payload: {
        company_id: 'c1', memo: 'POS sale S-1', ref_type: 'PosOrder', ref_id: 'o1', created_by: 'u1', entry_date: '2026-12-13T05:00:00.000Z', lines,
    } } }]);
});

it('refuses at once what finance would refuse: too few lines, unbalanced, a closed period', async () => {
    await expect(postJournal(db as any, 't1', 'c1', { lines: [lines[0]] })).rejects.toThrow(/at least two lines/);
    await expect(postJournal(db as any, 't1', 'c1', { lines: [lines[0], lines[1]] })).rejects.toThrow(/does not balance/);
    // The period is finance's, copied into this database
    await db.fiscalPeriod.create({ data: { tenant_id: 't1', company_id: 'c1', code: '2026-11', start_date: new Date('2026-11-01T00:00:00Z'), end_date: new Date('2026-11-30T23:59:59Z'), status: 'closed' } });
    await expect(postJournal(db as any, 't1', 'c1', { entry_date: new Date('2026-11-15T00:00:00Z'), lines })).rejects.toThrow(/2026-11 is closed/);
    expect(published).toEqual([]);
});

it('asks finance to reverse the entry of a reference', async () => {
    const r = await reverseJournal(db as any, 't1', 'c1', { of: { ref_type: 'PosOrder', ref_id: 'o1' }, memo: 'Refund S-1', ref_type: 'PosRefund', ref_id: 'o1', created_by: 'u1' });
    expect(r).toEqual({ request_id: 'ev-1' });
    expect(published[0].input).toMatchObject({ type: 'journal.requested', tenantId: 't1', payload: { company_id: 'c1', reverse_of: { ref_type: 'PosOrder', ref_id: 'o1' }, memo: 'Refund S-1', ref_type: 'PosRefund', ref_id: 'o1' } });
});
