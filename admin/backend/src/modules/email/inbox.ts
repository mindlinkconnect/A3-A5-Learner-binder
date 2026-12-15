import { ImapFlow } from 'imapflow';
import { simpleParser, type AddressObject } from 'mailparser';
import { config } from '../../platform/config/index.js';
type Creds = { host?: string; port?: number; user?: string; pass?: string };
export type Summary = { id: string; from: string | null; to: string | null; subject: string | null; date: string | null; seen: boolean };
/** message_id / reply_to: for answering it (reply_to is the bare address of Reply-To, else From). */
export type Message = Omit<Summary, 'seen'> & { html: string | null; text: string | null; message_id: string | null; reply_to: string | null };
export interface Mailbox {
    list(limit: number): Promise<Summary[]>;
    read(id: string): Promise<Message>;
}
const TIMEOUT = 10_000;
const addresses = (list?: { name?: string; address?: string }[]) =>
    list?.map((a) => (a.name ? `${a.name} <${a.address}>` : a.address ?? '')).join(', ') || null;
const parsedTo = (to?: AddressObject | AddressObject[]) => [to ?? []].flat().map((a) => a.text).join(', ') || null;
function imap(host: string, user?: string, pass?: string): Mailbox {
    if (!user || !pass) throw new Error('Save a username and password to read this mailbox');
    const open = async <T>(fn: (client: ImapFlow) => Promise<T>) => {
        const client = new ImapFlow({ host, port: 993, secure: true, auth: { user, pass }, logger: false, connectionTimeout: TIMEOUT });
        await client.connect();
        try {
            const lock = await client.getMailboxLock('INBOX');
            try { return await fn(client); } finally { lock.release(); }
        } finally {
            await client.logout().catch(() => {});
        }
    };
    return {
        list: (limit) => open(async (client) => {
            const exists = client.mailbox ? client.mailbox.exists : 0;
            if (!exists) return [];
            const msgs = await client.fetchAll(`${Math.max(1, exists - limit + 1)}:*`, { uid: true, envelope: true, flags: true });
            return msgs.reverse().map((m) => ({
                id: String(m.uid),
                from: addresses(m.envelope?.from),
                to: addresses(m.envelope?.to),
                subject: m.envelope?.subject ?? null,
                date: m.envelope?.date ? new Date(m.envelope.date).toISOString() : null,
                seen: !!m.flags?.has('\\Seen'),
            }));
        }),
        read: (id) => open(async (client) => {
            if (!/^\d+$/.test(id)) throw new Error('Message not found');
            const m = await client.fetchOne(id, { source: true }, { uid: true });
            if (!m || !m.source) throw new Error('Message not found');
            await client.messageFlagsAdd(id, ['\\Seen'], { uid: true });
            const p = await simpleParser(m.source);
            return {
                id, from: p.from?.text ?? null, to: parsedTo(p.to), subject: p.subject ?? null, date: p.date?.toISOString() ?? null, html: p.html || null, text: p.text ?? null,
                message_id: p.messageId ?? null, reply_to: (p.replyTo ?? p.from)?.value[0]?.address ?? null,
            };
        }),
    };
}
type MailpitAddress = { Name?: string; Address: string };
function mailpit(host: string): Mailbox {
    const get = async (path: string): Promise<any> => {
        const res = await fetch(`http://${host}:8025/api/v1${path}`, { signal: AbortSignal.timeout(TIMEOUT) });
        if (!res.ok) throw new Error(`Mailpit error ${res.status}: ${await res.text()}`);
        return res.json();
    };
    const list = (l?: MailpitAddress[] | null) => addresses(l?.map((a) => ({ name: a.Name, address: a.Address })));
    return {
        list: async (limit) => (await get(`/messages?limit=${limit}`)).messages.map((m: any) => ({
            id: m.ID, from: list(m.From ? [m.From] : null), to: list(m.To), subject: m.Subject || null, date: m.Created ?? null, seen: !!m.Read,
        })),
        // Mailpit marks a message read when it is fetched.
        read: async (id) => {
            const m = await get(`/message/${encodeURIComponent(id)}`);
            return {
                id, from: list(m.From ? [m.From] : null), to: list(m.To), subject: m.Subject || null, date: m.Date ?? null, html: m.HTML || null, text: m.Text || null,
                message_id: m.MessageID ? `<${m.MessageID}>` : null, reply_to: (m.ReplyTo?.[0] ?? m.From)?.Address ?? null,
            };
        },
    };
}
/** The inbox behind a saved provider's credentials. */
export function mailboxFor(provider: string, creds: Creds): Mailbox {
    if (provider === 'gmail') {
        const pass = String(creds.pass || config.mailer.gmailPassword).replace(/\s+/g, '');
        return imap('imap.gmail.com', creds.user || config.mailer.gmailEmail, pass);
    }
    if (provider === 'smtp') {
        if (!creds.host) throw new Error('Save the SMTP settings to read this mailbox');
        // ponytail: guesses where the inbox lives. Mailpit/MailHog take SMTP on 1025 with their API on 8025; other servers
        // get IMAP (993) on the SMTP host with "smtp." → "imap." (Gmail, Zoho, Yahoo, iCloud). Add IMAP host fields when one doesn't fit.
        if (creds.port === 1025) return mailpit(creds.host);
        return imap(creds.host.replace(/^smtp\./, 'imap.'), creds.user, creds.pass);
    }
    throw new Error(`${provider === 'resend' ? 'Resend' : 'SendGrid'} only sends email, so there is no inbox to read`);
}
