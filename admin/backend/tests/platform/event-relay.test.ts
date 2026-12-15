// Each app as its own server: events reach the handlers through the domain_events table, once per app, in the
// company they happened in
import { expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
vi.mock('../../src/platform/lib/prisma.js', () => ({ default: db }));
const { eventBus } = await import('../../src/platform/core/events/bus.js');
const { getOrgContext, runWithOrgContext } = await import('../../src/platform/core/org/context.js');

it('hands each event to this app once, in its company, and skips what another copy took', async () => {
    const seen: Array<[string, string | null]> = [];
    eventBus.on('stock.low', async (e) => { seen.push([String(e.payload.sku), getOrgContext().companyId]); });
    await eventBus.startRelay('ops', 60_000);
    // Relay mode: publishing no longer calls handlers in this process
    await runWithOrgContext({ companyId: 'c1', branchId: null, userId: 'u1' }, () => eventBus.publish({ type: 'stock.low', payload: { sku: 'A' } }));
    await new Promise((r) => setImmediate(r));
    expect(seen).toEqual([]);
    const other = await runWithOrgContext({ companyId: 'c2', branchId: null, userId: 'u2' }, () => eventBus.publish({ type: 'stock.low', payload: { sku: 'B' } }));
    await db.eventDelivery.create({ data: { consumer: 'ops', event_id: other.id } }); // another copy of Ops took B
    await runWithOrgContext({ companyId: 'c2', branchId: null, userId: 'u2' }, () => eventBus.publish({ type: 'nobody.listens', payload: {} }));
    expect(await eventBus.relayOnce()).toBe(1);
    expect(seen).toEqual([['A', 'c1']]);
    expect(await eventBus.relayOnce()).toBe(0);
});
