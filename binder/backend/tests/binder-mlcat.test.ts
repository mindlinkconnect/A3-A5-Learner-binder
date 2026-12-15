import { describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';

vi.mock('@tracker/platform/config/index.js', async (load) => {
    const real: any = await load();
    real.config.storage = { ...real.config.storage, key: crypto.randomBytes(32).toString('base64') };
    return real;
});
let client: any = null;
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: { binderMlcatClient: { findUnique: vi.fn(async ({ where }: any) => (client && where.key_id === client.key_id ? client : null)) } } }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/notification.js', () => ({ sendNotification: vi.fn(async () => {}) }));
const { seal } = await import('@tracker/platform/lib/sealed.js');
const { verifyRequest, parseResult, ageOn, consentOn } = await import('../src/modules/binder/mlcat.js');

const SECRET = 'shared-secret-for-tests';
const body = Buffer.from(JSON.stringify({ external_id: 'r-1', learner_number: 'LN-1004', screened_on: '2026-11-06', domains: { emotional: 'elevated', behavior: 'typical', social: 'elevated', home_safety: 'typical', learning: 'typical' } }));
const sign = (ts: string, b: Buffer = body, secret = SECRET) => crypto.createHmac('sha256', secret).update(`${ts}.`).update(b).digest('hex');
const headers = (ts: string, sig: string, key = 'mlc_test') => ({ 'x-mlcat-key': key, 'x-mlcat-timestamp': ts, 'x-mlcat-signature': sig });

describe('MLCAT intake (S4.7)', () => {
    const now = Date.now(), ts = String(now);
    it('accepts a request signed with the client secret, over the exact bytes, within five minutes', async () => {
        client = { id: 'c1', key_id: 'mlc_test', company_id: 'co', secret: seal(SECRET), allowed_ips: null, revoked_at: null };
        await expect(verifyRequest(headers(ts, sign(ts)), '10.0.0.1', body, now)).resolves.toMatchObject({ id: 'c1' });
    });
    it('refuses a wrong key, a changed body, a wrong secret, an old or future timestamp, and a revoked client', async () => {
        client = { id: 'c1', key_id: 'mlc_test', company_id: 'co', secret: seal(SECRET), allowed_ips: null, revoked_at: null };
        await expect(verifyRequest(headers(ts, sign(ts), 'mlc_other'), '', body, now)).rejects.toThrow('Unknown key');
        await expect(verifyRequest(headers(ts, sign(ts)), '', Buffer.concat([body, Buffer.from(' ')]), now)).rejects.toThrow('Bad signature');
        await expect(verifyRequest(headers(ts, sign(ts, body, 'guess')), '', body, now)).rejects.toThrow('Bad signature');
        const old = String(now - 6 * 60_000), future = String(now + 6 * 60_000);
        await expect(verifyRequest(headers(old, sign(old)), '', body, now)).rejects.toThrow('Stale');
        await expect(verifyRequest(headers(future, sign(future)), '', body, now)).rejects.toThrow('Stale');
        client.revoked_at = new Date();
        await expect(verifyRequest(headers(ts, sign(ts)), '', body, now)).rejects.toThrow('Unknown key');
    });
    it('refuses an address outside the allowlist', async () => {
        client = { id: 'c1', key_id: 'mlc_test', company_id: 'co', secret: seal(SECRET), allowed_ips: '203.0.113.5, 203.0.113.6', revoked_at: null };
        await expect(verifyRequest(headers(ts, sign(ts)), '::ffff:203.0.113.6', body, now)).resolves.toBeTruthy();
        await expect(verifyRequest(headers(ts, sign(ts)), '198.51.100.1', body, now)).rejects.toThrow('Address not allowed');
    });
    it('refuses a payload it does not understand instead of repairing it', () => {
        const ok = JSON.parse(body.toString());
        expect(parseResult(ok)).toMatchObject({ external_id: 'r-1', safety_flag: false, kind: 'baseline' });
        expect(() => parseResult({ ...ok, domains: { ...ok.domains, social: 'very high' } })).toThrow('domains.social');
        expect(() => parseResult({ ...ok, screened_on: '06/11/2026' })).toThrow('screened_on');
        expect(() => parseResult({ ...ok, external_id: '../../x' })).toThrow('external_id');
    });
});

describe('who can be screened (#83)', () => {
    it('counts age in whole years on the screening date', () => {
        const dob = new Date('2020-11-13T00:00:00Z');
        expect(ageOn(dob, new Date('2026-11-12T00:00:00Z'))).toBe(5);
        expect(ageOn(dob, new Date('2026-11-13T00:00:00Z'))).toBe(6);
        expect(ageOn(null, new Date())).toBeNull();
    });
    it('needs consent signed by the screening date and not withdrawn before it', () => {
        const on = new Date('2026-11-06T00:00:00Z');
        expect(consentOn({ status: 'signed', signed_at: new Date('2026-11-01'), withdrawn_at: null }, on)).toBe(true);
        expect(consentOn({ status: 'signed', signed_at: new Date('2026-11-20'), withdrawn_at: null }, on)).toBe(false);
        expect(consentOn({ status: 'withdrawn', signed_at: new Date('2026-11-01'), withdrawn_at: new Date('2026-11-03') }, on)).toBe(false);
        expect(consentOn({ status: 'withdrawn', signed_at: new Date('2026-11-01'), withdrawn_at: new Date('2026-11-20') }, on)).toBe(true);
        expect(consentOn({ status: 'sent', signed_at: null, withdrawn_at: null }, on)).toBe(false);
        expect(consentOn(undefined, on)).toBe(false);
    });
});
