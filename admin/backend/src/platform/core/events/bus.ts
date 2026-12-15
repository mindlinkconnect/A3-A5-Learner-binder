import { EventEmitter } from 'node:events';
import prisma from '../../lib/prisma.js';
import { eventsDb, eventsDbSeparate } from '../../lib/events-db.js';
import { getOrgContext, runWithOrgContext } from '../org/context.js';
export interface DomainEvent {
    id: string;
    type: string;
    payload: Record<string, unknown>;
    actorId: string | null;
    /** ERP code's name for the company the event happened in (the company is the tenant). */
    tenantId: string | null;
    createdAt: Date;
}
export interface PublishInput {
    type: string;
    payload: Record<string, unknown>;
    actorId?: string | null;
    /** Defaults to the active company. */
    tenantId?: string | null;
}
type TxClient = Pick<typeof prisma, 'domainEvent'>;
/** How far back a relay looks for events it hasn't handled: a server down longer than this misses the older ones. */
const RELAY_WINDOW_MS = 24 * 3_600_000;
class DomainEventBus {
    private emitter = new EventEmitter();
    /** Set when each app runs as its own server: events then reach handlers only through the table (startRelay). */
    private relay: { consumer: string; since: Date } | null = null;
    constructor() {
        this.emitter.setMaxListeners(100);
    }
    on(type: string, handler: (event: DomainEvent) => void | Promise<void>): void {
        this.emitter.on(type, (event: DomainEvent) => {
            Promise.resolve(handler(event)).catch((err) =>
                console.error(`[events] handler for "${type}" failed on event ${event.id}:`, err)
            );
        });
    }
    async publish(input: PublishInput, tx?: TxClient): Promise<DomainEvent> {
        const org = getOrgContext();
        const db = tx ?? prisma;
        const row = await db.domainEvent.create({
            data: {
                type: input.type,
                payload: input.payload as any,
                actor_id: input.actorId !== undefined ? input.actorId : org.userId,
                tenant_id: input.tenantId !== undefined ? input.tenantId : org.companyId,
            },
        });
        const event: DomainEvent = {
            id: row.id,
            type: row.type,
            payload: input.payload,
            actorId: row.actor_id,
            tenantId: input.tenantId !== undefined ? input.tenantId : org.companyId,
            createdAt: row.created_at,
        };
        if (!this.relay) setImmediate(() => {
            this.emitter.emit(event.type, event);
            this.emitter.emit('*', event);
        });
        return event;
    }
    /**
     * Each app as its own server (docs/SERVICES-PLAN.md): an event published in one app's server reaches the handlers
     * of every app through the domain_events table. `consumer` is this app; each of its events is handled once, however
     * many copies of its server run. Events from before this app first relayed were the combined server's.
     */
    async startRelay(consumer: string, everyMs = 1000) {
        if (this.relay) return;
        const row = await eventsDb.eventConsumer.upsert({ where: { name: consumer }, create: { name: consumer }, update: {} });
        this.relay = { consumer, since: row.since };
        let busy = false;
        setInterval(() => {
            if (busy) return;
            busy = true;
            (eventsDbSeparate ? this.forwardOnce() : Promise.resolve(0)).then(() => this.relayOnce()).catch((e) => console.error('[events] relay:', e?.message ?? e)).finally(() => { busy = false; });
        }, everyMs).unref();
    }
    /**
     * With a separate events database (lib/events-db.ts): copies this app's own events, written to its own database
     * with the change that caused them, to the events database, and marks them sent; returns how many. A copy that
     * stopped halfway is safe to repeat: events already there are skipped.
     */
    async forwardOnce(): Promise<number> {
        const rows = await prisma.domainEvent.findMany({
            where: { published_at: null, created_at: { gte: new Date(Date.now() - RELAY_WINDOW_MS) } },
            orderBy: { created_at: 'asc' },
            take: 200,
        });
        if (!rows.length) return 0;
        await eventsDb.domainEvent.createMany({
            data: rows.map((r) => ({ id: r.id, type: r.type, payload: r.payload as any, actor_id: r.actor_id, tenant_id: r.tenant_id, created_at: r.created_at })),
            skipDuplicates: true,
        });
        await prisma.domainEvent.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { published_at: new Date() } });
        return rows.length;
    }
    /** Takes and handles this app's events not yet handled here; returns how many. */
    async relayOnce(): Promise<number> {
        if (!this.relay) return 0;
        const { consumer, since } = this.relay;
        const types = this.emitter.eventNames().filter((n): n is string => typeof n === 'string' && n !== '*');
        if (!types.length) return 0;
        const floor = new Date(Math.max(+since, Date.now() - RELAY_WINDOW_MS));
        const rows = await eventsDb.domainEvent.findMany({
            where: { type: { in: types }, created_at: { gte: floor }, deliveries: { none: { consumer } } },
            orderBy: { created_at: 'asc' },
            take: 200,
        });
        let handled = 0;
        for (const row of rows) {
            // The row is the claim: another copy of this app's server that took it first wins.
            try { await eventsDb.eventDelivery.create({ data: { consumer, event_id: row.id } }); } catch { continue; }
            const event: DomainEvent = { id: row.id, type: row.type, payload: row.payload as Record<string, unknown>, actorId: row.actor_id, tenantId: row.tenant_id, createdAt: row.created_at };
            // Handlers run in the company the event happened in, as they did inside the publishing request.
            runWithOrgContext({ companyId: row.tenant_id, branchId: null, userId: row.actor_id }, () => {
                this.emitter.emit(event.type, event);
                this.emitter.emit('*', event);
            });
            handled++;
        }
        return handled;
    }
}
export const eventBus = new DomainEventBus();