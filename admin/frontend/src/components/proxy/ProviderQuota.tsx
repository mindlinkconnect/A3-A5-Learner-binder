import { useEffect, useRef, useState } from 'react';
import { Gauge, Infinity as InfinityIcon, Loader2, RotateCw, Search } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, secondaryBtn } from '@tracker/ui/components/proxy/ProvidersManagement.tsx';
type Quota = { name: string; model: string | null; used: number | null; limit: number | null; remaining: number; unlimited: boolean; resets_at: string | null };
type Row = {
    connection: { id: string; provider: string; name: string; models: string[]; disabled_models: string[] };
    plan: string | null;
    message: string | null;
    quotas: Quota[];
};
type Provider = { id: string; name: string; category: string };
const LOAD = `query { aiProviderCatalog { id name category } aiProviderQuotas {
    connection { id provider name models disabled_models } plan message
    quotas { name model used limit remaining unlimited resets_at } } }`;
const LOW = 0.2;
const AUTO: [number, string][] = [[0, 'Auto refresh: off'], [5, 'Every 5s'], [10, 'Every 10s'], [30, 'Every 30s'], [60, 'Every 1m'], [300, 'Every 5m'], [600, 'Every 10m'], [1800, 'Every 30m']];
const AUTO_KEY = 'provider-quota-auto-refresh';
const fmt = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
function resetsIn(at: string) {
    const mins = (new Date(at).getTime() - Date.now()) / 60_000;
    if (mins <= 0) return 'resetting now';
    const [n, unit]: [number, Intl.RelativeTimeFormatUnit] = mins < 60 ? [mins, 'minute'] : mins < 48 * 60 ? [mins / 60, 'hour'] : [mins / 1440, 'day'];
    return `resets ${rtf.format(Math.round(n), unit)}`;
}
const tone = (q: Quota) => (q.unlimited || q.remaining > 0.5 ? 'emerald' : q.remaining > LOW ? 'amber' : 'red');
const BAR = { emerald: 'bg-success', amber: 'bg-warning', red: 'bg-destructive' };
const TEXT = { emerald: 'text-success', amber: 'text-warning', red: 'text-destructive' };
function QuotaBar({ q }: { q: Quota }) {
    const t = tone(q);
    const pct = Math.round(q.remaining * 100);
    return (
        <li className="space-y-1">
            <div className="flex items-baseline gap-2 text-xs">
                <span className="text-foreground truncate" title={q.model ?? undefined}>{q.name}</span>
                {q.model && q.model !== q.name && <span className="font-mono text-[10px] text-muted-foreground truncate">{q.model}</span>}
                <span className={cn('ml-auto shrink-0 tabular-nums', TEXT[t])}>
                    {q.unlimited ? <InfinityIcon className="w-3.5 h-3.5 inline" aria-label="Unlimited" /> : `${pct}% left`}
                </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden" role="meter" aria-label={`${q.name} left`}
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={q.unlimited ? 100 : pct}>
                <div className={cn('h-full rounded-full', BAR[t])} style={{ width: `${q.unlimited ? 100 : pct}%` }} />
            </div>
            <div className="flex gap-2 text-[11px] text-muted-foreground tabular-nums">
                {q.unlimited ? <span>Unlimited</span> : q.limit != null && <span>{fmt.format(Math.max(0, q.used ?? 0))} / {fmt.format(q.limit)} used</span>}
                {q.resets_at && <span className="ml-auto">{resetsIn(q.resets_at)}</span>}
            </div>
        </li>
    );
}
function ConnectionCard({ row, provider, filter }: { row: Row; provider: Provider; filter: string }) {
    const enabled = row.connection.models.filter((m) => !row.connection.disabled_models.includes(m));
    const shared = row.quotas.filter((q) => !q.model);
    const perModel = row.quotas.filter((q) => q.model && (!filter || `${q.name} ${q.model}`.toLowerCase().includes(filter)));
    return (
        <div className="rounded-xl border border-border bg-card p-3 flex flex-col gap-3">
            <div className="flex items-start gap-2.5">
                <Gauge className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-foreground truncate">{row.connection.name}</div>
                    <div className="text-[11px] text-muted-foreground truncate">{[provider.name, row.plan].filter(Boolean).join(' · ')}</div>
                </div>
            </div>
            {row.message && <p className={cn('text-xs', provider.category === 'oauth' && !row.quotas.length ? 'text-destructive' : 'text-muted-foreground')}>{row.message}</p>}
            {shared.length > 0 && (
                <div className="space-y-2">
                    <ul className="space-y-2.5">{shared.map((q) => <QuotaBar key={q.name} q={q} />)}</ul>
                    {enabled.length > 0 && (
                        <details className="text-[11px] text-muted-foreground">
                            <summary className="cursor-pointer hover:text-foreground">Shared by {enabled.length} enabled {enabled.length === 1 ? 'model' : 'models'}</summary>
                            <p className="mt-1 font-mono break-words">{enabled.join(', ')}</p>
                        </details>
                    )}
                </div>
            )}
            {perModel.length > 0 && (
                <div className="space-y-2">
                    <div className="text-[11px] text-muted-foreground">Per model</div>
                    <ul className="space-y-2.5">
                        {[...perModel].sort((a, b) => a.remaining - b.remaining).map((q) => <QuotaBar key={q.model} q={q} />)}
                    </ul>
                </div>
            )}
        </div>
    );
}
function Tile({ label, value, className }: { label: string; value: number; className?: string }) {
    return (
        <div className="rounded-xl border border-border bg-card px-4 py-3">
            <div className="text-[11px] text-muted-foreground">{label}</div>
            <div className={cn('text-2xl font-semibold tabular-nums text-foreground', className)}>{value}</div>
        </div>
    );
}
type Usage = { api_key_id: string; name: string; key_hint: string; workspace_name: string | null; combo_id: string | null; combo_name: string | null; model: string | null; calls: number; input_tokens: number | null; output_tokens: number | null; tokens: number; last_call_at: string | null };
const USAGE = `query($hours: Int) { aiTokenUsage(hours: $hours) { api_key_id name key_hint workspace_name combo_id combo_name model calls input_tokens output_tokens tokens last_call_at } }`;
type Source = { api_key_id: string; name: string; key_hint: string; workspace_name: string | null; feature: string | null; route: string | null; code: string | null; calls: number; tokens: number; max_tokens: number };
const SOURCES = `query($hours: Int) { aiTokenSources(hours: $hours) { api_key_id name key_hint workspace_name feature route code calls tokens max_tokens } }`;
/** Which endpoint and code spent the tokens; shares the period, refresh and filter of the usage table above it. */
function TokenSources({ tick, hours, filter }: { tick: number; hours: number | null; filter: string }) {
    const [rows, setRows] = useState<Source[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        if (!tick) return;
        let stale = false;
        gql(SOURCES, { hours })
            .then((d) => { if (!stale) { setRows(d.aiTokenSources); setError(null); } })
            .catch((e) => { if (!stale) { setRows(null); setError(e.message); } });
        return () => { stale = true; };
    }, [tick, hours]);
    const shown = (rows ?? []).filter((r) => !filter || `${r.name} ${r.workspace_name ?? ''} ${r.feature ?? ''} ${r.route ?? ''} ${r.code ?? ''}`.toLowerCase().includes(filter));
    const th = 'px-3 py-2 font-medium';
    const td = 'px-3 py-2 align-top';
    return (
        <section className="space-y-2">
            <div>
                <h2 className="text-sm font-medium text-foreground">Top token sources</h2>
                <p className="text-xs text-muted-foreground">The endpoint and code behind the calls, most tokens first. Apps report these with the current PHP SDK or widget; calls from before that show as not recorded.</p>
            </div>
            {error ? <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>
                : !rows ? <Loader2 className="w-5 h-5 animate-spin text-indigo-400" aria-label="Loading" />
                : !shown.length ? <p className="text-sm text-muted-foreground">{rows.length ? `No source matches “${filter}”.` : 'No calls in this period.'}</p>
                : (
                    <div className="rounded-xl border border-border bg-card overflow-x-auto">
                        <table className="w-full text-sm text-foreground tabular-nums">
                            <thead className="text-[11px] text-muted-foreground text-left">
                                <tr>
                                    <th className={th}>System</th><th className={th}>Feature</th><th className={th}>Endpoint and code</th>
                                    <th className={cn(th, 'text-right')}>Calls</th><th className={cn(th, 'text-right')}>Average</th>
                                    <th className={cn(th, 'text-right')}>Largest</th><th className={cn(th, 'text-right')}>Tokens</th>
                                </tr>
                            </thead>
                            <tbody>
                                {shown.map((r) => (
                                    <tr key={[r.api_key_id, r.feature, r.route, r.code].join('|')} className="border-t border-border">
                                        <td className={td}>{r.name} <span className="text-[11px] text-muted-foreground">{[`…${r.key_hint}`, r.workspace_name].filter(Boolean).join(' · ')}</span></td>
                                        <td className={td}>{r.feature ?? 'Not recorded'}</td>
                                        <td className={td}>
                                            <div className="break-all">{r.route ?? '—'}</div>
                                            {r.code && <div className="font-mono text-xs text-muted-foreground break-all">{r.code}</div>}
                                        </td>
                                        <td className={cn(td, 'text-right')}>{fmt.format(r.calls)}</td>
                                        <td className={cn(td, 'text-right')}>{fmt.format(Math.round(r.tokens / r.calls))}</td>
                                        <td className={cn(td, 'text-right')}>{fmt.format(r.max_tokens)}</td>
                                        <td className={cn(td, 'text-right')}>{fmt.format(r.tokens)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
        </section>
    );
}
const RANGES: [number | null, string][] = [[24, '24 hours'], [168, '7 days'], [720, '30 days'], [null, 'All time']];
/** Tokens per connected system (API key). tick: goes up on each refresh of the page. */
function TokenUsage({ tick, filter }: { tick: number; filter: string }) {
    const [hours, setHours] = useState<number | null>(720);
    const [rows, setRows] = useState<Usage[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        if (!tick) return;
        let stale = false;
        gql(USAGE, { hours })
            .then((d) => { if (!stale) { setRows(d.aiTokenUsage); setError(null); } })
            .catch((e) => { if (!stale) { setRows(null); setError(e.message); } });
        return () => { stale = true; };
    }, [tick, hours]);
    const shown = (rows ?? []).filter((r) => !filter || `${r.name} ${r.workspace_name ?? ''} ${r.combo_name ?? ''} ${r.model ?? ''}`.toLowerCase().includes(filter));
    const total = shown.reduce((n, r) => n + r.tokens, 0);
    const th = 'px-3 py-2 font-medium';
    const td = 'px-3 py-2';
    return (
        <>
        <section className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1">
                    <h2 className="text-sm font-medium text-foreground">Token usage by system</h2>
                    <p className="text-xs text-muted-foreground">AI tokens each API key used through MCP and the proxy. Estimated when a provider doesn't report usage. A call that used several models counts once for each; older calls have no model or input/output split.</p>
                </div>
                <select className={cn(inputCls, 'w-auto py-1 text-xs')} value={hours ?? ''} aria-label="Usage period"
                    onChange={(e) => { setRows(null); setHours(e.target.value ? Number(e.target.value) : null); }}>
                    {RANGES.map(([h, label]) => <option key={label} value={h ?? ''}>{label}</option>)}
                </select>
            </div>
            {error ? <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>
                : !rows ? <Loader2 className="w-5 h-5 animate-spin text-indigo-400" aria-label="Loading" />
                : !shown.length ? <p className="text-sm text-muted-foreground">{rows.length ? `No system matches “${filter}”.` : 'No API keys yet. Add one per system on the API Keys page.'}</p>
                : (
                    <div className="rounded-xl border border-border bg-card overflow-x-auto">
                        <table className="w-full text-sm text-foreground tabular-nums">
                            <thead className="text-[11px] text-muted-foreground text-left">
                                <tr>
                                    <th className={th}>System</th><th className={th}>Combo</th><th className={th}>Model</th>
                                    <th className={cn(th, 'text-right')}>Calls</th><th className={cn(th, 'text-right')}>Input</th>
                                    <th className={cn(th, 'text-right')}>Output</th><th className={cn(th, 'text-right')}>Tokens</th>
                                    <th className={th}>Share</th><th className={th}>Last call</th>
                                </tr>
                            </thead>
                            <tbody>
                                {shown.map((r) => {
                                    const pct = total ? Math.round((r.tokens / total) * 100) : 0;
                                    return (
                                        <tr key={`${r.api_key_id}:${r.combo_id}:${r.model}`} className="border-t border-border">
                                            <td className={td}>{r.name} <span className="text-[11px] text-muted-foreground">{[`…${r.key_hint}`, r.workspace_name].filter(Boolean).join(' · ')}</span></td>
                                            <td className={td}>{r.combo_name ?? '—'}</td>
                                            <td className={cn(td, 'font-mono text-xs')}>{r.model ?? (r.calls ? 'Not recorded' : '—')}</td>
                                            <td className={cn(td, 'text-right')}>{fmt.format(r.calls)}</td>
                                            <td className={cn(td, 'text-right')}>{r.input_tokens == null ? '—' : fmt.format(r.input_tokens)}</td>
                                            <td className={cn(td, 'text-right')}>{r.output_tokens == null ? '—' : fmt.format(r.output_tokens)}</td>
                                            <td className={cn(td, 'text-right')}>{fmt.format(r.tokens)}</td>
                                            <td className={td}>
                                                <div className="flex items-center gap-2">
                                                    <div className="h-1.5 w-24 rounded-full bg-muted overflow-hidden" aria-hidden="true"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} /></div>
                                                    {pct}%
                                                </div>
                                            </td>
                                            <td className={cn(td, 'whitespace-nowrap')}>{r.last_call_at ? new Date(r.last_call_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot>
                                <tr className="border-t border-border font-medium">
                                    <td className={td} colSpan={4}>Total</td>
                                    <td className={cn(td, 'text-right')}>{fmt.format(shown.reduce((n, r) => n + (r.input_tokens ?? 0), 0))}</td>
                                    <td className={cn(td, 'text-right')}>{fmt.format(shown.reduce((n, r) => n + (r.output_tokens ?? 0), 0))}</td>
                                    <td className={cn(td, 'text-right')}>{fmt.format(total)}</td>
                                    <td colSpan={2} />
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                )}
        </section>
        <TokenSources tick={tick} hours={hours} filter={filter} />
        </>
    );
}
export function ProviderQuota() {
    const [rows, setRows] = useState<Row[]>([]);
    const [catalog, setCatalog] = useState<Record<string, Provider>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [checkedAt, setCheckedAt] = useState<Date | null>(null);
    const [query, setQuery] = useState('');
    const [every, setEvery] = useState(0);
    const [tick, setTick] = useState(0);
    const inFlight = useRef(false);
    const load = () => {
        if (inFlight.current) return;
        inFlight.current = true;
        setLoading(true); setError(null); setTick((t) => t + 1);
        gql(LOAD)
            .then((d) => {
                setCatalog(Object.fromEntries(d.aiProviderCatalog.map((p: Provider) => [p.id, p])));
                setRows(d.aiProviderQuotas);
                setCheckedAt(new Date());
            })
            .catch((e) => setError(e.message))
            .finally(() => { inFlight.current = false; setLoading(false); });
    };
    useEffect(() => {
        load();
        try { setEvery(Number(localStorage.getItem(AUTO_KEY)) || 0); } catch { }
    }, []);
    // Skips a tick while the last check is still running or the tab is hidden.
    useEffect(() => {
        if (!every) return;
        const t = setInterval(() => !document.hidden && load(), every * 1000);
        return () => clearInterval(t);
    }, [every]);
    const pickEvery = (s: number) => {
        setEvery(s);
        try { localStorage.setItem(AUTO_KEY, String(s)); } catch { }
    };
    const info = (id: string): Provider => catalog[id] ?? { id, name: id, category: '' };
    const all = rows.flatMap((r) => r.quotas).filter((q) => !q.unlimited);
    const filter = query.trim().toLowerCase();
    // A connection matches on its own name/provider (shows everything) or on one of its per-model quotas.
    const visible = rows.filter((r) => !filter
        || `${r.connection.name} ${info(r.connection.provider).name}`.toLowerCase().includes(filter)
        || r.quotas.some((q) => q.model && `${q.name} ${q.model}`.toLowerCase().includes(filter)));
    const cardFilter = (r: Row) => (`${r.connection.name} ${info(r.connection.provider).name}`.toLowerCase().includes(filter) ? '' : filter);
    const providers = [...new Set(visible.map((r) => r.connection.provider))];
    return (
        <div className="flex-1 overflow-auto">
            <div className="p-6 space-y-6">
                <div className="flex items-start gap-3">
                    <div className="flex-1">
                        <h1 className="text-xl font-semibold text-foreground">Provider Quota</h1>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            How much of each subscription is left, asked live from the provider. Some quotas are shared by all of a connection's models; others are per model.
                            {checkedAt && ` Checked ${checkedAt.toLocaleTimeString()}.`}
                        </p>
                    </div>
                    <select className={cn(inputCls, 'w-auto py-1 text-xs')} value={every} onChange={(e) => pickEvery(Number(e.target.value))} aria-label="Auto refresh">
                        {AUTO.map(([s, label]) => <option key={s} value={s}>{label}</option>)}
                    </select>
                    <button className={secondaryBtn} onClick={load} disabled={loading}>
                        <RotateCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} /> Refresh
                    </button>
                </div>
                {error && <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
                {loading && !rows.length ? (
                    <div className="flex items-center justify-center h-24"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : rows.length === 0 ? (
                    !error && <div className="px-4 py-8 text-center text-sm text-muted-foreground rounded-xl border border-dashed border-border">No switched-on connections. Add one on the Provider page.</div>
                ) : (
                    <>
                        <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
                            <Tile label="Connections" value={rows.length} />
                            <Tile label="Limits tracked" value={all.length} />
                            <Tile label={`Low (under ${LOW * 100}%)`} value={all.filter((q) => q.remaining > 0 && q.remaining <= LOW).length} className="text-warning" />
                            <Tile label="Used up" value={all.filter((q) => q.remaining <= 0).length} className="text-destructive" />
                        </div>
                        <div className="relative max-w-xs">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <input className={cn(inputCls, 'pl-8')} placeholder="Filter by provider, model or system" value={query}
                                onChange={(e) => setQuery(e.target.value)} aria-label="Filter by provider, model or system" />
                        </div>
                        {providers.length === 0 && <p className="text-sm text-muted-foreground">No provider matches “{query}”.</p>}
                        {providers.map((p) => (
                            <section key={p} className="space-y-2">
                                <h2 className="text-sm font-medium text-foreground">{info(p).name}</h2>
                                <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
                                    {visible.filter((r) => r.connection.provider === p).map((r) => (
                                        <ConnectionCard key={r.connection.id} row={r} provider={info(p)} filter={cardFilter(r)} />
                                    ))}
                                </div>
                            </section>
                        ))}
                    </>
                )}
                <TokenUsage tick={tick} filter={rows.length ? filter : ''} />
            </div>
        </div>
    );
}
