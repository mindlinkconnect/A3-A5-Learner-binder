/**
 * Sign-in session tokens (docs/SERVICES-PLAN.md, phase 1): only the Admin service signs them, with SESSION_PRIVATE_KEY
 * (ES256); every app service only verifies them, with SESSION_PUBLIC_KEY, so a compromised app can't mint sign-ins.
 * Make a pair: openssl ecparam -name prime256v1 -genkey -noout | openssl pkcs8 -topk8 -nocrypt -out session.key
 *              openssl ec -in session.key -pubout -out session.pub
 * shortcut: with no keys set (dev, the shop-network PC) sessions fall back to HS256 on JWT_SECRET as before; set both
 * keys before running the apps as separate services.
 */
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';

/** Env values may carry their newlines as literal \n (one-line .env entries). */
const pem = (v: string | undefined) => (v ? v.replace(/\\n/g, '\n').trim() : '');
const privateKey = pem(process.env.SESSION_PRIVATE_KEY);
const publicKey = pem(process.env.SESSION_PUBLIC_KEY);
if (privateKey && !publicKey) throw new Error('SESSION_PRIVATE_KEY is set without SESSION_PUBLIC_KEY');

export const sessionKeyMode: 'es256' | 'hs256' = publicKey ? 'es256' : 'hs256';

/** Signs a session token. Throws in an app service, which holds only the public key: sign in at the Admin service. */
export function signSession(claims: Record<string, unknown>, expiresIn: jwt.SignOptions['expiresIn']): string {
    if (sessionKeyMode === 'hs256') return jwt.sign(claims, config.jwtSecret, { expiresIn });
    if (!privateKey) throw new Error('Sign-in happens in the Admin app');
    return jwt.sign(claims, privateKey, { algorithm: 'ES256', expiresIn });
}

/** A session token's payload, or null when it doesn't verify. One algorithm only, so no key confusion. */
export function verifySession(token: string): any {
    try {
        return sessionKeyMode === 'es256'
            ? jwt.verify(token, publicKey, { algorithms: ['ES256'] })
            : jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    } catch {
        return null;
    }
}

/** What passport-jwt needs to check bearer tokens the same way. */
export const sessionVerifyOptions = sessionKeyMode === 'es256'
    ? { secretOrKey: publicKey, algorithms: ['ES256'] as jwt.Algorithm[] }
    : { secretOrKey: config.jwtSecret, algorithms: ['HS256'] as jwt.Algorithm[] };
