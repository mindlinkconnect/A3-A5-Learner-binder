import { describe, it, expect, vi, afterEach } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';

const { privateKey, publicKey } = generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
});

/** The module reads its keys once at import, so each case loads it fresh with its own env. */
async function load(env: { priv?: string; pub?: string }) {
    vi.resetModules();
    vi.stubEnv('SESSION_PRIVATE_KEY', env.priv ?? '');
    vi.stubEnv('SESSION_PUBLIC_KEY', env.pub ?? '');
    return import('../../src/platform/lib/session-token.js');
}
afterEach(() => vi.unstubAllEnvs());

describe('session tokens: Admin signs, apps only verify', () => {
    it('Admin (both keys) signs a token an app (public key only) accepts', async () => {
        const admin = await load({ priv: privateKey, pub: publicKey });
        const token = admin.signSession({ id: 'u1', sid: 's1' }, '1h');
        const app = await load({ pub: publicKey });
        expect(app.sessionKeyMode).toBe('es256');
        expect(app.verifySession(token)).toMatchObject({ id: 'u1', sid: 's1' });
    });

    it('an app holding only the public key cannot sign in anyone', async () => {
        const app = await load({ pub: publicKey });
        expect(() => app.signSession({ id: 'u1', sid: 's1' }, '1h')).toThrow(/Admin app/);
    });

    it('refuses tokens signed with the shared JWT secret once keys are set (no HS256/ES256 confusion)', async () => {
        const { config } = await import('../../src/platform/config/index.js');
        const app = await load({ pub: publicKey });
        expect(app.verifySession(jwt.sign({ id: 'u1', sid: 's1' }, config.jwtSecret))).toBeNull();
        // Nor an HS256 token "signed" with the public key text as the HMAC secret.
        expect(app.verifySession(jwt.sign({ id: 'u1', sid: 's1' }, publicKey))).toBeNull();
    });

    it('refuses tampered and expired tokens', async () => {
        const admin = await load({ priv: privateKey, pub: publicKey });
        const token = admin.signSession({ id: 'u1', sid: 's1' }, '1h');
        const [h, , s] = token.split('.');
        const forged = `${h}.${Buffer.from(JSON.stringify({ id: 'admin', sid: 's1' })).toString('base64url')}.${s}`;
        expect(admin.verifySession(forged)).toBeNull();
        expect(admin.verifySession(admin.signSession({ id: 'u1', sid: 's1' }, -10))).toBeNull();
    });

    it('with no keys set, falls back to the JWT secret as before (dev, shop-network PC)', async () => {
        const local = await load({});
        expect(local.sessionKeyMode).toBe('hs256');
        expect(local.verifySession(local.signSession({ id: 'u1', sid: 's1' }, '1h'))).toMatchObject({ id: 'u1' });
    });

    it('a private key without its public key is a config error', async () => {
        await expect(load({ priv: privateKey })).rejects.toThrow(/SESSION_PUBLIC_KEY/);
    });
});
