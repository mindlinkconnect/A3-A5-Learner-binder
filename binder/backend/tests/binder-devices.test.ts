import { beforeEach, describe, expect, it, vi } from 'vitest';

const org = { companyId: 'c1' as string | null, branchId: null, userId: null };
let devices: any[] = [];
const revoked: any[] = [];
vi.mock('@tracker/platform/core/org/context.js', async (load) => ({ ...(await load() as object), getOrgContext: () => org }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/core/auth/security.js', () => ({ revokeSessions: vi.fn(async (u: string, o: any) => { revoked.push([u, o]); return 1; }) }));
vi.mock('@tracker/platform/lib/graphql-context.js', () => ({ sessionClaims: (t: string) => (t === 'tok' ? { id: 'u1', sid: 's1' } : null) }));
// Prisma-ish where: { k: v }, { k: null } (unset counts as null), { k: { not: v } }.
const eq = (a: unknown, b: unknown) => (b === null ? a == null : a === b);
const match = (d: any, w: any) => Object.entries(w ?? {}).every(([k, v]: [string, any]) => (v && typeof v === 'object' && 'not' in v ? !eq(d[k], v.not) : eq(d[k], v)));
vi.mock('@tracker/platform/lib/prisma.js', () => {
    const binderDevice = {
        findFirst: vi.fn(async ({ where }: any) => devices.find((d) => match(d, where)) ?? null),
        findUnique: vi.fn(async ({ where }: any) => devices.find((d) => d.id === where.id) ?? null),
        findMany: vi.fn(async ({ where }: any) => devices.filter((d) => match(d, where))),
        create: vi.fn(async ({ data }: any) => { const d = { id: `d${devices.length + 1}`, ...data }; devices.push(d); return d; }),
        update: vi.fn(async ({ where, data }: any) => Object.assign(devices.find((d) => d.id === where.id), data)),
        updateMany: vi.fn(async ({ where, data }: any) => { const m = devices.filter((d) => match(d, where)); m.forEach((d) => Object.assign(d, data)); return { count: m.length }; }),
    };
    const db: any = { binderDevice, user: { findMany: vi.fn(async () => []) } };
    db.$transaction = async (f: any) => f(db);
    return { default: db };
});

const { registerDevice, wipeDevice, listDevices, deviceCheckRoute, pushToUser, PUSH_TEXT } = await import('../src/modules/binder/devices.js');
const ctx = (id: string, rank = 60) => ({ user: { id, permission: { hierarchy_rank: rank } }, req: { headers: { authorization: 'Bearer tok' } }, res: {} });
const PUSH = 'ExponentPushToken[abcdefghijklmnop]';
const res = () => { const r: any = { code: 200 }; r.status = (c: number) => { r.code = c; return r; }; r.json = (b: unknown) => { r.body = b; return r; }; return r; };

describe('binder devices', () => {
    beforeEach(() => { devices = []; revoked.length = 0; org.companyId = 'c1'; });

    it('registers a new device once, then knows it by its secret', async () => {
        const a = await registerDevice(ctx('u1'), { name: 'Room 4 tablet', platform: 'android', push_token: PUSH });
        expect(a).toMatchObject({ id: 'd1', wipe: false });
        expect(a.secret).toBeTruthy();
        expect(devices[0]).toMatchObject({ user_id: 'u1', session_id: 's1', push_token: PUSH });
        expect(devices[0].secret_hash).not.toBe(a.secret);
        // Another teacher signs in on the same tablet: same device, new person.
        await expect(registerDevice(ctx('u2'), { id: a.id, secret: a.secret, name: 'Room 4 tablet', platform: 'android' })).resolves.toEqual({ id: 'd1', wipe: false });
        expect(devices).toHaveLength(1);
        expect(devices[0].user_id).toBe('u2');
        // A wrong secret doesn't take the device over: it gets a new one.
        await registerDevice(ctx('u3'), { id: a.id, secret: 'guess', name: 'x', platform: 'ios' });
        expect(devices).toHaveLength(2);
        expect(devices[0].user_id).toBe('u2');
    });

    it('refuses a push token that is not one', async () => {
        await expect(registerDevice(ctx('u1'), { name: 't', platform: 'ios', push_token: 'https://evil' })).rejects.toThrow("isn't a push token");
    });

    it('lets the owner or an administrator wipe, revokes the session, and the device then learns it must wipe', async () => {
        const a = await registerDevice(ctx('u1'), { name: 'Tablet', platform: 'android', push_token: PUSH });
        await expect(wipeDevice(ctx('u2'), a.id)).rejects.toThrow('Device not found');
        await wipeDevice(ctx('admin', 90), a.id);
        expect(revoked).toEqual([['u1', { only: 's1' }]]);
        expect(devices[0].push_token).toBeNull();
        const r = res();
        await deviceCheckRoute({ body: { id: a.id, secret: a.secret } } as any, r);
        expect(r.body).toEqual({ wipe: true });
        const bad = res();
        await deviceCheckRoute({ body: { id: a.id, secret: 'nope' } } as any, bad);
        expect(bad.code).toBe(404);
        // A wiped device can't be signed in on again through its old id.
        await expect(registerDevice(ctx('u1'), { id: a.id, secret: a.secret, name: 'Tablet', platform: 'android' })).resolves.toEqual({ id: a.id, wipe: true });
    });

    it('shows people their own devices, and administrators the school\'s', async () => {
        await registerDevice(ctx('u1'), { name: 'A', platform: 'ios' });
        await registerDevice(ctx('u2'), { name: 'B', platform: 'ios' });
        expect((await listDevices(ctx('u1'))).map((d: any) => d.name)).toEqual(['A']);
        expect(await listDevices(ctx('admin', 90))).toHaveLength(2);
    });

    it('pushes only the fixed wording', async () => {
        await registerDevice(ctx('u1'), { name: 'A', platform: 'ios', push_token: PUSH });
        const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
        await pushToUser('u1');
        const sent = JSON.parse(String(fetch.mock.calls[0][1]!.body));
        expect(sent).toEqual([{ to: PUSH, ...PUSH_TEXT, sound: 'default', priority: 'high' }]);
        fetch.mockRestore();
    });
});
