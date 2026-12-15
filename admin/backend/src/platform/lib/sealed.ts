// Field-level encryption for restricted text (SECURITY-PHASES S4.2): safeguarding notes, a child's words, home context.
// AES-256-GCM with a key derived (HKDF) from FILES_KEY under its own label, so a database dump shows only ciphertext.
// Stored as "s1:" + base64url(iv | ciphertext | tag). The tag makes any change to the stored value fail to open.
// shortcut: one master key for every company and no rotation yet; add per-company data keys and a rotate job before
// a second school's data shares this database.
import crypto from 'node:crypto';
import { config } from '../config/index.js';

const PREFIX = 's1:';
let cached: { raw: string; key: Buffer } | null = null;
function key(): Buffer {
    const raw = config.storage.key;
    if (cached?.raw === raw) return cached.key;
    const master = Buffer.from(raw, 'base64');
    if (master.length !== 32) throw new Error("Restricted fields can't be stored: FILES_KEY must be 32 random bytes in base64 (openssl rand -base64 32)");
    cached = { raw, key: Buffer.from(crypto.hkdfSync('sha256', master, Buffer.alloc(0), 'restricted-fields-v1', 32)) };
    return cached.key;
}

/** Encrypts a value for storage; null stays null. */
export function seal(plain: string | null | undefined): string | null {
    if (plain == null) return null;
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
    const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return PREFIX + Buffer.concat([iv, body, c.getAuthTag()]).toString('base64url');
}

/** Decrypts a stored value; throws if it was changed or sealed with another key. */
export function open(stored: string | null | undefined): string | null {
    if (stored == null) return null;
    if (!stored.startsWith(PREFIX)) throw new Error('Not a sealed value');
    const buf = Buffer.from(stored.slice(PREFIX.length), 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(buf.length - 16));
    return Buffer.concat([d.update(buf.subarray(12, buf.length - 16)), d.final()]).toString('utf8');
}
