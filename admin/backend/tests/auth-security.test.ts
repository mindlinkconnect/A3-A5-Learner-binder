import { beforeEach, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
vi.mock('../src/platform/lib/prisma.js', () => ({ default: db }));

const { config } = await import('../src/platform/config/index.js');
const { sessionClaims } = await import('../src/platform/lib/graphql-context.js');
const sec = await import('../src/platform/core/auth/security.js');
const { assertTwoFaSetUp } = await import('../src/platform/core/org/page-guard.js');

const req = { ip: '10.0.0.7', headers: { 'user-agent': 'Tablet Safari' }, socket: {} } as any;
const live = async (token: string) => sec.liveSession(sessionClaims(token));

beforeEach(async () => {
    await db.securityLogin.deleteMany({});
    await db.twoFaBackupCode.deleteMany({});
    await db.securityPasswordHistory.deleteMany({});
    await db.userTrustedIp.deleteMany({});
});

it('makes every sign-in a session that one device, the other devices, or expiry can end', async () => {
    const phone = await sec.issueSession('u1', req, { chatRole: 'agent' });
    const tablet = await sec.issueSession('u1', req);
    const claims = sessionClaims(phone)!;
    expect(claims.sid).toBeTruthy();
    expect((jwt.decode(phone) as any).chatRole).toBe('agent');
    const row = await db.securityLogin.findUnique({ where: { id: claims.sid! } });
    expect(row).toMatchObject({ user_id: 'u1', ip_address: '10.0.0.7', user_agent: 'Tablet Safari' });
    expect(await live(phone)).not.toBeNull();

    // "Sign out of all other devices" from the phone keeps the phone.
    expect(await sec.revokeSessions('u1', { except: claims.sid })).toBe(1);
    expect(await live(phone)).not.toBeNull();
    expect(await live(tablet)).toBeNull();

    // Sign out this device.
    expect(await sec.revokeSessions('u1', { only: claims.sid })).toBe(1);
    expect(await live(phone)).toBeNull();

    const later = await sec.issueSession('u1', req);
    await db.securityLogin.updateMany({ where: { id: sessionClaims(later)!.sid }, data: { expires_at: new Date(Date.now() - 1000) } });
    expect(await live(later)).toBeNull();
});

it('refuses tokens without a session, and a session borrowed by another user', async () => {
    expect(await live(jwt.sign({ id: 'u1' }, config.jwtSecret, { expiresIn: '1h' }))).toBeNull();
    const token = await sec.issueSession('u1', req);
    const forged = jwt.sign({ id: 'u2', sid: sessionClaims(token)!.sid }, config.jwtSecret, { expiresIn: '1h' });
    expect(await live(forged)).toBeNull();
    expect(await sec.liveSession(null)).toBeNull();
});

it('requires 2FA from the company rank up, and keeps the company\'s other settings', async () => {
    const company = await db.company.create({ data: { name: 'School', settings: { apps_off: ['pos'] } } });
    const at = (rank: number, on = false) => ({ two_fa_enabled: on, permission: { hierarchy_rank: rank } });
    expect(await sec.mustSetUpTwoFa(at(90), company.id)).toBe(false);

    await sec.setCompanyTwoFaMinRank(company.id, 80);
    expect((await db.company.findUnique({ where: { id: company.id } })).settings).toEqual({ apps_off: ['pos'], require_2fa_min_rank: 80 });
    expect(await sec.mustSetUpTwoFa(at(90), company.id)).toBe(true);
    expect(await sec.mustSetUpTwoFa(at(80), company.id)).toBe(true);
    expect(await sec.mustSetUpTwoFa(at(60), company.id)).toBe(false);
    expect(await sec.mustSetUpTwoFa(at(90, true), company.id)).toBe(false);
    expect(await sec.twoFaRequired(at(90, true), company.id)).toBe(true);
    expect(await sec.mustSetUpTwoFa(at(90), null)).toBe(false);

    await expect(sec.setCompanyTwoFaMinRank(company.id, 101)).rejects.toThrow();
    await sec.setCompanyTwoFaMinRank(company.id, null);
    expect((await db.company.findUnique({ where: { id: company.id } })).settings).toEqual({ apps_off: ['pos'] });
    expect(sec.twoFaMinRank({ require_2fa_min_rank: '80' })).toBeNull();
});

it('lets someone who must set up 2FA reach only their own account until it is on', () => {
    const run = (kind: 'query' | 'mutation', ...fields: string[]) => () => assertTwoFaSetUp(true, kind, fields);
    expect(run('query', 'me', 'myNavigation', 'myAccountSecurity', '__typename')).not.toThrow();
    expect(run('mutation', 'generateTotpSecret', 'confirmTotp', 'setTwoFa', 'logout')).not.toThrow();
    expect(run('query', 'me', 'binderLearners')).toThrow(/two-step/);
    expect(run('query', 'globalSearch')).toThrow(/two-step/);
    expect(run('mutation', 'askErp')).toThrow(/two-step/);
    expect(run('mutation', 'setCompanySecurityPolicy')).toThrow(/two-step/);
    expect(() => assertTwoFaSetUp(false, 'query', ['binderLearners'])).not.toThrow();
});

it('refuses a short, reused, or leaked password, and remembers only the last 5', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => 'ABCDEF:1' })) as any);
    try {
        await expect(sec.assertPasswordAllowed('short')).rejects.toThrow(/at least 10/);
        const bcrypt = (await import('bcryptjs')).default;
        const old = await bcrypt.hash('my-old-password', 4);
        await expect(sec.assertPasswordAllowed('my-brand-new-pass', { userId: 'u1', currentHash: old })).resolves.toBeUndefined();
        await expect(sec.assertPasswordAllowed('my-old-password', { userId: 'u1', currentHash: old })).rejects.toThrow(/last 5/);

        // Once retired into history, the old password stays refused without passing the current hash.
        await sec.recordPasswordHash('u1', old);
        await expect(sec.assertPasswordAllowed('my-old-password', { userId: 'u1' })).rejects.toThrow(/last 5/);
        for (let i = 0; i < 7; i++) await sec.recordPasswordHash('u1', `hash-${i}`);
        expect(await db.securityPasswordHistory.count({ where: { user_id: 'u1' } })).toBe(sec.PASSWORD_HISTORY_KEPT);

        // The HIBP stub answers with the password's own hash suffix, so it counts as leaked.
        const { createHash } = await import('node:crypto');
        const sha1 = createHash('sha1').update('leaked-password-1').digest('hex').toUpperCase();
        (globalThis.fetch as any).mockImplementation(async () => ({ ok: true, text: async () => `${sha1.slice(5)}:42` }));
        await expect(sec.assertPasswordAllowed('leaked-password-1')).rejects.toThrow(/leaks/);
        // HIBP being unreachable never blocks the change.
        (globalThis.fetch as any).mockImplementation(async () => { throw new Error('offline'); });
        await expect(sec.assertPasswordAllowed('leaked-password-1')).resolves.toBeUndefined();
    } finally {
        vi.unstubAllGlobals();
    }
});

it('trusts a device for 30 days, then asks for 2FA again; re-trusting resets the clock', async () => {
    await sec.trustIp('u1', '10.0.0.7');
    expect(await sec.liveTrustedIp('u1', '10.0.0.7')).not.toBeNull();
    expect(await sec.liveTrustedIp('u1', '10.9.9.9')).toBeNull();
    await db.userTrustedIp.updateMany({ where: { user_id: 'u1' }, data: { created_at: new Date(Date.now() - (sec.TRUSTED_DEVICE_DAYS + 1) * 86_400_000) } });
    expect(await sec.liveTrustedIp('u1', '10.0.0.7')).toBeNull();
    await sec.trustIp('u1', '10.0.0.7');
    expect(await sec.liveTrustedIp('u1', '10.0.0.7')).not.toBeNull();
});

it('gives 10 backup codes that each work once, typed in any case, and a new set replaces the old', async () => {
    const codes = await sec.newBackupCodes('u1');
    expect(codes).toHaveLength(sec.BACKUP_CODE_COUNT);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes[0]).toMatch(/^[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}$/);
    expect(sec.looksLikeBackupCode('123456')).toBe(false);

    expect(await sec.useBackupCode('u1', codes[0].toUpperCase().replace(/-/g, ' '))).toBe(true);
    expect(await sec.useBackupCode('u1', codes[0])).toBe(false);
    expect(await sec.useBackupCode('u2', codes[1])).toBe(false);
    expect(await sec.useBackupCode('u1', 'aaaa-bbbb-cccc')).toBe(false);
    expect(await sec.backupCodesLeft('u1')).toBe(9);

    const fresh = await sec.newBackupCodes('u1');
    expect(await sec.useBackupCode('u1', codes[1])).toBe(false);
    expect(await sec.useBackupCode('u1', fresh[0])).toBe(true);
    await sec.clearBackupCodes('u1');
    expect(await sec.backupCodesLeft('u1')).toBe(0);
});
