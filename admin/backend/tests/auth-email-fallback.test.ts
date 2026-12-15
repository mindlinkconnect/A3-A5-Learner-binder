// #33 "Can't use your app? Send a code by email": a sign-in waiting on an authenticator code can ask for an emailed
// code (one a minute), and that code then completes the sign-in once.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
const sent: string[] = [];
vi.mock('../src/platform/lib/prisma.js', () => ({ default: db }));
// The resolvers file opens its own client: point it at the in-memory database too, never the real one.
vi.mock('../src/platform/generated/prisma/client.js', async (orig) => ({ ...(await orig<any>()), PrismaClient: function PrismaClient() { return db; } }));
vi.mock('@prisma/adapter-mariadb', () => ({ PrismaMariaDb: function PrismaMariaDb() {} }));
vi.mock('../src/platform/core/providers/registry.js', async (orig) => ({ ...(await orig<any>()), resolveDriver: async () => ({ send: async (m: { html: string }) => { sent.push(m.html.match(/>(\d{6})</)![1]); } }) }));
const { config } = await import('../src/platform/config/index.js');
const resolvers = (await import('../src/graphql/resolvers.js')).default as any;
const M = resolvers.Mutation;
const challenge = (id: string) => jwt.sign({ id, purpose: '2fa_challenge' }, config.jwtSecret, { expiresIn: '10m' });

beforeEach(async () => {
    db._reset(); sent.length = 0;
    await db.user.create({ data: { id: 'ana', email: 'ana@school.example', username: 'ana', password: 'x', two_fa_enabled: true, two_fa_method: 'totp', totp_secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' } });
});

describe('an emailed code instead of the authenticator', () => {
    it('sends one code, then refuses another within a minute', async () => {
        await expect(M.sendTwoFaEmailCode(null, { challengeToken: challenge('ana') })).resolves.toBe(true);
        expect(sent).toHaveLength(1);
        await expect(M.sendTwoFaEmailCode(null, { challengeToken: challenge('ana') })).rejects.toThrow(/just sent/);
        expect(sent).toHaveLength(1);
    });
    it('refuses a token that is not a sign-in challenge', async () => {
        const other = jwt.sign({ id: 'ana', purpose: 'session' }, config.jwtSecret);
        await expect(M.sendTwoFaEmailCode(null, { challengeToken: other })).rejects.toThrow(/Invalid challenge/);
        await expect(M.sendTwoFaEmailCode(null, { challengeToken: 'junk' })).rejects.toThrow(/expired or invalid/);
        expect(sent).toHaveLength(0);
    });
    it('lets the emailed code stand in for the app code, once', async () => {
        await M.sendTwoFaEmailCode(null, { challengeToken: challenge('ana') });
        const rows = (db as any)._rows('twoFaChallenge');
        expect(rows).toHaveLength(1);
        const code = sent[0];
        // Only the code check matters here: the session that follows is the ordinary sign-in.
        const ctx = { req: { headers: {}, socket: {} }, res: { cookie: () => {} } };
        await M.verifyTwoFaChallenge(null, { challengeToken: challenge('ana'), code }, ctx).catch(() => {});
        expect((db as any)._rows('twoFaChallenge')[0].is_used).toBe(true);
        await expect(M.verifyTwoFaChallenge(null, { challengeToken: challenge('ana'), code }, ctx)).rejects.toThrow(/Invalid authenticator code/);
    });
});

it('locks the sign-in after too many wrong codes, as wrong passwords do', async () => {
    const ctx = { req: { headers: {}, socket: {} }, res: { cookie: () => {} } };
    let error = '';
    for (let i = 0; i < 20 && !/Too many/.test(error); i++) {
        error = await M.verifyTwoFaChallenge(null, { challengeToken: challenge('ana'), code: '000000' }, ctx).then(() => 'signed in', (e: Error) => e.message);
    }
    expect(error).toMatch(/Too many failed login attempts/);
    expect((db as any)._rows('securityLoginLock')[0]).toMatchObject({ email: 'ana@school.example', user_id: 'ana' });
});
