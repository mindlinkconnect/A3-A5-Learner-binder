// Industry flags read from the client they're given: inside a transaction that is the transaction's own connection,
// so a caller holding one doesn't wait for a second from a small pool (ops's stock moves, three at once, timed out).
import { expect, it, vi } from 'vitest';

const shared = vi.fn(async () => { throw new Error('pool timeout'); });
vi.mock('../../src/platform/lib/prisma.js', () => ({ default: { company: { findUnique: shared } } }));
const { isIndustryEnabled, invalidateIndustryFlags } = await import('../../src/platform/core/industry/flags.js');

it("reads the company's industries through the client it is given", async () => {
    invalidateIndustryFlags('t1');
    const tx = { company: { findUnique: vi.fn(async () => ({ settings: { industries: ['pharmacy'] } })) } };
    expect(await isIndustryEnabled('t1', 'pharmacy', tx)).toBe(true);
    expect(tx.company.findUnique).toHaveBeenCalledWith({ where: { id: 't1' }, select: { settings: true } });
    expect(shared).not.toHaveBeenCalled();
});
