import { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Loader2, Plus, Ticket, Trash2 } from 'lucide-react';
import { gql, iconBtn, inputCls, primaryBtn } from './ProvidersManagement';
import { cn } from '../../lib/utils';
type Usage = { combo_id: string; combo_name: string; label: string; used: number; tokens: number; resets_at: string | null };
type ApiKey = { id: string; name: string; key_hint: string; usage_plan_id: string | null; usage_plan_name: string | null; workspace_name: string | null; first_used_at: string | null; usage: Usage[]; created_at: string };
type Plan = { id: string; name: string };
const KEY = 'id name key_hint usage_plan_id usage_plan_name workspace_name first_used_at created_at usage { combo_id combo_name label used tokens resets_at }';
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const fmt = new Intl.NumberFormat();
function resetsIn(iso: string) {
    const min = Math.max(1, Math.ceil((Date.parse(iso) - Date.now()) / 60_000));
    const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
    if (d) return `${d}d${h ? ` ${h}h` : ''}`;
    return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
}
export function UsageBars({ k, className = 'pl-7' }: { k: Pick<ApiKey, 'usage' | 'first_used_at'>; className?: string }) {
    if (!k.usage.length) return null;
    const combos = [...new Set(k.usage.map((u) => u.combo_id))];
    return (
        <div className={`grid gap-4 sm:grid-cols-2 ${className}`}>
            {combos.map((id) => {
                const bars = k.usage.filter((u) => u.combo_id === id);
                return (
                    <div key={id} className="space-y-3">
                        <div className="text-[11px] font-medium text-muted-foreground">{bars[0].combo_name}</div>
                        {bars.map((u) => {
                            const pct = Math.min(100, Math.round((u.used / u.tokens) * 100));
                            return (
                                <div key={u.label} className="space-y-1">
                                    <div className="flex items-baseline text-sm text-foreground">
                                        <span className="flex-1">{u.label}</span>
                                        <span title={`${fmt.format(u.used)} of ${fmt.format(u.tokens)} tokens`}>{pct}%</span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-muted overflow-hidden" role="progressbar" aria-label={`${bars[0].combo_name} ${u.label}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                                        <div className={`h-full rounded-full ${pct >= 100 ? 'bg-destructive' : pct >= 80 ? 'bg-warning' : 'bg-muted-foreground/70'}`} style={{ width: `${pct}%` }} />
                                    </div>
                                    <div className="text-[11px] text-muted-foreground">
                                        {!k.first_used_at ? 'Starts on first call' : u.resets_at ? `Resets in ${resetsIn(u.resets_at)}` : 'Never resets'}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                );
            })}
        </div>
    );
}
type RedeemCode = { id: string; code: string; usage_plan_name: string; workspace_name: string | null; redeemed_at: string | null };
const CODE = 'id code usage_plan_name workspace_name redeemed_at';
/** Platform admins only: the query is null inside a workspace, and the section hides. */
function RedeemCodes({ plans }: { plans: Plan[] }) {
    const [codes, setCodes] = useState<RedeemCode[] | null>(null);
    const [planId, setPlanId] = useState('');
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [copied, setCopied] = useState<string | null>(null);
    useEffect(() => {
        gql(`query { aiRedeemCodes { ${CODE} } }`).then((d) => setCodes(d.aiRedeemCodes)).catch((e) => setError(e.message));
    }, []);
    const run = async (id: string, fn: () => Promise<void>) => {
        setBusy(id); setError(null);
        try {
            await fn();
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusy(null);
        }
    };
    const create = (e: React.FormEvent) => {
        e.preventDefault();
        run('new', async () => {
            const row: RedeemCode = (await gql(`mutation($p:ID!){ createAiRedeemCode(usage_plan_id:$p){ ${CODE} } }`, { p: planId })).createAiRedeemCode;
            setCodes((all) => [row, ...(all ?? [])]);
        });
    };
    const remove = (c: RedeemCode) => {
        if (!c.redeemed_at && !confirm(`Delete code ${c.code}? Nobody can redeem it after this.`)) return;
        run(c.id, async () => {
            await gql('mutation($id:ID!){ deleteAiRedeemCode(id:$id) }', { id: c.id });
            setCodes((all) => all!.filter((x) => x.id !== c.id));
        });
    };
    const copy = async (c: RedeemCode) => {
        await navigator.clipboard.writeText(c.code);
        setCopied(c.id);
    };
    if (!codes) return error ? <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div> : null;
    return (
        <section className="space-y-3">
            <div>
                <h2 className="text-sm font-semibold text-foreground">Redeem codes</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Single-use codes to hand out. A workspace owner redeems one on the Upgrade Plan page and their workspace moves onto its plan for free, with fresh limits.</p>
            </div>
            {error && <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
            <form onSubmit={create} className="flex flex-wrap gap-2">
                <select className={cn(inputCls, 'w-48')} value={planId} onChange={(e) => setPlanId(e.target.value)} aria-label="Plan the code gives">
                    <option value="">Choose a plan…</option>
                    {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <button type="submit" className={`${primaryBtn} shrink-0`} disabled={busy === 'new' || !planId}>
                    {busy === 'new' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Generate code
                </button>
            </form>
            {codes.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-muted-foreground rounded-xl border border-dashed border-border">No codes yet.</div>
            ) : (
                <div className="rounded-xl border border-border divide-y divide-border">
                    {codes.map((c) => (
                        <div key={c.id} className="px-3 py-2 flex items-center gap-3">
                            <Ticket className={`w-4 h-4 shrink-0 ${c.redeemed_at ? 'text-muted-foreground' : 'text-primary'}`} />
                            <div className="min-w-0 flex-1">
                                <div className={`text-sm font-mono ${c.redeemed_at ? 'text-muted-foreground line-through' : 'text-foreground'}`}>{c.code}</div>
                                <div className="text-[11px] text-muted-foreground truncate">
                                    {c.usage_plan_name} · {c.redeemed_at ? `redeemed by ${c.workspace_name ?? 'a deleted workspace'} on ${when(c.redeemed_at)}` : 'not redeemed yet'}
                                </div>
                            </div>
                            {!c.redeemed_at && (
                                <button className={iconBtn} onClick={() => copy(c)} aria-label={`Copy code ${c.code}`}>
                                    {copied === c.id ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                                </button>
                            )}
                            <button className={iconBtn} disabled={busy === c.id} onClick={() => remove(c)} aria-label={`Delete code ${c.code}`}>
                                <Trash2 className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}
export function ApiKeysManagement() {
    const [keys, setKeys] = useState<ApiKey[]>([]);
    const [plans, setPlans] = useState<Plan[]>([]);
    const [loading, setLoading] = useState(true);
    const [name, setName] = useState('');
    const [planId, setPlanId] = useState('');
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [created, setCreated] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        gql(`query { aiApiKeys { ${KEY} } aiUsagePlans { id name } }`)
            .then((d) => { setKeys(d.aiApiKeys); setPlans(d.aiUsagePlans); })
            .catch((e) => setError(e.message))
            .finally(() => setLoading(false));
    }, []);
    const create = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim() || !planId) return;
        setBusy('new'); setError(null); setCopied(false);
        try {
            const r = (await gql(`mutation($n:String!,$p:ID!){ createAiApiKey(name:$n, usage_plan_id:$p){ key api_key { ${KEY} } } }`, { n: name, p: planId })).createAiApiKey;
            setKeys((all) => [r.api_key, ...all]);
            setCreated(r.key);
            setName('');
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusy(null);
        }
    };
    const setPlan = async (k: ApiKey, usage_plan_id: string) => {
        setBusy(k.id); setError(null);
        try {
            const row: ApiKey = (await gql(`mutation($id:ID!,$p:ID!){ setAiApiKeyPlan(id:$id, usage_plan_id:$p){ ${KEY} } }`, { id: k.id, p: usage_plan_id })).setAiApiKeyPlan;
            setKeys((all) => all.map((x) => (x.id === row.id ? row : x)));
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusy(null);
        }
    };
    const remove = async (k: ApiKey) => {
        if (!confirm(`Revoke API key "${k.name}"? Anything using it stops working.`)) return;
        setBusy(k.id); setError(null);
        try {
            await gql('mutation($id:ID!){ deleteAiApiKey(id:$id) }', { id: k.id });
            setKeys((all) => all.filter((x) => x.id !== k.id));
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusy(null);
        }
    };
    const copy = async () => {
        await navigator.clipboard.writeText(created!);
        setCopied(true);
    };
    return (
        <div className="flex-1 overflow-auto">
            <div className="p-6 space-y-6">
                <div>
                    <h1 className="text-xl font-semibold text-foreground">API Keys</h1>
                    <p className="text-xs text-muted-foreground mt-0.5">Keys for calling the proxy. Each key follows a usage plan, and the plan's limits start counting at the key's first call. The key is shown once.</p>
                </div>
                {error && <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
                {!loading && plans.length === 0 ? (
                    <div className="p-3 text-sm text-warning bg-warning/10 border border-warning/30 rounded-lg">
                        Create a usage plan first on the <a href="/proxy/usage_limit" className="underline">Usage Limit</a> page. Every key needs one.
                    </div>
                ) : (
                    <form onSubmit={create} className="flex flex-wrap gap-2">
                        <input className={cn(inputCls, 'flex-1 min-w-[200px]')} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="Key name, e.g. VS Code" aria-label="Key name" />
                        <select className={cn(inputCls, 'w-48')} value={planId} onChange={(e) => setPlanId(e.target.value)} aria-label="Usage plan">
                            <option value="">Choose a plan…</option>
                            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        <button type="submit" className={`${primaryBtn} shrink-0`} disabled={busy === 'new' || !name.trim() || !planId}>
                            {busy === 'new' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Generate key
                        </button>
                    </form>
                )}
                {created && (
                    <div className="p-3 rounded-lg border border-success/30 bg-success/10 space-y-2">
                        <p className="text-xs text-success">Copy this key now. You won't be able to see it again.</p>
                        <div className="flex items-center gap-2">
                            <code className="flex-1 min-w-0 truncate text-xs font-mono text-foreground bg-background border border-border rounded-md px-2.5 py-1.5" title={created}>{created}</code>
                            <button className={iconBtn} onClick={copy} aria-label="Copy key">
                                {copied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                        </div>
                    </div>
                )}
                {loading ? (
                    <div className="flex items-center justify-center h-24"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : keys.length === 0 ? (
                    <div className="px-4 py-8 text-center text-sm text-muted-foreground rounded-xl border border-dashed border-border">No API keys yet.</div>
                ) : (
                    <div className="rounded-xl border border-border divide-y divide-border">
                        {keys.map((k) => {
                            // A workspace key without its own plan runs on the workspace's plan, shared by all its keys.
                            const onWorkspacePlan = !!k.workspace_name && !k.usage_plan_id;
                            return (
                            <div key={k.id} className="px-3 py-2 space-y-3">
                                <div className="flex flex-wrap items-center gap-3">
                                    <KeyRound className="w-4 h-4 text-primary shrink-0" />
                                    <div className="min-w-0 flex-1">
                                        <div className="text-sm text-foreground truncate">{k.name}</div>
                                        <div className="text-[11px] font-mono text-muted-foreground">
                                            sk-…{k.key_hint}{k.workspace_name && ` · ${k.workspace_name}`} · {onWorkspacePlan
                                                ? (k.first_used_at ? `used since ${when(k.first_used_at)}` : 'not used yet')
                                                : k.first_used_at ? `limits counting since ${when(k.first_used_at)}` : 'not used yet, limits start on first call'}
                                        </div>
                                    </div>
                                    {onWorkspacePlan ? (
                                        <span className="text-xs text-muted-foreground px-2.5 py-1.5 rounded-md border border-border" title="Set by the plan the workspace is on">
                                            {k.usage_plan_name ?? 'No plan'} · workspace plan
                                        </span>
                                    ) : (
                                    <select
                                        className={cn(inputCls, 'w-44')} value={k.usage_plan_id ?? ''} disabled={busy === k.id}
                                        onChange={(e) => e.target.value && setPlan(k, e.target.value)} aria-label={`Usage plan of ${k.name}`}
                                    >
                                        {!k.usage_plan_id && <option value="">No plan (blocked)</option>}
                                        {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                    </select>
                                    )}
                                    <button className={iconBtn} disabled={busy === k.id} onClick={() => remove(k)} aria-label={`Revoke ${k.name}`}>
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                {/* The workspace's windows run from its plan's start, not the key's first call. */}
                                <UsageBars k={onWorkspacePlan ? { ...k, first_used_at: k.created_at } : k} />
                            </div>
                            );
                        })}
                    </div>
                )}
                {!loading && <RedeemCodes plans={plans} />}
            </div>
        </div>
    );
}
