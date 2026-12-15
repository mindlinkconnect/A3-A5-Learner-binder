// #58 Move to a new authenticator: the old app keeps working until the new one's code is confirmed, both steps need a
// fresh password check, and a move can't be finished by anyone else or after it expires.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { generateSync } from 'otplib';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
vi.mock('../src/platform/lib/prisma.js', () => ({ default: db }));
// The resolvers file opens its own client: point it at the in-memory database too, never the real one.
vi.mock('../src/platform/generated/prisma/client.js', async (orig) => ({ ...(await orig<any>()), PrismaClient: function PrismaClient() { return db; } }));
vi.mock('@prisma/adapter-mariadb', () => ({ PrismaMariaDb: function PrismaMariaDb() {} }));
let steppedUp = true;
vi.mock('../src/platform/core/auth/security.js', async (orig) => ({ ...(await orig<any>()), requireStepUp: async () => { if (!steppedUp) throw new Error('STEP_UP_REQUIRED'); }, sendSecurityAlert: async () => {} }));
const { config } = await import('../src/platform/config/index.js');
const M = ((await import('../src/graphql/resolvers.js')).default as any).Mutation;
const OLD = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const ana = { id: 'ana', email: 'ana@school.example', two_fa_enabled: true, two_fa_method: 'totp' };
const ctx = { user: ana, sessionId: 's1', req: { headers: {}, socket: {} } };
const secretOf = async () => (db as any)._rows('user')[0].totp_secret;

beforeEach(async () => {
    db._reset(); steppedUp = true;
    await db.user.create({ data: { ...ana, username: 'ana', password: 'x', totp_secret: OLD, totp_verified: true } });
});

describe('moving to a new authenticator', () => {
    it('keeps the old key until the new app proves it has the new one', async () => {
        const { secret, pending, qrCodeDataUrl } = await M.startAuthenticatorMove(null, {}, ctx);
        expect(qrCodeDataUrl).toMatch(/^data:image\/png/);
        expect(await secretOf()).toBe(OLD);
        await expect(M.finishAuthenticatorMove(null, { pending, code: generateSync({ secret: OLD }) }, ctx)).rejects.toThrow(/not from the new app/);
        expect(await secretOf()).toBe(OLD);
        await expect(M.finishAuthenticatorMove(null, { pending, code: generateSync({ secret }) }, ctx)).resolves.toBe(true);
        expect(await secretOf()).toBe(secret);
    });
    it('needs a fresh password check for both steps', async () => {
        steppedUp = false;
        await expect(M.startAuthenticatorMove(null, {}, ctx)).rejects.toThrow('STEP_UP_REQUIRED');
        steppedUp = true;
        const { secret, pending } = await M.startAuthenticatorMove(null, {}, ctx);
        steppedUp = false;
        await expect(M.finishAuthenticatorMove(null, { pending, code: generateSync({ secret }) }, ctx)).rejects.toThrow('STEP_UP_REQUIRED');
        expect(await secretOf()).toBe(OLD);
    });
    it("can't be finished by another account, with a forged move, or for email 2-step", async () => {
        const { secret, pending } = await M.startAuthenticatorMove(null, {}, ctx);
        await expect(M.finishAuthenticatorMove(null, { pending, code: generateSync({ secret }) }, { ...ctx, user: { ...ana, id: 'ben' } })).rejects.toThrow(/expired/);
        const forged = jwt.sign({ id: 'ana', purpose: 'totp_move', secret: 'X'.repeat(32) }, 'not-the-key');
        await expect(M.finishAuthenticatorMove(null, { pending: forged, code: '123456' }, ctx)).rejects.toThrow(/expired/);
        await expect(M.startAuthenticatorMove(null, {}, { ...ctx, user: { ...ana, two_fa_method: 'email' } })).rejects.toThrow(/authenticator app/);
        expect(await secretOf()).toBe(OLD);
        void config;
    });
});
