import crypto from 'node:crypto';
import prisma from '../../lib/prisma.js';
import { config } from '../../config/index.js';
import { askOwner, thisApp } from '../requests/index.js';
import { SmtpEmailDriver } from './email-drivers.js';
import { SemaphoreSmsDriver, TwilioSmsDriver, HttpGatewaySmsDriver } from './sms-drivers.js';
const KEY = crypto.createHash('sha256').update(process.env.PROVIDER_SECRET_KEY || config.jwtSecret).digest();
export function encryptCredentials(plain: Record<string, unknown>): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
    const enc = Buffer.concat([cipher.update(JSON.stringify(plain), 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64');
}
/** An AI provider connection's stored credentials, decrypted (null when it has none). */
export function readCreds(row: { credentials: string | null }): Record<string, any> | null {
    if (!row.credentials) return null;
    try {
        return decryptCredentials(row.credentials);
    } catch {
        throw new Error('Stored credentials cannot be decrypted (was PROVIDER_SECRET_KEY changed?) — delete and re-add this connection');
    }
}
export function decryptCredentials(blob: string): Record<string, unknown> {
    const buf = Buffer.from(blob, 'base64');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8'));
}
export interface EmailDriver {
    readonly name: string;
    /** inReplyTo: Message-ID of the message this answers, so mail clients thread it. */
    send(input: { to: string; subject: string; html: string; from?: string; inReplyTo?: string }): Promise<{ id: string | null }>;
}
export interface SmsDriver {
    readonly name: string;
    send(input: { to: string; message: string; sender?: string }): Promise<{ id: string | null }>;
}
const threading = (inReplyTo?: string) => (inReplyTo ? { 'In-Reply-To': inReplyTo, References: inReplyTo } : undefined);
class ResendEmailDriver implements EmailDriver {
    readonly name = 'resend';
    constructor(private creds: { api_key?: string }, private cfg: { from?: string }) {}
    async send(input: { to: string; subject: string; html: string; from?: string; inReplyTo?: string }) {
        const apiKey = this.creds.api_key || config.mailer.resendApiKey;
        if (!apiKey) throw new Error('Resend provider: api_key not configured');
        const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: input.from ?? this.cfg.from ?? config.mailer.defaultFrom, to: input.to, subject: input.subject, html: input.html, headers: threading(input.inReplyTo) }),
        });
        if (!res.ok) throw new Error(`Resend error ${res.status}: ${await res.text()}`);
        const json: any = await res.json();
        return { id: json.id ?? null };
    }
}
// "Name <a@b.c>" → SendGrid's { name, email }.
const address = (from: string) => {
    const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
    return m ? { email: m[2], ...(m[1] ? { name: m[1].replace(/^"|"$/g, '') } : {}) } : { email: from.trim() };
};
class SendgridEmailDriver implements EmailDriver {
    readonly name = 'sendgrid';
    constructor(private creds: { api_key?: string }, private cfg: { from?: string }) {}
    async send(input: { to: string; subject: string; html: string; from?: string; inReplyTo?: string }) {
        if (!this.creds.api_key) throw new Error('SendGrid provider: api_key not configured');
        const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
            method: 'POST',
            headers: { Authorization: `Bearer ${this.creds.api_key}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                personalizations: [{ to: [{ email: input.to }] }],
                from: address(input.from ?? this.cfg.from ?? config.mailer.defaultFrom),
                subject: input.subject,
                content: [{ type: 'text/html', value: input.html }],
                headers: threading(input.inReplyTo),
            }),
        });
        if (!res.ok) throw new Error(`SendGrid error ${res.status}: ${await res.text()}`);
        return { id: res.headers.get('x-message-id') };
    }
}
function stub<T extends object>(kind: string, provider: string): T {
    return new Proxy({} as T, {
        get(_, prop) {
            if (prop === 'name') return provider;
            return () => {
                throw new Error(`${kind} provider "${provider}" is registered but its driver is not implemented yet. Configure credentials and implement core/providers drivers/${provider}.`);
            };
        },
    });
}
type Kind = 'email' | 'sms';
const FACTORIES: Record<Kind, Record<string, (creds: any, cfg: any) => any>> = {
    email: {
        resend: (creds, cfg) => new ResendEmailDriver(creds ?? {}, cfg ?? {}),
        smtp: (creds, cfg) => new SmtpEmailDriver(creds ?? {}, cfg ?? {}),
        // Gmail is SMTP with fixed host; Google shows app passwords in groups of four, spaces included.
        gmail: (creds, cfg) => {
            const user = creds?.user || config.mailer.gmailEmail;
            const pass = String(creds?.pass || config.mailer.gmailPassword).replace(/\s+/g, '');
            return new SmtpEmailDriver({ host: 'smtp.gmail.com', port: 465, secure: true, user, pass }, { from: cfg?.from || user });
        },
        ses: () => stub<EmailDriver>('email', 'ses'),
        sendgrid: (creds, cfg) => new SendgridEmailDriver(creds ?? {}, cfg ?? {}),
    },
    sms: {
        semaphore: (creds, cfg) => new SemaphoreSmsDriver(creds ?? {}, cfg ?? {}),
        twilio: (creds, cfg) => new TwilioSmsDriver(creds ?? {}, cfg ?? {}),
        http: (creds, cfg) => new HttpGatewaySmsDriver(creds ?? {}, cfg ?? {}),
    },
};
/** A driver from plain (decrypted) credentials, e.g. to test a form before saving it. */
export function makeDriver<T>(kind: Kind, providerName: string, creds: any, cfg: any): T {
    const factory = FACTORIES[kind][providerName];
    if (!factory) throw new Error(`No ${kind} driver registered for provider "${providerName}"`);
    return factory(creds, cfg ?? {}) as T;
}
function buildDriver<T>(kind: Kind, providerName: string, row: { credentials?: unknown; config?: unknown } | null): T {
    let creds: any = null;
    if (row?.credentials && typeof row.credentials === 'string') {
        try { creds = decryptCredentials(row.credentials as string); } catch { creds = null; }
    }
    return makeDriver<T>(kind, providerName, creds, row?.config);
}
type ProviderRow = { provider: string; credentials?: unknown; config?: unknown };
/** The default active provider of a kind: admin's table, so an app on its own database asks admin (credentials stay sealed). */
export async function defaultProvider(kind: Kind): Promise<ProviderRow | null> {
    if (process.env.OWN_DATABASE === 'on' && thisApp.name && thisApp.name !== 'admin') return askOwner<ProviderRow | null>('admin', 'integration.default', { kind });
    return prisma.integrationProvider.findFirst({ where: { kind, is_active: true, is_default: true } });
}
export async function resolveDriver<T>(kind: Kind): Promise<T> {
    const row = await defaultProvider(kind);
    const providerName = row?.provider ?? ({ email: config.mailer.provider, sms: 'semaphore' } as Record<Kind, string>)[kind];
    return buildDriver<T>(kind, providerName, row);
}