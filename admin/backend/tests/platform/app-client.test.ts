// An app on its own database hands the shared code its own Prisma client at start (startService's `prisma`): from then
// on lib/prisma.ts's client is that one, with the same write watcher, so sign-in checks, audit and copies use the
// app's database instead of the full schema's.
import { afterEach, expect, it } from 'vitest';
import prisma, { unwatched, useAppClient, watchWrites } from '../../src/platform/lib/prisma.js';

/** A stand-in client: one model, and $extends running each query through the extension, as Prisma does. */
function fakeClient(rows: Record<string, unknown>[]) {
    const user = {
        findMany: async () => rows,
        create: async ({ data }: any) => { rows.push(data); return data; },
    };
    const client: any = {
        user,
        $queryRaw: async function (this: any) { return this === client ? 'bound' : 'unbound'; },
        $extends(ext: any) {
            const op = ext.query.$allModels.$allOperations;
            const wrap = (operation: string, fn: (args: any) => Promise<any>) => (args: any) => op({ model: 'User', operation, args, query: fn });
            return { ...client, user: { findMany: wrap('findMany', user.findMany), create: wrap('create', user.create) } };
        },
    };
    return client;
}

afterEach(() => { watchWrites(null); });

it("forwards the shared code's queries to the app's own client once it is set", async () => {
    useAppClient(fakeClient([{ id: 'u1' }]));
    expect(await (prisma as any).user.findMany()).toEqual([{ id: 'u1' }]);
    expect(await (unwatched as any).user.findMany()).toEqual([{ id: 'u1' }]);
});

it("keeps the write watcher on the app's client", async () => {
    const rows: any[] = [];
    useAppClient(fakeClient(rows));
    const seen: string[] = [];
    watchWrites(async (model, operation, _args, run) => { seen.push(`${model}.${operation}`); return run(); });
    await (prisma as any).user.create({ data: { id: 'u2' } });
    await (prisma as any).user.findMany();
    expect(seen).toEqual(['User.create']);
    expect(rows).toEqual([{ id: 'u2' }]);
});

it("calls the client's own methods on the client, not on the stand-in", async () => {
    useAppClient(fakeClient([]));
    expect(await (unwatched as any).$queryRaw()).toBe('bound');
});

// erpDb (core/tenancy/prisma-tenant.ts) scopes queries by company; built at import, it must still reach the client
// handed over later, else an app on its own database would query the full schema's client for its own tables.
it("scopes queries on the app's own client, handed over after erpDb was built", async () => {
    const { erpDb } = await import('../../src/platform/core/tenancy/prisma-tenant.js');
    useAppClient(fakeClient([{ id: 'from-app' }]));
    expect(await (erpDb as any).user.findMany()).toEqual([{ id: 'from-app' }]);
    useAppClient(fakeClient([{ id: 'from-next' }]));
    expect(await (erpDb as any).user.findMany()).toEqual([{ id: 'from-next' }]);
});
