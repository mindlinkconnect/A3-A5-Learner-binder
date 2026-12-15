import { useEffect, useRef, useState } from 'react';
import { Boxes, Check, Cloud, Copy, ExternalLink, KeyRound, Loader2, LogIn, Play, Plus, RotateCw, Search, Server, Trash2, X } from 'lucide-react';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
import { CloseButton, Description, Dialog, DialogBackdrop, DialogPanel, DialogTitle, Switch } from '@headlessui/react';
import { backdropCls, sheetPanelCls, switchCls, switchThumbCls } from '../../lib/ui';
type Provider = { id: string; name: string; category: 'oauth' | 'api_key' | 'local'; login: 'device' | 'browser' | null; account: string | null; base_url: string };
type Connection = {
    id: string;
    provider: string;
    name: string;
    base_url: string | null;
    key_hint: string | null;
    is_active: boolean;
    status: 'untested' | 'connected' | 'error';
    status_message: string | null;
    models: string[];
    disabled_models: string[];
    tested_at: string | null;
};
type DeviceLogin = { ticket: string; user_code: string; verification_uri: string; interval: number | null };
export const gql = (query: string, variables?: any) =>
    api.post('/graphql', { query, variables }).then((r) => {
        if (r.data.errors) throw new Error(r.data.errors[0]?.message);
        return r.data.data;
    }, (e) => {
        // A query the schema rejects comes back as HTTP 400: show its message, not axios's "status code 400".
        throw new Error(e.response?.data?.errors?.[0]?.message ?? e.message);
    });
const CONN = 'id provider name base_url key_hint is_active status status_message models disabled_models tested_at';
const LOAD = `query { aiProviderCatalog { id name category login account base_url } aiProviderConnections { ${CONN} } }`;
const SECTIONS = [
    { category: 'api_key', title: 'API Keys', icon: KeyRound, hint: 'Hosted APIs you connect with your own API key. The key is stored encrypted.' },
    { category: 'oauth', title: 'Subscription Logins', icon: LogIn, hint: 'Sign in with your own account. Tokens are stored encrypted and refreshed for you.' },
    { category: 'local', title: 'Local Servers', icon: Server, hint: 'Model servers the backend reaches directly. A key is optional.' },
] as const;
const STATUS_DOT = { connected: 'bg-success', error: 'bg-destructive', untested: 'bg-warning' };
const STATUS_TEXT = { connected: 'text-success', error: 'text-destructive', untested: 'text-warning', unavailable: 'text-muted-foreground' };
export const inputCls = 'w-full px-2.5 py-1.5 text-sm bg-background border border-border rounded-md text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring';
export const labelCls = 'text-xs text-muted-foreground mb-1 block';
export const iconBtn = 'p-1.5 rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40';
export const primaryBtn = 'flex items-center gap-1.5 px-3 py-1.5 text-xs bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground rounded-md';
export const secondaryBtn = 'flex items-center gap-1.5 px-3 py-1.5 text-xs bg-muted hover:bg-muted/70 text-muted-foreground rounded-md';
const subtitle = (p: Provider) => (p.category === 'oauth' ? `${p.account} sign-in` : new URL(p.base_url).host);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const hue = (id: string) => [...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
function Monogram({ provider }: { provider: Provider }) {
    const h = hue(provider.id);
    const letters = provider.name.split(/[\s.]+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    return (
        <div className="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
            style={{ background: `hsl(${h} 70% 50% / 0.15)`, color: `hsl(${h} 80% 68%)` }}>
            {letters}
        </div>
    );
}
function counts(connections: Connection[]) {
    const on = connections.filter((c) => c.is_active);
    return {
        ok: on.filter((c) => c.status === 'connected').length,
        bad: on.filter((c) => c.status === 'error').length,
        off: connections.length - on.length,
    };
}
function ProviderCard({ provider, connections, onOpen }: { provider: Provider; connections: Connection[]; onOpen: () => void }) {
    const { ok, bad, off } = counts(connections);
    return (
        <button onClick={onOpen}
            className="group text-left rounded-xl border border-border bg-card p-3 flex flex-col gap-3 transition-colors hover:border-primary/50 hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <div className="flex items-center gap-2.5 w-full min-w-0">
                <Monogram provider={provider} />
                <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-foreground truncate">{provider.name}</div>
                    <div className="text-[11px] text-muted-foreground truncate">{subtitle(provider)}</div>
                </div>
                <span className={cn('w-2 h-2 rounded-full shrink-0',
                    ok ? STATUS_DOT.connected : bad ? STATUS_DOT.error : connections.length ? 'bg-muted' : 'border border-border')} />
            </div>
            <div className="flex items-center justify-between w-full text-xs">
                {connections.length === 0 ? (
                    <span className="text-muted-foreground">No connections</span>
                ) : (
                    <span className="flex gap-2">
                        {ok > 0 && <span className={STATUS_TEXT.connected}>{ok} connected</span>}
                        {bad > 0 && <span className={STATUS_TEXT.error}>{bad} error</span>}
                        {off > 0 && <span className="text-muted-foreground">{off} off</span>}
                    </span>
                )}
                <span className="flex items-center gap-1 text-muted-foreground group-hover:text-primary"><Plus className="w-3 h-3" /> Add</span>
            </div>
        </button>
    );
}
const MODEL_FILTERS = [['all', 'All'], ['on', 'Enabled'], ['off', 'Disabled']] as const;
function ModelList({ connections, onSaved }: { connections: Connection[]; onSaved: (c: Connection) => void }) {
    const [query, setQuery] = useState('');
    const [show, setShow] = useState<'all' | 'on' | 'off'>('all');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Per-model test results, keyed connection:model; null while the test runs.
    const [tests, setTests] = useState<Record<string, { status: 'connected' | 'error' | 'unavailable'; message: string } | null>>({});
    const rows = connections.flatMap((c) => c.models.map((model) => ({ c, model, on: !c.disabled_models.includes(model) })));
    if (rows.length === 0) return null;
    const needle = query.trim().toLowerCase();
    const visible = rows.filter((r) => r.model.toLowerCase().includes(needle) && (show === 'all' || r.on === (show === 'on')));
    const active = rows.filter((r) => r.on).length;
    // One call per connection: flips every given model of it on or off.
    const setEnabled = async (targets: typeof rows, enabled: boolean) => {
        setBusy(true); setError(null);
        try {
            for (const c of connections) {
                const models = targets.filter((r) => r.c.id === c.id).map((r) => r.model);
                if (models.length === 0) continue;
                onSaved((await gql(`mutation($id:ID!,$m:[String!]!,$e:Boolean!){ setAiProviderModelsEnabled(id:$id, models:$m, enabled:$e){ ${CONN} } }`,
                    { id: c.id, m: models, e: enabled })).setAiProviderModelsEnabled);
            }
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusy(false);
        }
    };
    const testModel = async (c: Connection, model: string) => {
        const key = `${c.id}:${model}`;
        setTests((t) => ({ ...t, [key]: null }));
        let result;
        try {
            result = (await gql(`mutation($id:ID!,$m:String!){ testAiProviderModel(id:$id, model:$m){ status message connection { ${CONN} } } }`, { id: c.id, m: model })).testAiProviderModel;
            if (result.connection) onSaved(result.connection);
        } catch (e: any) {
            result = { status: 'error' as const, message: e.message };
        }
        setTests((t) => ({ ...t, [key]: result }));
    };
    return (
        <section className="pt-3 space-y-3">
            <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <Boxes className="w-3.5 h-3.5" /> Available Models
                </h3>
                <span className="text-xs text-muted-foreground"><span className="text-foreground font-medium">{active}</span>/{rows.length} active</span>
            </div>
            {error && <div className="p-2.5 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
            <div className="flex items-center gap-2 flex-wrap">
                <div className="relative flex-1 min-w-[160px]">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter models…" aria-label="Filter models" className={cn(inputCls, 'pl-8')} />
                </div>
                <div className="flex rounded-md border border-border overflow-hidden">
                    {MODEL_FILTERS.map(([value, label]) => (
                        <button key={value} onClick={() => setShow(value)} aria-pressed={show === value}
                            className={cn('px-2.5 py-1.5 text-xs', show === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
                            {label}
                        </button>
                    ))}
                </div>
                <button onClick={() => setEnabled(visible, true)} disabled={busy || visible.length === 0} className={secondaryBtn}>Enable all</button>
                <button onClick={() => setEnabled(visible, false)} disabled={busy || visible.length === 0} className={secondaryBtn}>Disable all</button>
            </div>
            {visible.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-muted-foreground rounded-lg border border-dashed border-border">No models match.</p>
            ) : (
                <ul className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
                    {visible.map((r) => {
                        const key = `${r.c.id}:${r.model}`;
                        const t = tests[key];
                        return (
                        <li key={key} className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 min-w-0">
                            <div className="min-w-0 flex-1">
                                <div className={cn('text-xs font-mono truncate', r.on ? 'text-foreground' : 'text-muted-foreground line-through')} title={r.model}>{r.model}</div>
                                {connections.length > 1 && <div className="text-[11px] text-muted-foreground truncate">{r.c.name}</div>}
                                {t && <div className={cn('text-[11px] truncate', STATUS_TEXT[t.status])} title={t.message}>{{ connected: '✓ ', error: '✗ ', unavailable: '⊘ ' }[t.status]}{t.message}</div>}
                            </div>
                            <button onClick={() => testModel(r.c, r.model)} disabled={t === null} title="Test model" aria-label={`Test ${r.model}`} className={cn(iconBtn, 'hover:text-primary')}>
                                {t === null ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                            </button>
                            {/[:-]cloud$/.test(r.model) && <Cloud className="w-3.5 h-3.5 shrink-0 text-muted-foreground" aria-label="Cloud model" />}
                            <button onClick={() => navigator.clipboard?.writeText(r.model)} title="Copy model id" aria-label={`Copy ${r.model}`} className={iconBtn}>
                                <Copy className="w-3.5 h-3.5" />
                            </button>
                            <Switch checked={r.on} disabled={busy} onChange={() => setEnabled([r], !r.on)}
                                aria-label={`${r.on ? 'Disable' : 'Enable'} ${r.model}`} className={switchCls}><span className={switchThumbCls} /></Switch>
                        </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
function ProviderSheet({ provider, connections, onSaved, onDeleted }: {
    provider: Provider; connections: Connection[]; onSaved: (c: Connection) => void; onDeleted: (id: string) => void;
}) {
    const oauth = provider.category === 'oauth';
    const local = provider.category === 'local';
    const [form, setForm] = useState({ name: '', api_key: '', base_url: provider.base_url });
    const [adding, setAdding] = useState(connections.length === 0);
    const [device, setDevice] = useState<DeviceLogin | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const stopped = useRef(false);
    useEffect(() => () => { stopped.current = true; }, []);
    const run = async (key: string, fn: () => Promise<void>) => {
        setBusy(key); setError(null);
        try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(null); }
    };
    const addLocal = () => run('add', async () => {
        const d = await gql(
            `mutation($p:String!,$n:String,$k:String,$u:String){ createAiProviderConnection(provider:$p, name:$n, api_key:$k, base_url:$u){ ${CONN} } }`,
            { p: provider.id, n: form.name.trim() || null, k: form.api_key.trim() || null, u: form.base_url.trim() || null }
        );
        onSaved(d.createAiProviderConnection);
        setForm({ name: '', api_key: '', base_url: provider.base_url });
        setAdding(false);
    });
    // Device sign-in: show the code, then poll until it's approved; browser sign-in: leave for the vendor's page.
    const connect = async () => {
        setBusy('add'); setError(null); stopped.current = false;
        try {
            const d = (await gql(`mutation($p:String!,$n:String,$r:String){ startAiProviderLogin(provider:$p, name:$n, return_to:$r){ ticket user_code verification_uri interval auth_url } }`,
                { p: provider.id, n: form.name.trim() || null, r: window.location.href })).startAiProviderLogin;
            if (d.auth_url) return window.location.assign(d.auth_url);
            setBusy(null);
            setDevice(d);
            let interval = d.interval || 5;
            while (!stopped.current) {
                await sleep(interval * 1000);
                if (stopped.current) break;
                const p = (await gql(`mutation($t:String!){ pollAiProviderLogin(ticket:$t){ status interval connection { ${CONN} } } }`, { t: d.ticket })).pollAiProviderLogin;
                if (p.status === 'connected') {
                    onSaved(p.connection);
                    setForm({ ...form, name: '' });
                    setAdding(false);
                    break;
                }
                interval = Math.max(interval, p.interval || 0);
            }
        } catch (e: any) {
            setError(e.message);
            setBusy(null);
        } finally {
            setDevice(null);
        }
    };
    const cancelDevice = () => { stopped.current = true; setDevice(null); };
    const test = (c: Connection) => run(c.id, async () => {
        onSaved((await gql(`mutation($id:ID!){ testAiProviderConnection(id:$id){ ${CONN} } }`, { id: c.id })).testAiProviderConnection);
    });
    const toggle = (c: Connection) => run(c.id, async () => {
        onSaved((await gql(`mutation($id:ID!,$a:Boolean!){ setAiProviderConnectionActive(id:$id, is_active:$a){ ${CONN} } }`, { id: c.id, a: !c.is_active })).setAiProviderConnectionActive);
    });
    const remove = (c: Connection) => {
        if (!confirm(`Delete connection "${c.name}"?`)) return;
        run(c.id, async () => {
            await gql(`mutation($id:ID!){ deleteAiProviderConnection(id:$id) }`, { id: c.id });
            onDeleted(c.id);
        });
    };
    return (
        <DialogPanel transition className={cn(sheetPanelCls, 'sm:max-w-2xl')}>
            <CloseButton aria-label="Close" className="absolute right-4 top-4 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="w-4 h-4" /></CloseButton>
            <div className="flex flex-col gap-0.5 p-4 border-b border-border pr-12">
                <div className="flex items-center gap-3">
                    <Monogram provider={provider} />
                    <div className="min-w-0">
                        <DialogTitle className="font-heading text-lg font-medium text-foreground">{provider.name}</DialogTitle>
                        <Description className="text-xs text-muted-foreground">
                            {connections.length} {connections.length === 1 ? 'connection' : 'connections'} · {oauth ? `Sign in with ${provider.account}` : local ? 'OpenAI API format' : 'API key'}
                        </Description>
                    </div>
                </div>
            </div>
            <div className="flex-1 overflow-auto p-4 space-y-3">
                {error && <div className="p-2.5 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
                <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-muted-foreground">Connections</h3>
                    {!adding && (
                        <button onClick={() => setAdding(true)} className="flex items-center gap-1.5 px-2.5 py-1 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-md">
                            <Plus className="w-3.5 h-3.5" /> Add
                        </button>
                    )}
                </div>
                {adding && device && (
                    <div className="rounded-lg border border-primary/40 bg-muted/30 p-3 space-y-2.5">
                        <p className="text-xs text-muted-foreground">Open the {provider.account} page, sign in, and approve this code:</p>
                        <div className="flex items-center gap-2">
                            <code className="text-lg font-mono font-semibold tracking-widest text-foreground">{device.user_code}</code>
                            <button onClick={() => navigator.clipboard?.writeText(device.user_code)} title="Copy code" aria-label="Copy code" className={iconBtn}>
                                <Copy className="w-3.5 h-3.5" />
                            </button>
                        </div>
                        <a href={device.verification_uri} target="_blank" rel="noreferrer" className={cn(primaryBtn, 'w-fit')}>
                            Open {provider.account} <ExternalLink className="w-3 h-3" />
                        </a>
                        <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Waiting for approval…</span>
                            <button onClick={cancelDevice} className={secondaryBtn}><X className="w-3 h-3" /> Cancel</button>
                        </div>
                    </div>
                )}
                {adding && !device && (
                    <form onSubmit={(e) => { e.preventDefault(); oauth ? connect() : addLocal(); }} className="rounded-lg border border-primary/40 bg-muted/30 p-3 space-y-2.5">
                        <label className="block">
                            <span className={labelCls}>Name</span>
                            <input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={100}
                                placeholder={oauth ? `Defaults to your ${provider.account} account` : local ? 'Defaults to the server host' : `Defaults to ${provider.name}`} className={inputCls} />
                        </label>
                        {local && (
                            <label className="block">
                                <span className={labelCls}>Base URL *</span>
                                <input required type="url" value={form.base_url} onChange={(e) => setForm({ ...form, base_url: e.target.value })}
                                    placeholder="http://localhost:11434/v1" className={cn(inputCls, 'font-mono text-xs')} />
                            </label>
                        )}
                        {!oauth && (
                            <label className="block">
                                <span className={labelCls}>API key {local ? '(optional)' : '*'}</span>
                                <input type="password" required={!local} autoComplete="off" value={form.api_key}
                                    onChange={(e) => setForm({ ...form, api_key: e.target.value })} className={cn(inputCls, 'font-mono text-xs')} />
                            </label>
                        )}
                        <div className="flex gap-2 pt-0.5">
                            <button type="submit" disabled={busy === 'add'} className={primaryBtn}>
                                {busy === 'add' ? <Loader2 className="w-3 h-3 animate-spin" /> : oauth ? <LogIn className="w-3 h-3" /> : <Check className="w-3 h-3" />}
                                {oauth ? `Connect with ${provider.account}` : busy === 'add' ? 'Testing…' : 'Test & save'}
                            </button>
                            {connections.length > 0 && (
                                <button type="button" onClick={() => setAdding(false)} className={secondaryBtn}><X className="w-3 h-3" /> Cancel</button>
                            )}
                        </div>
                    </form>
                )}
                {connections.map((c) => (
                    <div key={c.id} className="rounded-lg border border-border bg-card p-3">
                        <div className="flex items-center gap-2 min-w-0">
                            <span className={cn('w-2 h-2 rounded-full shrink-0', c.is_active ? STATUS_DOT[c.status] : 'bg-muted')} />
                            <span className={cn('text-sm font-medium truncate', c.is_active ? 'text-foreground' : 'text-muted-foreground line-through')}>{c.name}</span>
                            {c.key_hint && <span className="text-[11px] font-mono text-muted-foreground shrink-0">{c.key_hint}</span>}
                            <div className="ml-auto flex items-center gap-1 shrink-0">
                                <button onClick={() => test(c)} disabled={busy === c.id} title="Test" aria-label={`Test ${c.name}`} className={cn(iconBtn, 'hover:text-primary')}>
                                    <RotateCw className={cn('w-3.5 h-3.5', busy === c.id && 'animate-spin')} />
                                </button>
                                <Switch checked={c.is_active} disabled={busy === c.id} onChange={() => toggle(c)}
                                    aria-label={`${c.is_active ? 'Disable' : 'Enable'} ${c.name}`} className={switchCls}><span className={switchThumbCls} /></Switch>
                                <button onClick={() => remove(c)} disabled={busy === c.id} title="Delete" aria-label={`Delete ${c.name}`} className={cn(iconBtn, 'hover:text-destructive')}>
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        </div>
                        {c.base_url && <p className="mt-1 text-[11px] font-mono text-muted-foreground truncate">{c.base_url}</p>}
                        <p className={cn('mt-1 text-xs', STATUS_TEXT[c.status])}>
                            {c.status_message ?? 'Not tested yet'}
                            {c.tested_at && <span className="text-muted-foreground"> · {new Date(c.tested_at).toLocaleString()}</span>}
                        </p>
                    </div>
                ))}
                <ModelList connections={connections} onSaved={onSaved} />
            </div>
        </DialogPanel>
    );
}
export function ProvidersManagement() {
    const [catalog, setCatalog] = useState<Provider[]>([]);
    const [connections, setConnections] = useState<Connection[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [configuredOnly, setConfiguredOnly] = useState(false);
    const [openId, setOpenId] = useState<string | null>(null);
    useEffect(() => {
        (async () => {
            // Back from a browser sign-in: the callback put the result in the URL fragment.
            const back = new URLSearchParams(window.location.hash.slice(1));
            const ticket = back.get('oauth_state');
            if (ticket) {
                history.replaceState(null, '', window.location.pathname + window.location.search);
                const code = back.get('oauth_code');
                try {
                    if (!code) throw new Error(`Sign-in cancelled (${back.get('oauth_error')})`);
                    setNotice('Finishing sign-in…');
                    const c = (await gql(`mutation($t:String!,$c:String!){ completeAiProviderLogin(ticket:$t, code:$c){ ${CONN} } }`, { t: ticket, c: code })).completeAiProviderLogin;
                    setNotice(`${c.name} connected`);
                    setOpenId(c.provider);
                } catch (e: any) {
                    setNotice(null);
                    setError(e.message);
                }
            }
            try {
                const d = await gql(LOAD);
                setCatalog(d.aiProviderCatalog);
                setConnections(d.aiProviderConnections);
            } catch (e: any) {
                setError(e.message);
            } finally {
                setLoading(false);
            }
        })();
    }, []);
    const connectionsOf = (id: string) => connections.filter((c) => c.provider === id);
    const configured = catalog.filter((p) => connectionsOf(p.id).length > 0);
    const needle = query.trim().toLowerCase();
    const visible = (configuredOnly ? configured : catalog).filter((p) => p.name.toLowerCase().includes(needle));
    const open = catalog.find((p) => p.id === openId) ?? null;
    const saved = (c: Connection) => setConnections((cs) => (cs.some((x) => x.id === c.id) ? cs.map((x) => (x.id === c.id ? c : x)) : [...cs, c]));
    const deleted = (id: string) => setConnections((cs) => cs.filter((x) => x.id !== id));
    return (
        <div className="flex-1 overflow-auto">
            <div className="p-6 space-y-6">
                <div className="flex items-end justify-between gap-4 flex-wrap">
                    <div>
                        <h1 className="text-xl font-semibold text-foreground">Providers</h1>
                        <p className="text-xs text-muted-foreground mt-0.5">Connect the model providers your MCP server can route requests to.</p>
                    </div>
                    {!loading && !error && (
                        <p className="text-xs text-muted-foreground">
                            <span className="text-foreground font-medium">{configured.length}</span>/{catalog.length} providers configured ·{' '}
                            <span className="text-foreground font-medium">{connections.length}</span> {connections.length === 1 ? 'connection' : 'connections'}
                        </p>
                    )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search providers…" aria-label="Search providers" className={cn(inputCls, 'pl-8')} />
                    </div>
                    {([['All', false, catalog.length], ['Configured', true, configured.length]] as const).map(([label, value, n]) => (
                        <button key={label} onClick={() => setConfiguredOnly(value)} aria-pressed={configuredOnly === value}
                            className={cn('px-3 py-1.5 text-xs rounded-full border transition-colors',
                                configuredOnly === value ? 'bg-primary border-primary text-primary-foreground' : 'border-border text-muted-foreground hover:text-foreground')}>
                            {label} <span className="opacity-70">{n}</span>
                        </button>
                    ))}
                </div>
                {notice && <div className="p-3 text-sm text-success bg-success/10 border border-success/30 rounded-lg">{notice}</div>}
                {error && <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
                {loading ? (
                    <div className="flex items-center justify-center h-40"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : visible.length === 0 && catalog.length > 0 ? (
                    <div className="px-4 py-12 text-center text-sm text-muted-foreground rounded-xl border border-dashed border-border">
                        {configuredOnly && !needle ? 'No providers configured yet — pick one from All.' : `No providers match "${query}".`}
                    </div>
                ) : SECTIONS.map(({ category, title, icon: Icon, hint }) => {
                    const items = visible.filter((p) => p.category === category);
                    if (items.length === 0) return null;
                    const all = catalog.filter((p) => p.category === category);
                    return (
                        <section key={category} className="space-y-3">
                            <div>
                                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                                    <Icon className="w-4 h-4 text-primary" /> {title}
                                    <span className="text-xs font-normal text-muted-foreground">
                                        {all.filter((p) => connectionsOf(p.id).length > 0).length}/{all.length}
                                    </span>
                                </h2>
                                <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>
                            </div>
                            <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
                                {items.map((p) => (
                                    <ProviderCard key={p.id} provider={p} connections={connectionsOf(p.id)} onOpen={() => setOpenId(p.id)} />
                                ))}
                            </div>
                        </section>
                    );
                })}
            </div>
            <Dialog open={!!open} onClose={() => setOpenId(null)} className="relative z-50">
                <DialogBackdrop transition className={backdropCls} />
                {open && <ProviderSheet key={open.id} provider={open} connections={connectionsOf(open.id)} onSaved={saved} onDeleted={deleted} />}
            </Dialog>
        </div>
    );
}
