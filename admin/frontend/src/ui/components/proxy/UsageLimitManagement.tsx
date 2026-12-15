import { useEffect, useState } from 'react';
import { CreditCard, Gauge, Infinity as InfinityIcon, KeyRound, Loader2, Plus, Save, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { CloseButton, Description, Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { backdropCls, sheetPanelCls } from '../../lib/ui';
import { gql, iconBtn, inputCls, labelCls, primaryBtn, secondaryBtn } from './ProvidersManagement';
const PERIODS = ['hour', 'day', 'week', 'month', 'year', 'total'] as const;
type Period = (typeof PERIODS)[number];
const UNITS: Record<Period, string> = { hour: 'hours', day: 'days', week: 'weeks', month: 'months', year: 'years', total: 'in total' };
const SHORT: Record<Period, string> = { hour: 'hr', day: 'days', week: 'weeks', month: 'months', year: 'years', total: '' };
type Window = { period: Period; every: number; tokens: number };
type Limit = { combo_id: string; unlimited: boolean; windows: Window[] };
type Plan = { id: string; name: string; limits: Limit[]; api_key_count: number; is_default: boolean; stripe_price_id: string | null; features: string[]; updated_at: string };
type Feature = { key: string; label: string; group: string };
type Combo = { id: string; name: string };
type Cap = { period: Period; every: string; tokens: string };
type Item = { combo_id: string; unlimited: boolean; caps: Cap[] };
type Draft = { id: string | null; name: string; is_default: boolean; stripe_price_id: string; features: string[]; items: Item[] };
const PLAN = 'id name api_key_count is_default stripe_price_id features updated_at limits { combo_id unlimited windows { period every tokens } }';
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
/** One-click limits; a row can still be changed to any interval afterwards. */
const PRESETS: { label: string; period: Period; every: number; tokens: number }[] = [
    { label: '5-hour session', period: 'hour', every: 5, tokens: 50_000 },
    { label: 'Daily', period: 'day', every: 1, tokens: 100_000 },
    { label: 'Weekly', period: 'week', every: 1, tokens: 500_000 },
    { label: 'Monthly', period: 'month', every: 1, tokens: 2_000_000 },
    { label: 'Total', period: 'total', every: 1, tokens: 100_000 },
];
const cap = (period: Period, every: number, tokens: number): Cap => ({ period, every: String(every), tokens: String(tokens) });
const TEMPLATES: { name: string; hint: string; item: (combo_id: string) => Item }[] = [
    { name: 'Free', hint: '10K tokens a week', item: (combo_id) => ({ combo_id, unlimited: false, caps: [cap('week', 1, 10_000)] }) },
    { name: 'Pro', hint: '50K per 5-hour session, 500K a week', item: (combo_id) => ({ combo_id, unlimited: false, caps: [cap('hour', 5, 50_000), cap('week', 1, 500_000)] }) },
    { name: 'Unlimited', hint: 'No token limits', item: (combo_id) => ({ combo_id, unlimited: true, caps: [] }) },
];
const windowText = (w: { period: Period; every: number }) => (w.every === 1 ? w.period : `${w.every} ${SHORT[w.period]}`);
export const chipText = (w: Window) => (w.period === 'total' ? `${compact.format(w.tokens)} total` : `${compact.format(w.tokens)} / ${windowText(w)}`);
function refillText(c: Cap) {
    if (c.period === 'total') return 'Never refills';
    const n = Number(c.every);
    return `Refills every ${n === 1 ? c.period : `${c.every || '?'} ${UNITS[c.period]}`}, counted from the key's first call`;
}
function toDraft(plan: Plan | null, combos: Combo[]): Draft {
    const items = (plan?.limits ?? [])
        .filter((l) => combos.some((c) => c.id === l.combo_id))
        .map((l) => ({ combo_id: l.combo_id, unlimited: l.unlimited, caps: l.windows.map((w) => cap(w.period, w.every, w.tokens)) }));
    return { id: plan?.id ?? null, name: plan?.name ?? '', is_default: plan?.is_default ?? false, stripe_price_id: plan?.stripe_price_id ?? '', features: plan?.features ?? [], items };
}
const segBtn = (on: boolean) => cn('flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md transition-colors', on ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground');
const pill = 'flex items-center gap-1 px-2.5 py-1 text-xs rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-primary/60 transition-colors';
/** What else the plan includes (POS fiscal connectors…), grouped; "All" ticks group:* */
function PlanFeatures({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
    const [list, setList] = useState<Feature[]>([]);
    useEffect(() => { gql('{ planFeatures { key label group } }').then((d) => setList(d.planFeatures ?? [])).catch(() => setList([])); }, []);
    if (!list.length) return null;
    const groups = [...new Set(list.map((f) => f.group))];
    const toggle = (key: string, on: boolean) => onChange(on ? [...new Set([...value, key])] : value.filter((k) => k !== key));
    return (
        <div className="space-y-3">
            {groups.map((g) => {
                const items = list.filter((f) => f.group === g);
                const all = `${items[0].key.split(':')[0]}:*`;
                return (
                    <fieldset key={g} className="rounded-lg border border-border p-3 space-y-1.5">
                        <legend className="px-1 text-xs font-medium text-foreground">{g}</legend>
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-primary" checked={value.includes(all)} onChange={(e) => toggle(all, e.target.checked)} /> All, including ones added later</label>
                        {items.map((f) => (
                            <label key={f.key} className="flex items-center gap-2 text-sm text-muted-foreground">
                                <input type="checkbox" className="accent-primary" disabled={value.includes(all)} checked={value.includes(all) || value.includes(f.key)} onChange={(e) => toggle(f.key, e.target.checked)} /> {f.label}
                            </label>
                        ))}
                    </fieldset>
                );
            })}
            <p className="text-[11px] text-muted-foreground">Workspaces on this plan can switch these on. A platform with no plans at all has every feature.</p>
        </div>
    );
}
export function LimitChip({ w }: { w: Window }) {
    return <span className="px-2 py-0.5 rounded-full text-[11px] bg-primary/10 text-primary border border-primary/20 whitespace-nowrap">{chipText(w)}</span>;
}
function PlanCard({ plan, comboName, onOpen }: { plan: Plan; comboName: (id: string) => string; onOpen: () => void }) {
    return (
        <button onClick={onOpen} className="group text-left rounded-xl border border-border bg-card p-4 flex flex-col gap-3 hover:border-primary/50 transition-colors">
            <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-primary/10 text-primary"><Gauge className="w-4 h-4" /></div>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                        <span className="text-base font-semibold text-foreground truncate">{plan.name}</span>
                        {plan.is_default && <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-success/10 text-success border border-success/20">Default</span>}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                            <KeyRound className="w-3 h-3" />
                            {plan.api_key_count ? `${plan.api_key_count} API ${plan.api_key_count === 1 ? 'key' : 'keys'}` : 'No API keys yet'}
                        </span>
                        {plan.stripe_price_id && <span className="flex items-center gap-1"><CreditCard className="w-3 h-3" /> For sale</span>}
                    </div>
                </div>
                <span className="text-xs text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">Edit</span>
            </div>
            <div className="border-t border-border pt-3 space-y-2">
                {plan.limits.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No combos in this plan.</p>
                ) : plan.limits.map((l) => (
                    <div key={l.combo_id} className="flex items-start gap-2">
                        <span className="text-sm text-foreground truncate flex-1 pt-0.5">{comboName(l.combo_id)}</span>
                        <div className="flex flex-wrap justify-end gap-1">
                            {l.unlimited ? (
                                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-success/10 text-success border border-success/20">
                                    <InfinityIcon className="w-3 h-3" /> Unlimited
                                </span>
                            ) : l.windows.map((w) => <LimitChip key={`${w.period}-${w.every}`} w={w} />)}
                        </div>
                    </div>
                ))}
            </div>
        </button>
    );
}
function PlanSheet({ initial, combos, onSaved, onDeleted, onClose }: {
    initial: Plan | null; combos: Combo[]; onSaved: (p: Plan) => void; onDeleted: (id: string) => void; onClose: () => void;
}) {
    const [draft, setDraft] = useState<Draft>(() => toDraft(initial, combos));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const comboName = (id: string) => combos.find((c) => c.id === id)?.name ?? 'Deleted combo';
    const setItems = (fn: (items: Item[]) => Item[]) => setDraft((d) => ({ ...d, items: fn(d.items) }));
    const setItem = (i: number, patch: Partial<Item>) => setItems((items) => items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
    const unused = combos.filter((c) => !draft.items.some((it) => it.combo_id === c.id));
    const save = async () => {
        const limits = draft.items.map((it) => ({
            combo_id: it.combo_id,
            unlimited: it.unlimited,
            windows: it.unlimited ? [] : it.caps.map((c) => ({ period: c.period, every: Number(c.every), tokens: Number(c.tokens) })),
        }));
        setBusy(true); setError(null);
        try {
            onSaved((await gql(
                `mutation($id:ID,$n:String!,$l:[AiUsageLimitInput!]!,$d:Boolean,$s:String,$f:[String!]){ saveAiUsagePlan(id:$id, name:$n, limits:$l, is_default:$d, stripe_price_id:$s, features:$f){ ${PLAN} } }`,
                { id: draft.id, n: draft.name, l: limits, d: draft.is_default, s: draft.stripe_price_id, f: draft.features },
            )).saveAiUsagePlan);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusy(false);
        }
    };
    const remove = async () => {
        if (!initial || !confirm(`Delete plan "${initial.name}"?`)) return;
        setBusy(true); setError(null);
        try {
            await gql('mutation($id:ID!){ deleteAiUsagePlan(id:$id) }', { id: initial.id });
            onDeleted(initial.id);
        } catch (e: any) {
            setError(e.message);
            setBusy(false);
        }
    };
    return (
        <DialogPanel transition className={cn(sheetPanelCls, 'sm:max-w-2xl')}>
            <CloseButton aria-label="Close" className="absolute right-4 top-4 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="w-4 h-4" /></CloseButton>
            <div className="flex flex-col gap-0.5 p-4 border-b border-border pr-12">
                <DialogTitle className="font-heading text-lg font-medium text-foreground">{initial ? `Edit ${initial.name}` : 'New plan'}</DialogTitle>
                <Description className="text-xs text-muted-foreground">Choose the combos this plan allows and how many tokens each one gets.</Description>
            </div>
            <div className="flex-1 overflow-auto p-4 space-y-5">
                {error && <div className="p-2.5 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
                <div>
                    <label className={labelCls} htmlFor="plan-name">Plan name</label>
                    <input id="plan-name" className={cn(inputCls, 'text-base py-2')} value={draft.name} maxLength={100} autoFocus placeholder="e.g. Free, Pro, Unlimited" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                </div>
                <label className="flex items-start gap-2.5 rounded-lg border border-border p-3 cursor-pointer hover:border-primary/60 transition-colors">
                    <input type="checkbox" className="mt-0.5 accent-primary" checked={draft.is_default} onChange={(e) => setDraft({ ...draft, is_default: e.target.checked })} />
                    <span>
                        <span className="block text-sm text-foreground">Default plan for new users</span>
                        <span className="block text-[11px] text-muted-foreground">Every new sign-up, by email or Google/GitHub, uses this plan until their workspace buys one. Only one plan can be the default.</span>
                    </span>
                </label>
                <div>
                    <label className={labelCls} htmlFor="plan-price">Stripe price ID</label>
                    <input id="plan-price" className={inputCls} value={draft.stripe_price_id} maxLength={100} placeholder="price_1Abc…" onChange={(e) => setDraft({ ...draft, stripe_price_id: e.target.value })} />
                    <p className="text-[11px] text-muted-foreground mt-1">Lets workspaces buy this plan on the Upgrade Plan page. A recurring price becomes a monthly or yearly subscription. Leave it empty if the plan isn't for sale.</p>
                </div>
                <PlanFeatures value={draft.features} onChange={(features) => setDraft({ ...draft, features })} />
                {!initial && combos.length > 0 && (
                    <div className="space-y-2">
                        <div className={labelCls}>Start from a template</div>
                        <div className="grid gap-2 sm:grid-cols-3">
                            {TEMPLATES.map((t) => (
                                <button
                                    key={t.name} type="button"
                                    onClick={() => setDraft((d) => ({ ...d, name: d.name || t.name, items: combos.map((c) => t.item(c.id)) }))}
                                    className="text-left rounded-lg border border-border p-2.5 hover:border-primary/60 transition-colors"
                                >
                                    <div className="flex items-center gap-1.5 text-sm text-foreground"><Sparkles className="w-3.5 h-3.5 text-primary" /> {t.name}</div>
                                    <div className="text-[11px] text-muted-foreground mt-0.5">{t.hint}</div>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
                <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-muted-foreground">Combos · {draft.items.length}</h3>
                    {combos.length === 0 && <p className="text-sm text-muted-foreground">You have no combos yet. Create one on the <a href="/proxy/combo" className="underline">Combo</a> page first.</p>}
                    {draft.items.map((it, i) => {
                        const name = comboName(it.combo_id);
                        const setCap = (k: number, patch: Partial<Cap>) => setItem(i, { caps: it.caps.map((x, m) => (m === k ? { ...x, ...patch } : x)) });
                        const presets = PRESETS.filter((p) => !it.caps.some((c) => c.period === p.period && Number(c.every) === p.every));
                        return (
                            <div key={it.combo_id} className="rounded-lg border border-border bg-muted/20 p-3 space-y-3">
                                <div className="flex items-center gap-3">
                                    <span className="text-sm font-medium text-foreground flex-1 truncate">{name}</span>
                                    <div className="flex gap-0.5 p-0.5 rounded-md border border-border bg-background" role="group" aria-label={`${name} access`}>
                                        <button type="button" className={segBtn(it.unlimited)} aria-pressed={it.unlimited} onClick={() => setItem(i, { unlimited: true })}>
                                            <InfinityIcon className="w-3.5 h-3.5" /> Unlimited
                                        </button>
                                        <button type="button" className={segBtn(!it.unlimited)} aria-pressed={!it.unlimited}
                                            onClick={() => setItem(i, { unlimited: false, caps: it.caps.length ? it.caps : [cap('week', 1, 10_000)] })}>
                                            <SlidersHorizontal className="w-3.5 h-3.5" /> Limited
                                        </button>
                                    </div>
                                    <button type="button" className={cn(iconBtn, 'hover:text-destructive')} onClick={() => setItems((items) => items.filter((_, j) => j !== i))} aria-label={`Remove ${name} from plan`}>
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                {it.unlimited ? (
                                    <p className="text-xs text-muted-foreground">Keys on this plan can use {name} without a token limit.</p>
                                ) : (
                                    <div className="space-y-2">
                                        {it.caps.map((c, k) => (
                                            <div key={k} className="rounded-md bg-background border border-border px-2.5 py-2">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <input
                                                        type="number" min={1} step={1} className={cn(inputCls, 'w-32')} value={c.tokens} placeholder="Tokens"
                                                        onChange={(e) => setCap(k, { tokens: e.target.value })} aria-label={`${name} limit ${k + 1} tokens`}
                                                    />
                                                    <span className="text-xs text-muted-foreground">{c.period === 'total' ? 'tokens' : 'tokens every'}</span>
                                                    {c.period !== 'total' && (
                                                        <input
                                                            type="number" min={1} max={1000} step={1} className={cn(inputCls, 'w-16')} value={c.every}
                                                            onChange={(e) => setCap(k, { every: e.target.value })} aria-label={`${name} limit ${k + 1} refills every`}
                                                        />
                                                    )}
                                                    <select className={cn(inputCls, 'w-auto')} value={c.period} onChange={(e) => setCap(k, { period: e.target.value as Period })} aria-label={`${name} limit ${k + 1} unit`}>
                                                        {PERIODS.map((p) => <option key={p} value={p}>{UNITS[p]}</option>)}
                                                    </select>
                                                    <button type="button" className={cn(iconBtn, 'ml-auto hover:text-destructive')} onClick={() => setItem(i, { caps: it.caps.filter((_, m) => m !== k) })} aria-label={`Remove ${name} limit ${k + 1}`}>
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                                <p className="text-[11px] text-muted-foreground mt-1.5">
                                                    {Number(c.tokens) > 0 && <span className="text-foreground">{compact.format(Number(c.tokens))} tokens · </span>}{refillText(c)}
                                                </p>
                                            </div>
                                        ))}
                                        {it.caps.length === 0 && <p className="text-xs text-warning">Add at least one limit, or switch to Unlimited.</p>}
                                        {presets.length > 0 && (
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-[11px] text-muted-foreground mr-0.5">Add limit:</span>
                                                {presets.map((p) => (
                                                    <button key={p.label} type="button" className={pill} onClick={() => setItem(i, { caps: [...it.caps, cap(p.period, p.every, p.tokens)] })}>
                                                        <Plus className="w-3 h-3" /> {p.label}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                    {unused.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[11px] text-muted-foreground mr-0.5">{draft.items.length ? 'Add combo:' : 'Pick the combos this plan allows:'}</span>
                            {unused.map((c) => (
                                <button key={c.id} type="button" className={pill} onClick={() => setItems((items) => [...items, { combo_id: c.id, unlimited: false, caps: [cap('week', 1, 10_000)] }])}>
                                    <Plus className="w-3 h-3" /> {c.name}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>
            <div className="border-t border-border p-3 flex items-center gap-2">
                {initial && (
                    <button type="button" className={cn(secondaryBtn, 'hover:text-destructive')} onClick={remove} disabled={busy}>
                        <Trash2 className="w-3.5 h-3.5" /> Delete plan
                    </button>
                )}
                <div className="flex-1" />
                <button type="button" className={secondaryBtn} onClick={onClose}>Cancel</button>
                <button type="button" className={primaryBtn} onClick={save} disabled={busy || !draft.name.trim() || draft.items.length === 0}>
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save plan
                </button>
            </div>
        </DialogPanel>
    );
}
export function UsageLimitManagement() {
    const [plans, setPlans] = useState<Plan[]>([]);
    const [combos, setCombos] = useState<Combo[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // null: closed; 'new': creating; otherwise the plan being edited
    const [open, setOpen] = useState<Plan | 'new' | null>(null);
    useEffect(() => {
        gql(`query { aiUsagePlans { ${PLAN} } aiCombos { id name } }`)
            .then((d) => { setPlans(d.aiUsagePlans); setCombos(d.aiCombos); })
            .catch((e) => setError(e.message))
            .finally(() => setLoading(false));
    }, []);
    const comboName = (id: string) => combos.find((c) => c.id === id)?.name ?? 'Deleted combo';
    const keys = plans.reduce((n, p) => n + p.api_key_count, 0);
    return (
        <div className="flex-1 overflow-auto">
            <div className="p-6 space-y-6">
                <div className="flex items-end justify-between gap-4 flex-wrap">
                    <div>
                        <h1 className="text-xl font-semibold text-foreground">Usage Limit</h1>
                        <p className="text-xs text-muted-foreground mt-0.5">Plans decide which combos an API key can use and how many tokens it gets.</p>
                    </div>
                    <div className="flex items-center gap-4">
                        {!loading && plans.length > 0 && (
                            <p className="text-xs text-muted-foreground">
                                <span className="text-foreground font-medium">{plans.length}</span> {plans.length === 1 ? 'plan' : 'plans'} ·{' '}
                                <span className="text-foreground font-medium">{keys}</span> API {keys === 1 ? 'key' : 'keys'}
                            </p>
                        )}
                        <button className={primaryBtn} onClick={() => setOpen('new')} disabled={loading}>
                            <Plus className="w-3.5 h-3.5" /> New plan
                        </button>
                    </div>
                </div>
                {error && <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
                {!loading && plans.length > 0 && !plans.some((p) => p.is_default) && (
                    <div className="p-3 text-sm text-warning bg-warning/10 border border-warning/30 rounded-lg">
                        No default plan: new users get no plan until one is picked. Open a plan and tick "Default plan for new users".
                    </div>
                )}
                {loading ? (
                    <div className="flex items-center justify-center h-40"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : plans.length === 0 ? (
                    <div className="px-6 py-12 text-center rounded-xl border border-dashed border-border space-y-4">
                        <div className="mx-auto w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center"><Gauge className="w-5 h-5" /></div>
                        <div>
                            <p className="text-sm font-medium text-foreground">No plans yet</p>
                            <p className="text-xs text-muted-foreground mt-1">Every API key needs a plan. Start from a Free, Pro or Unlimited template and adjust the numbers.</p>
                        </div>
                        <button className={cn(primaryBtn, 'mx-auto')} onClick={() => setOpen('new')}><Plus className="w-3.5 h-3.5" /> Create a plan</button>
                    </div>
                ) : (
                    <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
                        {plans.map((p) => <PlanCard key={p.id} plan={p} comboName={comboName} onOpen={() => setOpen(p)} />)}
                        <button onClick={() => setOpen('new')} className="rounded-xl border border-dashed border-border p-4 flex flex-col items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors min-h-[140px]">
                            <Plus className="w-5 h-5" /> New plan
                        </button>
                    </div>
                )}
            </div>
            <Dialog open={!!open} onClose={() => setOpen(null)} className="relative z-50">
                <DialogBackdrop transition className={backdropCls} />
                {open && (
                    <PlanSheet
                        key={open === 'new' ? 'new' : open.id} initial={open === 'new' ? null : open} combos={combos} onClose={() => setOpen(null)}
                        onSaved={(row) => {
                            // Saving a default plan takes the default away from the others.
                            setPlans((all) => [...all.filter((p) => p.id !== row.id).map((p) => (row.is_default ? { ...p, is_default: false } : p)), row].sort((a, b) => a.name.localeCompare(b.name)));
                            setOpen(null);
                        }}
                        onDeleted={(id) => { setPlans((all) => all.filter((p) => p.id !== id)); setOpen(null); }}
                    />
                )}
            </Dialog>
        </div>
    );
}
