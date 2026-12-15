// Read-only copies of another app's rows (docs/DATABASE-SPLIT-PLAN.md, step 0b): the owner announces which rows
// changed, the copying app asks it for them as they are now, over the service-key endpoint
import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const admin = memoryPrisma();
const office = memoryPrisma();
// The module's prisma is whichever app's database is "current"; writes go through the watcher, as in lib/prisma.ts
let current: any = admin;
let watcher: any = null;
const WRITES = new Set(['create', 'createMany', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany']);
const watched = new Proxy({}, {
    get: (_, model: string) => {
        const d = current[model];
        if (!d || typeof d !== 'object') return d;
        return new Proxy(d, { get: (__, op: string) => (WRITES.has(op) && watcher ? (a: any) => watcher(model[0].toUpperCase() + model.slice(1), op, a, () => d[op](a)) : d[op]) });
    },
});
vi.mock('../../src/platform/lib/prisma.js', () => ({ default: watched, unwatched: new Proxy({}, { get: (_, m: string) => current[m] }), watchWrites: (w: any) => { watcher = w; } }));
const { announceChanges, ownedRows, refreshCopy, rebuildCopy, replicaRoute, keepCopies, copyNow, startCopies, COPIES } = await import('../../src/platform/core/replica/index.js');
const { eventBus } = await import('../../src/platform/core/events/bus.js');

const published: any[] = [];
vi.spyOn(eventBus, 'publish').mockImplementation(async (input: any) => { published.push(input.payload); return {} as any; });
// The copying app reaches the owner over HTTP; here, straight to ownedRows against Admin's database
(globalThis as any).__realFetch = globalThis.fetch;
// afterPage: runs once after the owner serves a page of a rebuild, as if a write landed in the middle of it
let afterPage: (() => Promise<void>) | null = null;
// ownerDown: the owner isn't listening yet (apps start in any order)
let ownerDown = false;
vi.stubGlobal('fetch', async (_url: string, init: any) => {
    if (ownerDown) throw new TypeError('fetch failed');
    const before = current;
    current = admin;
    const ask = JSON.parse(init.body);
    // The owner is the host asked (http://<app>:port); its rows live in Admin's database here
    try { return new Response(JSON.stringify({ rows: await ownedRows(new URL(_url).hostname, ask) })); } finally {
        current = before;
        if (!ask.keys && afterPage) { const run = afterPage; afterPage = null; await run(); }
    }
});
process.env.ADMIN_INTERNAL_URL = 'http://admin:4001';
process.env.FINANCE_INTERNAL_URL = 'http://finance:4004';
process.env.OPS_INTERNAL_URL = 'http://ops:4005';
process.env.SERVICE_TOKEN = 'k'.repeat(32);
beforeEach(() => { published.length = 0; current = admin; });

it('announces each write to a shared table with the rows it touched, and skips last-seen touches', async () => {
    announceChanges('admin');
    const u = await watched.user.create({ data: { email: 'a@x.ph', password: 'hash', totp_secret: 's' } });
    const s = await watched.securityLogin.create({ data: { user_id: u.id } });
    await watched.securityLogin.update({ where: { id: s.id }, data: { last_seen_at: new Date() } });
    await watched.securityLogin.updateMany({ where: { user_id: u.id }, data: { revoked_at: new Date() } });
    await watched.userGroupRole.createMany({ data: [{ user_id: u.id, group_id: 'g1' }] });
    await watched.domainEvent.create({ data: { type: 'x', payload: {} } }); // not a shared table
    expect(published).toEqual([
        { model: 'User', keys: [{ id: u.id }] },
        { model: 'SecurityLogin', keys: [{ id: s.id }] },
        { model: 'SecurityLogin', keys: [{ id: s.id }] },
        { model: 'UserGroupRole', keys: [{ user_id: u.id, group_id: 'g1' }] },
    ]);
    watcher = null;
});

it('serves its rows without secrets, by key or a page at a time, and only tables it owns', async () => {
    const u = await admin.user.create({ data: { email: 'b@x.ph', password: 'hash', totp_secret: 's', session_token: 't' } });
    const [row] = await ownedRows('admin', { model: 'User', keys: [{ id: u.id }] });
    expect(row.email).toBe('b@x.ph');
    expect(row).not.toHaveProperty('password');
    expect(row).not.toHaveProperty('totp_secret');
    expect(row).not.toHaveProperty('session_token');
    // A filter in place of a key matches nothing
    expect(await ownedRows('admin', { model: 'User', keys: [{ id: { not: '' } as any }] })).toEqual([]);
    const all = await admin.user.findMany({ orderBy: { id: 'asc' } });
    const page = await ownedRows('admin', { model: 'User', after: { id: all[0].id } });
    expect(page.map((r: any) => r.id)).toEqual(all.slice(1).map((r: any) => r.id));
    await expect(ownedRows('office', { model: 'User', keys: [] })).rejects.toThrow(/isn't a table office shares/);
    await expect(ownedRows('admin', { model: 'Account', keys: [] })).rejects.toThrow(/isn't a table/);
});

it("keeps the copy in line with the owner: saves what it has, deletes what's gone", async () => {
    const c = await admin.company.create({ data: { name: 'Acme', settings: null } });
    const g = await admin.userGroupRole.create({ data: { user_id: 'u9', group_id: 'g9' } });
    current = office;
    await refreshCopy('Company', [{ id: c.id }]);
    await refreshCopy('UserGroupRole', [{ user_id: 'u9', group_id: 'g9' }]);
    expect((await office.company.findUnique({ where: { id: c.id } }))?.name).toBe('Acme');
    expect(await office.userGroupRole.count()).toBe(1);

    await admin.company.update({ where: { id: c.id }, data: { name: 'Acme Inc' } });
    await admin.userGroupRole.delete({ where: { user_id_group_id: { user_id: g.user_id, group_id: g.group_id } } });
    await refreshCopy('Company', [{ id: c.id }]);
    await refreshCopy('UserGroupRole', [{ user_id: 'u9', group_id: 'g9' }]);
    expect((await office.company.findUnique({ where: { id: c.id } }))?.name).toBe('Acme Inc');
    expect(await office.userGroupRole.count()).toBe(0);

    // A whole rebuild drops what the owner no longer has
    await office.company.create({ data: { name: 'Stale' } });
    const r = await rebuildCopy('Company');
    expect(r.removed).toBe(1);
    expect((await office.company.findMany({})).map((x: any) => x.name).sort()).toEqual((await admin.company.findMany({})).map((x: any) => x.name).sort());
});

it('writes a copy with foreign key checks off, inside one transaction: rows can arrive in any order', async () => {
    const c = await admin.company.create({ data: { name: 'Linked', settings: null } });
    current = office;
    const sql: string[] = [];
    const raw = vi.spyOn(office, '$executeRaw').mockImplementation(async (strings: any) => { sql.push(strings.join('?')); return 0; });
    const tx = vi.spyOn(office, '$transaction');
    try {
        await refreshCopy('Company', [{ id: c.id }]);
        await rebuildCopy('Company');
    } finally { raw.mockRestore(); }
    expect(tx).toHaveBeenCalled();
    expect(sql.filter((q) => /FOREIGN_KEY_CHECKS = 0/.test(q)).length).toBeGreaterThanOrEqual(2);
    expect(sql.filter((q) => /FOREIGN_KEY_CHECKS = 1/.test(q)).length).toBe(sql.filter((q) => /FOREIGN_KEY_CHECKS = 0/.test(q)).length);
    tx.mockRestore();
});

it('keeps a row written to the copy during a rebuild, which the pages it read could not have', async () => {
    current = office;
    afterPage = async () => {
        // Made at the owner after its page was read, and already in the copy (copyNow, or its event)
        const late = await admin.company.create({ data: { name: 'Late' } });
        await office.company.create({ data: { id: late.id, name: 'Late' } });
    };
    const r = await rebuildCopy('Company');
    expect(await office.company.findFirst({ where: { name: 'Late' } })).not.toBeNull();
    expect(r.removed).toBe(0);
});

it('keeps a copy only in the apps it goes to', () => {
    expect(keepCopies('mcp')).toContain('CustomerServiceSettings');
    expect(keepCopies('office')).not.toContain('CustomerServiceSettings');
    expect(keepCopies('office')).toContain('User');
    // Admin copies nothing: every app has its own database, and admin's checklist asks the owners. Ops's masters, in finance
    expect(keepCopies('admin')).toEqual([]);
    expect(keepCopies('finance')).toEqual(expect.arrayContaining(['Product', 'Customer', 'Supplier', 'User']));
    expect(keepCopies('finance')).not.toContain('Account');
    expect(keepCopies('office')).not.toContain('Account');
    expect(keepCopies('office')).not.toContain('Product');
});

it("announces only the app's own tables, and never a copy write", async () => {
    // Office writing its copy of admin's users (its own database) is not news to anyone
    announceChanges('office');
    current = office;
    await watched.user.create({ data: { email: 'o@x.ph', username: 'o' } });
    const u = await admin.user.create({ data: { email: 'copied@x.ph', username: 'copied' } });
    const tx = vi.spyOn(office, '$transaction').mockImplementation(async (fn: any) => fn(watched));
    try { await refreshCopy('User', [{ id: u.id }]); } finally { tx.mockRestore(); }
    expect(published).toEqual([]);
    watcher = null;
});

it('copies a row at once on an own database, and does nothing on the shared one', async () => {
    const u = await admin.user.create({ data: { email: 'now@example.com', username: 'now', first_name: 'N', last_name: 'Ow' } });
    current = office;
    await copyNow('User', [{ id: u.id }]);
    expect(await office.user.findUnique({ where: { id: u.id } })).toBeNull();
    process.env.OWN_DATABASE = 'on';
    try { await copyNow('User', [{ id: u.id }]); } finally { delete process.env.OWN_DATABASE; }
    expect((await office.user.findUnique({ where: { id: u.id } }))?.email).toBe('now@example.com');
});

it('answers the endpoint only with the service key', async () => {
    const app = express().use(replicaRoute('admin'));
    const server = app.listen(0);
    afterAll(() => server.close());
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/internal/replica`;
    const call = (token?: string) => (globalThis as any).__realFetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { 'x-service-token': token } : {}) }, body: JSON.stringify({ model: 'Company', keys: [] }) });
    expect((await call()).status).toBe(401);
    expect((await call('wrong')).status).toBe(401);
    const ok = await call('k'.repeat(32));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ rows: [] });
});

it('replaces a copied row the owner re-created under a new id, with the same unique key', async () => {
    const b = await admin.branch.create({ data: { company_id: 'co-u', code: 'MAIN', name: 'Main' } });
    current = office;
    await refreshCopy('Branch', [{ id: b.id }]);
    // The owner deletes and re-creates it; the copy missed the delete (say, an event lost while it was down)
    await admin.branch.delete({ where: { id: b.id } });
    const again = await admin.branch.create({ data: { company_id: 'co-u', code: 'MAIN', name: 'Main again' } });
    await refreshCopy('Branch', [{ id: again.id }]);
    expect(office._rows('branch').filter((r: any) => r.company_id === 'co-u').map((r: any) => [r.id, r.name])).toEqual([[again.id, 'Main again']]);
    await expect(rebuildCopy('Branch')).resolves.toMatchObject({ removed: 0 });
});

it("declares every copied table's unique keys, so a stale row can't block its replacement", async () => {
    const fs = await import('node:fs');
    // Admin's tables, and the other apps' (their schemas, as admin's tests have them)
    const dirs = ['../../prisma/schema/', '../fixtures/app-tables/'].map((d) => new URL(d, import.meta.url));
    const schema = dirs.flatMap((dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.prisma')).map((f) => fs.readFileSync(new URL(f, dir), 'utf8'))).join('\n');
    for (const [model, spec] of Object.entries(COPIES)) {
        const body = new RegExp(`model ${model} \\{([\\s\\S]*?)\\n\\}`).exec(schema)?.[1] ?? '';
        const uniques = [...body.matchAll(/@@unique\(\[([^\]]+)\]/g)].map((m) => m[1].split(',').map((s) => s.trim()))
            .concat([...body.matchAll(/^\s+(\w+)\s+\S+.*@unique\b/gm)].map((m) => [m[1]]));
        expect([model, spec.unique ?? []]).toEqual([model, uniques]);
    }
});

it('fills a copy whose owner was not up yet, once it is', async () => {
    vi.useFakeTimers();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
        await admin.user.create({ data: { email: 'late@x.ph', password: 'hash' } });
        current = office;
        for (const u of office._rows('user').slice()) await office.user.delete({ where: { id: u.id } });
        ownerDown = true;
        startCopies('office');
        await vi.advanceTimersByTimeAsync(1_000);
        expect(office._rows('user')).toHaveLength(0);
        expect(errors).toHaveBeenCalledWith(expect.stringMatching(/filling User: fetch failed \(trying again in 30 s\)/));
        ownerDown = false;
        // Before the retry one row arrives by its event: the copy isn't empty, but it isn't filled either
        const early = await admin.user.create({ data: { email: 'early@x.ph', password: 'hash' } });
        await refreshCopy('User', [{ id: early.id }]);
        expect(office._rows('user')).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(30_000);
        expect(office._rows('user').map((u: any) => u.email)).toContain('late@x.ph');
    } finally {
        ownerDown = false; vi.useRealTimers(); vi.restoreAllMocks();
        vi.spyOn(eventBus, 'publish').mockImplementation(async (input: any) => { published.push(input.payload); return {} as any; });
    }
});
