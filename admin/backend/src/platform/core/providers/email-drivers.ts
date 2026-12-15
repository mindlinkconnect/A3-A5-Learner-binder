import nodemailer from 'nodemailer';
import { config } from '../../config/index.js';
import type { EmailDriver } from './registry.js';
interface SmtpCreds { host?: string; port?: number | string; user?: string; pass?: string; secure?: boolean | string }
interface SmtpConfig { from?: string }
export interface SmtpTransport {
    sendMail(options: { from: string; to: string; subject: string; html: string; inReplyTo?: string; references?: string }): Promise<{ messageId?: string }>;
}
const truthy = (v: unknown) => v === true || v === 'true' || v === '1';
export class SmtpEmailDriver implements EmailDriver {
    readonly name = 'smtp';
    private creds: SmtpCreds;
    private cfg: SmtpConfig;
    private transportFactory: (opts: { host: string; port: number; secure: boolean; auth?: { user: string; pass: string } }) => SmtpTransport;
    constructor(creds: SmtpCreds = {}, cfg: SmtpConfig = {}, transportFactory?: SmtpEmailDriver['transportFactory']) {
        this.creds = creds;
        this.cfg = cfg;
        this.transportFactory = transportFactory ?? ((opts) => nodemailer.createTransport(opts));
    }
    buildTransportOptions() {
        const host = this.creds.host || process.env.SMTP_HOST || '';
        if (!host) throw new Error('SMTP is not configured — set SMTP_HOST or the provider credentials');
        const port = Number(this.creds.port ?? process.env.SMTP_PORT ?? 587);
        const secure = this.creds.secure != null ? truthy(this.creds.secure) : truthy(process.env.SMTP_SECURE) || port === 465;
        const user = this.creds.user || process.env.SMTP_USER || '';
        const pass = this.creds.pass || process.env.SMTP_PASS || '';
        return { host, port, secure, ...(user ? { auth: { user, pass } } : {}) };
    }
    async send(input: { to: string; subject: string; html: string; from?: string; inReplyTo?: string }) {
        const transport = this.transportFactory(this.buildTransportOptions());
        const info = await transport.sendMail({
            from: input.from ?? this.cfg.from ?? config.mailer.defaultFrom,
            to: input.to,
            subject: input.subject,
            html: input.html,
            ...(input.inReplyTo ? { inReplyTo: input.inReplyTo, references: input.inReplyTo } : {}),
        });
        return { id: info?.messageId ?? null };
    }
}
