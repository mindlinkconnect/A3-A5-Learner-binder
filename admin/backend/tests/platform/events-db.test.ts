// A separate events database (docs/DATABASE-SPLIT-PLAN.md): each app writes its events to its own database, the relay
// forwards them to the events database, and every app's relay reads them from there
import { expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const own = memoryPrisma();
const events = memoryPrisma();
vi.mock('../../src/platform/lib/prisma.js', () => ({ default: own }));
vi.mock('../../src/platform/lib/events-db.js', () => ({ eventsDb: events, eventsDbSeparate: true }));
const { eventBus } = await import('../../src/platform/core/events/bus.js');
const { runWithOrgContext } = await import('../../src/platform/core/org/context.js');

it('forwards its own recent events once, then handles them from the events database', async () => {
    const seen: string[] = [];
    eventBus.on('stock.low', async (e) => { seen.push(String(e.payload.sku)); });
    await eventBus.startRelay('ops', 60_000);
    const a = await runWithOrgContext({ companyId: 'c1', branchId: null, userId: 'u1' }, () => eventBus.publish({ type: 'stock.low', payload: { sku: 'A' } }));
    // Older than a relay looks back: not forwarded
    await own.domainEvent.create({ data: { type: 'stock.low', payload: { sku: 'OLD' }, created_at: new Date(Date.now() - 25 * 3_600_000) } });

    expect(await eventsDb()).toEqual([]);
    expect(await eventBus.forwardOnce()).toBe(1);
    expect(await eventsDb()).toEqual([a.id]);
    expect((await own.domainEvent.findUnique({ where: { id: a.id } }))?.published_at).toBeInstanceOf(Date);
    expect(await eventBus.forwardOnce()).toBe(0);

    // A forward that stopped before marking its events sent: repeating it doesn't copy them twice
    await own.domainEvent.update({ where: { id: a.id }, data: { published_at: null } });
    expect(await eventBus.forwardOnce()).toBe(1);
    expect(await eventsDb()).toEqual([a.id]);

    expect(await eventBus.relayOnce()).toBe(1);
    expect(seen).toEqual(['A']);
    expect(await events.eventDelivery.count({ where: { consumer: 'ops' } })).toBe(1);
    expect(await own.eventDelivery.count()).toBe(0);
});

const eventsDb = async () => (await events.domainEvent.findMany({})).map((r: { id: string }) => r.id);
