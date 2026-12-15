import prisma from '../../platform/lib/prisma.js';
import type { IntegrationProvider } from '../../platform/generated/prisma/client.js';
import { emitAudit } from '../../platform/core/audit/emit.js';
import { decryptCredentials, encryptCredentials, makeDriver, type EmailDriver } from '../../platform/core/providers/registry.js';
import { requireRank, type Ctx } from '../../platform/modules/_shared.js';
import { mailboxFor, type Message } from './inbox.js';
export const emailTypeDefs = `
  "A saved email account (platform-wide, any number per provider); the password / API key is never returned"
  type EmailAccount {
    id: ID!
    "gmail | smtp | resend | sendgrid"
    provider: String!
    "e.g. Support inbox"
    name: String!
    "Sender address, e.g. Acme <noreply@acme.com>"
    from: String
    "smtp only"
    host: String
    port: Int
    secure: Boolean
    "smtp, gmail: the login"
    user: String
    has_secret: Boolean!
    "The account the app sends with"
    is_default: Boolean!
    updated_at: String!
  }
  input EmailAccountInput {
    "Blank = the login, sender or provider name"
    name: String
    from: String
    host: String
    port: Int
    secure: Boolean
    user: String
    "Password or API key; null = keep the saved one"
    secret: String
  }
  type EmailMessage {
    id: ID!
    from: String
    to: String
    subject: String
    date: String
    seen: Boolean!
  }
  type EmailMessageBody {
    id: ID!
    from: String
    to: String
    subject: String
    date: String
    "Untrusted: render sandboxed"
    html: String
    text: String
  }
  extend type Query {
    emailAccounts: [EmailAccount!]!
    "Newest messages in a saved account's inbox (gmail: IMAP; smtp: Mailpit when the port is 1025, else IMAP on the same host)"
    emailInbox(account: ID!, limit: Int): [EmailMessage!]!
    "One message of that inbox; opening it marks it read"
    emailMessage(account: ID!, id: ID!): EmailMessageBody!
  }
  extend type Mutation {
    "id null = add a new account of that provider; with an id, provider must match the saved one"
    saveEmailAccount(id: ID, provider: String!, input: EmailAccountInput!): EmailAccount!
    deleteEmailAccount(id: ID!): Boolean!
    "null = none: the server's MAILER_* env settings are used"
    setDefaultEmailAccount(id: ID): Boolean!
    "Sends a test message with the form's values (a null secret uses account id's saved one); returns the provider's message id"
    sendTestEmail(id: ID, provider: String!, input: EmailAccountInput!, to: String!): String
    "Answers a message of that inbox from the same account, quoting it; returns the provider's message id"
    replyEmail(account: ID!, id: ID!, body: String!): String
  }
`;
const ROUTE = '/settings/email';
// Must match PROVIDERS in frontend/src/components/settings/EmailProviders.tsx. secret: the credentials key the driver reads.
const PROVIDERS: Record<string, { name: string; secret: 'pass' | 'api_key' }> = {
    gmail: { name: 'Gmail', secret: 'pass' },
    smtp: { name: 'SMTP', secret: 'pass' },
    resend: { name: 'Resend', secret: 'api_key' },
    sendgrid: { name: 'SendGrid', secret: 'api_key' },
};
type Input = { name?: string | null; from?: string | null; host?: string | null; port?: number | null; secure?: boolean | null; user?: string | null; secret?: string | null };
type Creds = { host?: string; port?: number; secure?: boolean; user?: string; pass?: string; api_key?: string };
function known(provider: string) {
    const p = PROVIDERS[provider];
    if (!p) throw new Error(`Unknown email provider "${provider}"`);
    return p;
}
const str = (v: unknown, max: number, label: string) => {
    const s = typeof v === 'string' ? v.trim() : '';
    if (s.length > max) throw new Error(`${label} must be at most ${max} characters`);
    return s || undefined;
};
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
/** "a@b.co" or "Name <a@b.co>", the forms Resend, SendGrid and SMTP all take. */
export function fromOf(v: unknown) {
    const from = str(v, 255, 'From');
    if (from && !EMAIL.test(/<([^<>]*)>\s*$/.exec(from)?.[1].trim() ?? from)) {
        throw new Error('From must be an email address, like noreply@acme.com or Acme <noreply@acme.com>');
    }
    return from;
}
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const lines = (s: string) => escape(s).replace(/\r?\n/g, '<br>');
/** The reply's HTML: the typed text, then the original quoted (both escaped). */
export function replyHtml(text: string, original: Pick<Message, 'from' | 'date' | 'text'>) {
    const quote = original.text
        ? `<p>On ${escape(original.date ? new Date(original.date).toUTCString() : '')}, ${escape(original.from ?? '')} wrote:</p>`
            + `<blockquote style="margin:0 0 0 .8ex;border-left:1px solid #ccc;padding-left:1ex">${lines(original.text)}</blockquote>`
        : '';
    return `<div>${lines(text)}</div>${quote}`;
}
const savedCreds = (row: IntegrationProvider | null): Creds => {
    if (typeof row?.credentials !== 'string') return {};
    try { return decryptCredentials(row.credentials) as Creds; } catch { return {}; }
};
/** The driver's credentials from a form; a null secret keeps the saved one. */
export function credsOf(provider: string, input: Input, saved: Creds): Creds {
    const key = known(provider).secret;
    const creds: Creds = {};
    if (provider === 'smtp') {
        creds.host = str(input.host, 255, 'Host');
        if (!creds.host) throw new Error('Host is required');
        const port = input.port ?? 587;
        if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Port must be 1–65535');
        creds.port = port;
        creds.secure = input.secure ?? port === 465;
    }
    if (provider === 'smtp' || provider === 'gmail') creds.user = str(input.user, 255, 'Username');
    const secret = input.secret == null ? saved[key] : str(input.secret, 1000, 'Secret');
    if (secret) creds[key] = secret;
    return creds;
}
function view(row: IntegrationProvider) {
    const creds = savedCreds(row);
    return {
        id: row.id,
        provider: row.provider,
        name: row.display_name,
        from:(row.config as { from?: string } | null)?.from ?? null,
        host: creds.host ?? null,
        port: creds.port ?? null,
        secure: creds.secure ?? null,
        user: creds.user ?? null,
        has_secret: !!creds[known(row.provider).secret],
        is_default: row.is_default && row.is_active,
        updated_at: row.updated_at.toISOString(),
    };
}
const find = (id: string) => prisma.integrationProvider.findFirst({ where: { id, kind: 'email', provider: { in: Object.keys(PROVIDERS) } } });
async function account(id: string) {
    const row = await find(id);
    if (!row) throw new Error('Email account not found');
    return row;
}
/** The saved account behind a form, which must not switch provider (its secret belongs to the old one). */
async function savedFor(id: string | null | undefined, provider: string) {
    known(provider);
    const row = id ? await account(id) : null;
    if (row && row.provider !== provider) throw new Error(`This account is ${known(row.provider).name}; add a new account for ${known(provider).name}`);
    return row;
}
// Platform-wide (the table has no company), so Super Administrator only.
const admin = (ctx: Ctx) => requireRank(ctx, 100);
export const emailResolvers = {
    Query: {
        emailAccounts: async (_: unknown, __: unknown, ctx: Ctx) => {
            admin(ctx);
            const rows = await prisma.integrationProvider.findMany({
                where: { kind: 'email', provider: { in: Object.keys(PROVIDERS) } },
                orderBy: { created_at: 'asc' },
            });
            return rows.map(view);
        },
        emailInbox: async (_: unknown, { account: id, limit }: { account: string; limit?: number | null }, ctx: Ctx) => {
            admin(ctx);
            const row = await account(id);
            return mailboxFor(row.provider, savedCreds(row)).list(Math.min(Math.max(limit ?? 30, 1), 100));
        },
        emailMessage: async (_: unknown, { account: accountId, id }: { account: string; id: string }, ctx: Ctx) => {
            admin(ctx);
            const row = await account(accountId);
            return mailboxFor(row.provider, savedCreds(row)).read(id);
        },
    },
    Mutation: {
        saveEmailAccount: async (_: unknown, { id, provider, input }: { id?: string | null; provider: string; input: Input }, ctx: Ctx) => {
            const user = admin(ctx);
            const saved = await savedFor(id, provider);
            const creds = credsOf(provider, input, savedCreds(saved));
            const from = fromOf(input.from) ?? null;
            const data = {
                display_name: (str(input.name, 100, 'Name') ?? creds.user ?? from ?? known(provider).name).slice(0, 100),
                credentials: encryptCredentials(creds),
                config: { from },
            };
            const row = saved
                ? await prisma.integrationProvider.update({ where: { id: saved.id }, data })
                : await prisma.integrationProvider.create({ data: { kind: 'email', provider, ...data } });
            await emitAudit({ actor: user, action: saved ? 'update' : 'create', entity: 'IntegrationProvider', entity_id: row.id, target_label: `Email: ${row.display_name}`, route_path: ROUTE });
            return view(row);
        },
        deleteEmailAccount: async (_: unknown, { id }: { id: string }, ctx: Ctx) => {
            const user = admin(ctx);
            const row = await find(id);
            if (!row) return false;
            await prisma.integrationProvider.delete({ where: { id: row.id } });
            await emitAudit({ actor: user, action: 'delete', entity: 'IntegrationProvider', entity_id: row.id, target_label: `Email: ${row.display_name}`, route_path: ROUTE });
            return true;
        },
        setDefaultEmailAccount: async (_: unknown, { id }: { id?: string | null }, ctx: Ctx) => {
            const user = admin(ctx);
            const row = id ? await account(id) : null;
            await prisma.$transaction([
                prisma.integrationProvider.updateMany({ where: { kind: 'email' }, data: { is_default: false } }),
                ...(row ? [prisma.integrationProvider.update({ where: { id: row.id }, data: { is_default: true, is_active: true } })] : []),
            ]);
            await emitAudit({ actor: user, action: 'update', entity: 'IntegrationProvider', entity_id: row?.id ?? null, target_label: row ? `Email: send with ${row.display_name}` : 'Email: use server settings', route_path: ROUTE });
            return true;
        },
        sendTestEmail: async (_: unknown, { id, provider, input, to }: { id?: string | null; provider: string; input: Input; to: string }, ctx: Ctx) => {
            admin(ctx);
            const saved = await savedFor(id, provider);
            const recipient = str(to, 255, 'To');
            if (!recipient || !EMAIL.test(recipient)) throw new Error('Enter a valid recipient address');
            const creds = credsOf(provider, input, savedCreds(saved));
            const driver = makeDriver<EmailDriver>('email', provider, creds, { from: fromOf(input.from) });
            const sent = await driver.send({
                to: recipient,
                subject: 'Test email',
                html: `<p>This is a test from your ${PROVIDERS[provider].name} email settings. If you can read it, sending works.</p>`,
            });
            return sent.id;
        },
        replyEmail: async (_: unknown, { account: accountId, id, body }: { account: string; id: string; body: string }, ctx: Ctx) => {
            const user = admin(ctx);
            const text = str(body, 20_000, 'Reply');
            if (!text) throw new Error('Write a reply first');
            const row = await account(accountId);
            const { provider } = row;
            const creds = savedCreds(row);
            // Recipient and subject come from the stored message, not the browser.
            const original = await mailboxFor(provider, creds).read(id);
            if (!original.reply_to) throw new Error('This message has no sender to reply to');
            const subject = /^re:/i.test(original.subject ?? '') ? original.subject! : `Re: ${original.subject ?? ''}`.trim();
            const driver = makeDriver<EmailDriver>('email', provider, creds, row.config);
            const sent = await driver.send({ to: original.reply_to, subject, html: replyHtml(text, original), inReplyTo: original.message_id ?? undefined });
            await emitAudit({ actor: user, action: 'create', entity: 'EmailReply', entity_id: sent.id, target_label: `Reply to ${original.reply_to}: ${subject}`.slice(0, 200), route_path: ROUTE });
            return sent.id;
        },
    },
};
