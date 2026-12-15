import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, ExternalLink, Inbox, Loader2, Mail, Plus, RefreshCw, Reply, Save, Send, Trash2, XCircle } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, iconBtn, inputCls, labelCls, primaryBtn, secondaryBtn } from '@tracker/ui/components/proxy/ProvidersManagement.tsx';
type Summary = { id: string; from: string | null; to: string | null; subject: string | null; date: string | null; seen: boolean };
type Message = Omit<Summary, 'seen'> & { html: string | null; text: string | null };
// Must match PROVIDERS in backend/src/modules/email/index.ts. user/secret: field labels (no user = API key only).
const PROVIDERS = [
    {
        id: 'gmail', name: 'Gmail', user: 'Gmail address', secret: 'App password', link: 'https://myaccount.google.com/apppasswords',
        hint: 'Sends from your Google account. Turn on 2-Step Verification, then create an app password.',
    },
    {
        id: 'resend', name: 'Resend', secret: 'API key', link: 'https://resend.com/api-keys',
        hint: 'Email API. Until you verify a domain in Resend, send from onboarding@resend.dev, and only to your own Resend account email.',
    },
    {
        id: 'sendgrid', name: 'SendGrid', secret: 'API key', link: 'https://app.sendgrid.com/settings/api_keys',
        hint: 'Twilio SendGrid email API. The From address must be a verified sender.',
    },
    {
        id: 'smtp', name: 'SMTP', user: 'Username', secret: 'Password', host: true,
        hint: 'Any mail server: Mailpit, Outlook, Zoho, Amazon SES, Mailgun, Postmark, Brevo or your own.',
    },
] as const;
type Provider = (typeof PROVIDERS)[number];
type Account = {
    id: string; provider: Provider['id']; name: string; from: string | null; host: string | null; port: number | null; secure: boolean | null;
    user: string | null; has_secret: boolean; is_default: boolean; updated_at: string;
};
// A saved account, or a new one of a provider that isn't saved yet.
type Selected = { id: string } | { provider: Provider['id'] };
type Form = { name: string; from: string; host: string; port: string; secure: boolean; user: string; secret: string };
const FIELDS = 'id provider name from host port secure user has_secret is_default updated_at';
const providerOf = (id: string) => PROVIDERS.find((x) => x.id === id) ?? PROVIDERS[0];
const formOf = (s?: Account): Form => ({
    name: s?.name ?? '', from: s?.from ?? '', host: s?.host ?? '', port: String(s?.port ?? 587), secure: s?.secure ?? false, user: s?.user ?? '', secret: '',
});
// A blank secret keeps the saved one (null); the backend never sends it back.
const toInput = (f: Form) => ({
    name: f.name || null, from: f.from || null, host: f.host || null, port: f.port ? Number(f.port) : null, secure: f.secure, user: f.user || null, secret: f.secret || null,
});
const card = 'rounded-xl border border-border bg-card p-4';
/** onChange(id): reload the accounts, then select id (a string), keep the selection (undefined) or pick another (null). */
function Editor({ p, saved, onChange }: { p: Provider; saved?: Account; onChange: (select?: string | null) => Promise<unknown> }) {
    const [form, setForm] = useState(() => formOf(saved));
    const [to, setTo] = useState('');
    const [busy, setBusy] = useState<'save' | 'test' | 'use' | 'delete' | null>(null);
    const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
    const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) =>
        setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
    const run = async (what: NonNullable<typeof busy>, fn: () => Promise<string>) => {
        setBusy(what); setResult(null);
        try { setResult({ ok: true, message: await fn() }); } catch (e: any) { setResult({ ok: false, message: e.message }); } finally { setBusy(null); }
    };
    const save = () => run('save', async () => {
        const r = await gql(`mutation($id:ID,$p:String!,$i:EmailAccountInput!){ saveEmailAccount(id:$id, provider:$p, input:$i){ id } }`, { id: saved?.id ?? null, p: p.id, i: toInput(form) });
        setForm((f) => ({ ...f, secret: '' }));
        await onChange(r.saveEmailAccount.id);
        return 'Saved.';
    });
    const test = () => run('test', async () => {
        const r = await gql(`mutation($id:ID,$p:String!,$i:EmailAccountInput!,$to:String!){ sendTestEmail(id:$id, provider:$p, input:$i, to:$to) }`, { id: saved?.id ?? null, p: p.id, i: toInput(form), to });
        return `Sent to ${to}${r.sendTestEmail ? ` (id ${r.sendTestEmail})` : ''}.`;
    });
    const use = (id: string | null) => run('use', async () => {
        await gql(`mutation($id:ID){ setDefaultEmailAccount(id:$id) }`, { id });
        await onChange();
        return id ? `The app now sends email with ${saved?.name}.` : 'The app now uses the server settings.';
    });
    const remove = () => {
        if (!saved || !confirm(`Delete the ${saved.name} account?`)) return;
        void run('delete', async () => {
            await gql(`mutation($id:ID!){ deleteEmailAccount(id:$id) }`, { id: saved.id });
            await onChange(null);
            return 'Deleted.';
        });
    };
    const spin = (what: typeof busy) => busy === what && <Loader2 className="w-3.5 h-3.5 animate-spin" />;
    return (
        <section className={cn(card, 'space-y-4')} aria-labelledby="email-editor-title">
            <div>
                <div className="flex items-center justify-between gap-2">
                    <h2 id="email-editor-title" className="text-base font-semibold text-foreground truncate">{saved ? saved.name : `New ${p.name} account`}</h2>
                    {'link' in p && (
                        <a href={p.link} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-primary hover:underline shrink-0">
                            Get {p.secret.toLowerCase()} <ExternalLink className="w-3 h-3" />
                        </a>
                    )}
                </div>
                <p className="text-sm text-muted-foreground mt-0.5">{p.hint}</p>
            </div>
            <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
                <label>
                    <span className={labelCls}>Name (optional, defaults to the {'user' in p ? p.user.toLowerCase() : 'From address'})</span>
                    <input className={inputCls} value={form.name} onChange={set('name')} maxLength={100} placeholder="Support inbox" />
                </label>
                {'host' in p && (
                    <>
                        <div className="flex gap-2">
                            <label className="flex-1 min-w-0">
                                <span className={labelCls}>Host</span>
                                <input className={inputCls} value={form.host} onChange={set('host')} placeholder="smtp.example.com" required />
                            </label>
                            <label className="w-24 shrink-0">
                                <span className={labelCls}>Port</span>
                                <input className={inputCls} value={form.port} onChange={set('port')} inputMode="numeric" pattern="\d{1,5}" />
                            </label>
                        </div>
                        <label className="flex items-center gap-2 text-sm text-foreground">
                            <input type="checkbox" checked={form.secure} onChange={set('secure')} className="accent-primary" />
                            TLS from the start (port 465). Off for STARTTLS on 587.
                        </label>
                    </>
                )}
                {'user' in p && (
                    <label>
                        <span className={labelCls}>{p.user}</span>
                        <input className={inputCls} value={form.user} onChange={set('user')} autoComplete="off"
                            type={p.id === 'gmail' ? 'email' : 'text'} placeholder={p.id === 'gmail' ? 'you@gmail.com' : ''} />
                    </label>
                )}
                <label>
                    <span className={labelCls}>{p.secret}</span>
                    <input className={inputCls} value={form.secret} onChange={set('secret')} type="password" autoComplete="new-password"
                        placeholder={saved?.has_secret ? 'Saved. Leave blank to keep it' : ''} />
                </label>
                <label>
                    <span className={labelCls}>From address {p.id === 'gmail' ? '(optional, defaults to the Gmail address)' : '(optional)'}</span>
                    <input className={inputCls} value={form.from} onChange={set('from')} placeholder="Acme <noreply@acme.com>" />
                </label>
                <div className="flex flex-wrap items-center gap-2">
                    <button type="submit" className={primaryBtn} disabled={!!busy}>{spin('save') || <Save className="w-3.5 h-3.5" />} {saved ? 'Save' : 'Add account'}</button>
                    {saved && !saved.is_default && (
                        <button type="button" className={secondaryBtn} disabled={!!busy} onClick={() => use(saved.id)}>{spin('use') || <CheckCircle2 className="w-3.5 h-3.5" />} Use for sending</button>
                    )}
                    {saved?.is_default && (
                        <button type="button" className={secondaryBtn} disabled={!!busy} onClick={() => use(null)}>{spin('use')} Stop using</button>
                    )}
                    {saved && (
                        <button type="button" className={cn(secondaryBtn, 'ml-auto hover:text-destructive')} disabled={!!busy} onClick={remove}>{spin('delete') || <Trash2 className="w-3.5 h-3.5" />} Delete</button>
                    )}
                </div>
            </form>
            <form className="border-t border-border pt-4 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); test(); }}>
                <label>
                    <span className={labelCls}>Send a test email to (uses the values above, even unsaved ones)</span>
                    <span className="flex gap-2">
                        <input className={inputCls} type="email" required value={to} onChange={(e) => setTo(e.target.value)} placeholder="you@example.com" />
                        <button type="submit" className={cn(secondaryBtn, 'shrink-0')} disabled={!!busy}>{spin('test') || <Send className="w-3.5 h-3.5" />} Send test</button>
                    </span>
                </label>
            </form>
            {result && (
                <p role={result.ok ? 'status' : 'alert'} className={cn('flex items-start gap-2 text-sm', result.ok ? 'text-success' : 'text-destructive')}>
                    {result.ok ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <XCircle className="w-4 h-4 mt-0.5 shrink-0" />}
                    <span className="break-words min-w-0">{result.message}</span>
                </p>
            )}
        </section>
    );
}
const when = (d: string | null) => {
    if (!d) return '';
    const t = new Date(d);
    return t.toDateString() === new Date().toDateString()
        ? t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
        : t.toLocaleDateString([], { month: 'short', day: 'numeric' });
};
// Email HTML is untrusted: no scripts, no same-origin access, links open in a new tab.
const frameDoc = (html: string) => `<base target="_blank"><meta http-equiv="Content-Security-Policy" content="script-src 'none'">${html}`;
function ReplyBox({ account, id, onDone }: { account: string; id: string; onDone: (sent: boolean) => void }) {
    const [body, setBody] = useState('');
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const send = async () => {
        setSending(true); setError(null);
        try {
            await gql(`mutation($a:ID!,$id:ID!,$b:String!){ replyEmail(account:$a, id:$id, body:$b) }`, { a: account, id, b: body });
            onDone(true);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setSending(false);
        }
    };
    return (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <textarea className={inputCls} rows={6} value={body} onChange={(e) => setBody(e.target.value)} required autoFocus
                aria-label="Reply" placeholder="Write your reply. The original message is quoted below it." />
            <div className="flex items-center gap-2">
                <button type="submit" className={primaryBtn} disabled={sending || !body.trim()}>
                    {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Send reply
                </button>
                <button type="button" className={secondaryBtn} disabled={sending} onClick={() => onDone(false)}>Cancel</button>
            </div>
            {error && <p role="alert" className="text-sm text-destructive break-words">{error}</p>}
        </form>
    );
}
function MessageView({ account, id, onBack }: { account: string; id: string; onBack: () => void }) {
    const [msg, setMsg] = useState<Message | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [replying, setReplying] = useState(false);
    const [replied, setReplied] = useState(false);
    useEffect(() => {
        gql(`query($a:ID!,$id:ID!){ emailMessage(account:$a, id:$id){ id from to subject date html text } }`, { a: account, id })
            .then((d) => setMsg(d.emailMessage), (e) => setError(e.message));
    }, [account, id]);
    return (
        <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
            <div className="flex items-center gap-2">
                <button onClick={onBack} className={secondaryBtn}><ArrowLeft className="w-3.5 h-3.5" /> Inbox</button>
                {msg && !replying && (
                    <button onClick={() => { setReplying(true); setReplied(false); }} className={secondaryBtn}><Reply className="w-3.5 h-3.5" /> Reply</button>
                )}
            </div>
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : !msg ? (
                <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
            ) : (
                <>
                    <div className="space-y-0.5">
                        <h3 className="text-base font-semibold text-foreground break-words">{msg.subject || '(no subject)'}</h3>
                        <p className="text-sm text-foreground break-words">{msg.from}</p>
                        <p className="text-xs text-muted-foreground break-words">To {msg.to} · {msg.date && new Date(msg.date).toLocaleString()}</p>
                    </div>
                    {replying && <ReplyBox account={account} id={id} onDone={(sent) => { setReplying(false); setReplied(sent); }} />}
                    {replied && <p role="status" className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="w-4 h-4" /> Reply sent.</p>}
                    {msg.html ? (
                        <iframe title={msg.subject || 'Email'} sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={frameDoc(msg.html)}
                            className="w-full min-h-[28rem] lg:flex-1 rounded-lg border border-border bg-card" />
                    ) : (
                        <pre className="text-sm text-foreground whitespace-pre-wrap break-words font-sans">{msg.text}</pre>
                    )}
                </>
            )}
        </div>
    );
}
function Mailbox({ p, saved }: { p: Provider; saved?: Account }) {
    const [list, setList] = useState<Summary[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [openId, setOpenId] = useState<string | null>(null);
    const note = p.id === 'resend' || p.id === 'sendgrid'
        ? `${p.name} only sends email, so there is no inbox to show. Receiving needs a registered domain with its MX record pointed at ${p.name}.`
        : !saved ? 'Add the account to see its inbox.' : null;
    const load = async () => {
        if (!saved) return;
        setLoading(true); setError(null);
        try {
            setList((await gql(`query($a:ID!){ emailInbox(account:$a, limit:50){ id from to subject date seen } }`, { a: saved.id })).emailInbox);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    };
    useEffect(() => { if (!note) void load(); }, []);
    const account = p.id === 'smtp' && saved?.port === 1025 ? `Mailpit on ${saved.host}` : saved?.user ?? (p.id === 'smtp' ? saved?.host : null);
    const open = (id: string) => { setOpenId(id); setList((l) => l?.map((m) => (m.id === id ? { ...m, seen: true } : m)) ?? l); };
    return (
        <section className={cn(card, 'flex flex-col gap-3 min-w-0 lg:min-h-0')} aria-labelledby="mailbox-title">
            <div className="flex items-center justify-between gap-2">
                <h2 id="mailbox-title" className="flex items-center gap-2 text-base font-semibold text-foreground min-w-0">
                    <Inbox className="w-4 h-4 text-muted-foreground shrink-0" /> Inbox
                    {account && <span className="text-sm font-normal text-muted-foreground truncate">{account}</span>}
                </h2>
                {!note && !openId && (
                    <button onClick={() => void load()} disabled={loading} className={iconBtn} aria-label="Refresh inbox" title="Refresh">
                        <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
                    </button>
                )}
            </div>
            {note ? (
                <p className="text-sm text-muted-foreground">{note}</p>
            ) : openId && saved ? (
                <MessageView account={saved.id} id={openId} onBack={() => setOpenId(null)} />
            ) : error ? (
                <p role="alert" className="text-sm text-destructive break-words">{error}</p>
            ) : !list ? (
                <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
            ) : list.length === 0 ? (
                <p className="text-sm text-muted-foreground">No messages yet.</p>
            ) : (
                <ul className="-mx-2 divide-y divide-border lg:overflow-y-auto">
                    {list.map((m) => (
                        <li key={m.id}>
                            <button onClick={() => open(m.id)}
                                className="w-full text-left px-2 py-2.5 rounded-md hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                <span className="flex items-center gap-2">
                                    <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', m.seen ? 'bg-transparent' : 'bg-primary')} aria-label={m.seen ? undefined : 'Unread'} />
                                    <span className={cn('flex-1 min-w-0 truncate text-sm', m.seen ? 'text-muted-foreground' : 'text-foreground font-semibold')}>{m.from}</span>
                                    <span className="text-xs text-muted-foreground shrink-0 tabular-nums">{when(m.date)}</span>
                                </span>
                                <span className={cn('block pl-3.5 text-sm truncate', m.seen ? 'text-muted-foreground' : 'text-foreground')}>{m.subject || '(no subject)'}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
// Opens on the account in use, else the first one, else a new Gmail account.
const pick = (list: Account[]): Selected => {
    const a = list.find((x) => x.is_default) ?? list[0];
    return a ? { id: a.id } : { provider: 'gmail' };
};
export function EmailProviders() {
    const [accounts, setAccounts] = useState<Account[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [sel, setSel] = useState<Selected>({ provider: 'gmail' });
    const load = (): Promise<Account[]> => gql(`query { emailAccounts { ${FIELDS} } }`).then(
        (d) => { setAccounts(d.emailAccounts); setError(null); return d.emailAccounts; },
        (e) => { setError(e.message); return []; },
    );
    const onChange = async (select?: string | null) => {
        const list = await load();
        if (select === null) setSel(pick(list));
        else if (select) setSel({ id: select });
    };
    useEffect(() => { load().then((list) => setSel(pick(list))); }, []);
    const saved = 'id' in sel ? accounts?.find((a) => a.id === sel.id) : undefined;
    const p = providerOf(saved?.provider ?? ('provider' in sel ? sel.provider : 'gmail'));
    const current = accounts?.find((a) => a.is_default);
    return (
        // Large screens: the page fills the window; the setup and the mailbox scroll on their own.
        <div className="flex-1 min-h-0 overflow-auto lg:overflow-hidden">
            <div className="h-full flex flex-col gap-4 p-4 lg:px-5">
                <div className="shrink-0">
                    <h1 className="text-xl font-semibold text-foreground">Email</h1>
                    <p className="text-sm text-muted-foreground mt-1">
                        Add as many accounts as you need; the one in use sends login codes, invites and alerts. Passwords and API keys are encrypted and never shown again.
                        {accounts && <> Sending with: <strong className="text-foreground">{current ? `${current.name} (${providerOf(current.provider).name})` : 'server settings (MAILER_* env)'}</strong></>}
                    </p>
                </div>
                {error && <p role="alert" className="shrink-0 p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</p>}
                {!accounts && !error ? (
                    <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : accounts && (
                    <div className="grid gap-4 lg:flex-1 lg:min-h-0 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
                        <div className="flex flex-col gap-4 min-w-0 lg:overflow-y-auto">
                            <section aria-labelledby="email-accounts-title" className="flex flex-col gap-2">
                                <h2 id="email-accounts-title" className="text-sm font-medium text-foreground">Accounts</h2>
                                {accounts.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">None yet. Until you add one and use it, the app sends with the server settings.</p>
                                ) : (
                                    <ul className="flex flex-col gap-2">
                                        {accounts.map((a) => {
                                            const detail = [a.user, a.from, a.host].find((v) => v && v !== a.name);
                                            return (
                                                <li key={a.id}>
                                                    <button onClick={() => setSel({ id: a.id })} aria-current={saved?.id === a.id || undefined}
                                                        className={cn('w-full text-left rounded-xl border bg-card px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                                            saved?.id === a.id ? 'border-primary' : 'border-border hover:border-primary/50')}>
                                                        <span className="flex items-center gap-2 text-sm font-medium text-foreground min-w-0">
                                                            <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                                                            <span className="truncate">{a.name}</span>
                                                            {a.is_default && <span className="ml-auto shrink-0 text-xs font-normal text-success">In use</span>}
                                                        </span>
                                                        <span className="block text-xs text-muted-foreground mt-0.5 truncate">{providerOf(a.provider).name}{detail && ` · ${detail}`}</span>
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                                <div role="group" aria-label="Add an account" className="mt-1">
                                    <span className={labelCls}>Add an account</span>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        {PROVIDERS.map((x) => (
                                            <button key={x.id} onClick={() => setSel({ provider: x.id })} aria-pressed={!saved && p.id === x.id}
                                                className={cn(secondaryBtn, 'justify-center', !saved && p.id === x.id && 'ring-1 ring-primary text-foreground')}>
                                                <Plus className="w-3.5 h-3.5" /> {x.name}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </section>
                            {/* Remounts per account (or new provider), so the form starts from its values. */}
                            <Editor key={saved?.id ?? `new:${p.id}`} p={p} saved={saved} onChange={onChange} />
                        </div>
                        {/* Remounts when the account or its saved settings change, so it reads the right mailbox. */}
                        <Mailbox key={`${saved?.id ?? `new:${p.id}`}:${saved?.updated_at ?? ''}`} p={p} saved={saved} />
                    </div>
                )}
            </div>
        </div>
    );
}
