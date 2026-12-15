import { useState, useEffect } from 'react';
import { Loader2, Rocket, CheckCircle2, Circle, ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { gql, inputCls, labelCls, btnPrimary, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
type Step = { key: string; label: string; done: boolean; count: number; route: string; hint: string };
type Status = { steps: Step[]; completed: number; total: number; percent: number };
type Industry = { key: string; enabled: boolean; description: string };
type CompanyApp = { id: string; name: string; domain: string; on: boolean };
export const APP_HINTS: Record<string, string> = {
    hr: 'Employees, attendance, leave, payroll and government remittances',
    finance: 'Ledger, invoices, bank, tax filing and financial reports',
    pos: 'Point of sale, tables, kitchen display, delivery and receipts',
    ops: 'Inventory, warehouses, purchasing and production',
    sales: 'CRM, quotes and sales orders',
    office: 'Documents and approvals',
};
/** Who must use two-step sign-in, by the rank of their permission tier (Roles → permissions). */
const TWO_FA_LEVELS: { value: string; label: string }[] = [
    { value: '', label: 'Nobody has to (each person chooses)' },
    { value: '90', label: 'Administrators (rank 90 and up)' },
    { value: '80', label: 'Managers and up (rank 80 and up)' },
    { value: '70', label: 'Supervisors and up (rank 70 and up)' },
    { value: '60', label: 'All staff (rank 60 and up)' },
    { value: '0', label: 'Everyone, including read-only accounts' },
];
export function SetupGuide() {
    const [twoFaMin, setTwoFaMin] = useState<number | null>(null);
    const [status, setStatus] = useState<Status | null>(null);
    const [industries, setIndustries] = useState<Industry[]>([]);
    const [apps, setApps] = useState<CompanyApp[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [whName, setWhName] = useState('');
    const [whCode, setWhCode] = useState('');
    const load = () => {
        setLoading(true); setError(null);
        Promise.all([
            gql(`query{setupStatus{steps{key label done count route hint} completed total percent}}`),
            gql(`query{industryModules{key enabled description}}`),
            gql(`query{companyApps{id name domain on}}`).catch(() => ({ companyApps: [] })),
            gql(`query{companySecurityPolicy{require_2fa_min_rank}}`).catch(() => null),
        ]).then(([a, b, c, d]) => {
            setStatus(a.setupStatus);
            setIndustries(b.industryModules ?? []);
            setApps(c.companyApps ?? []);
            setTwoFaMin(d?.companySecurityPolicy?.require_2fa_min_rank ?? null);
        }).catch(e => setError(e.message)).finally(() => setLoading(false));
    };
    useEffect(load, []);
    const toggleIndustry = async (key: string, on: boolean) => {
        setBusy('industry');
        const enabled = industries.filter(i => i.enabled).map(i => i.key);
        const next = on ? [...new Set([...enabled, key])] : enabled.filter(k => k !== key);
        try {
            await gql(`mutation($enabled:[String!]!){setIndustryModules(enabled:$enabled){key enabled}}`, { enabled: next });
            load();
        } catch (e: any) { alert(e.message); }
        finally { setBusy(null); }
    };
    // Apps the company doesn't use leave every menu and page for its members; reload so the menus follow
    const toggleApp = async (domain: string, on: boolean) => {
        const next = apps.filter((a) => (a.domain === domain ? on : a.on)).map((a) => a.domain);
        if (!on && !confirm(`Switch off ${apps.find((a) => a.domain === domain)?.name} for everyone in this company? Its data stays and comes back when you switch it on again.`)) return;
        setBusy('apps');
        try {
            const d = await gql(`mutation($on:[String!]!){setCompanyApps(on:$on){id name domain on}}`, { on: next });
            setApps(d.setCompanyApps);
            window.location.reload();
        } catch (e: any) { alert(e.message); }
        finally { setBusy(null); }
    };
    const saveTwoFa = async (value: string) => {
        const min = value === '' ? null : Number(value);
        if (min != null && !confirm('People at this rank who have not turned on two-step sign-in will be asked to do it before they can use the app. Continue?')) return;
        setBusy('twofa');
        try {
            const d = await gql(`mutation($m:Int){setCompanySecurityPolicy(require_2fa_min_rank:$m){require_2fa_min_rank}}`, { m: min });
            setTwoFaMin(d.setCompanySecurityPolicy.require_2fa_min_rank);
        } catch (e: any) { alert(e.message); }
        finally { setBusy(null); }
    };
    const createWarehouse = async () => {
        if (!whCode.trim() || !whName.trim()) return alert('Enter a code and name.');
        setBusy('warehouse');
        try {
            await gql(`mutation($code:String!,$name:String!){createWarehouse(code:$code,name:$name){id}}`, { code: whCode.trim().toUpperCase(), name: whName.trim() });
            setWhCode(''); setWhName('');
            load();
        } catch (e: any) { alert(e.message); }
        finally { setBusy(null); }
    };
    if (loading) return <div className="p-6 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading setup…</div>;
    const done = status?.percent === 100;
    return (
        <div className="p-6 h-full flex flex-col gap-4 overflow-y-auto">
            <PageHeader icon={<Rocket className="w-5 h-5 text-primary" />} title="Setup Guide"
                subtitle="Get your company live — from an empty workspace to your first sale" />
            <ErrorBanner message={error} />
            {}
            <div className="rounded-xl border border-border bg-card p-4 shrink-0">
                <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-foreground">
                        {done ? "🎉 You're all set!" : `${status?.completed} of ${status?.total} steps complete`}
                    </span>
                    <span className="text-sm font-semibold text-primary">{status?.percent}%</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-primary transition-all" style={{ width: `${status?.percent ?? 0}%` }} />
                </div>
            </div>
            {apps.length > 0 && (
                <div className="rounded-xl border border-border bg-card p-4 shrink-0">
                    <div className="flex items-center gap-2 mb-1">
                        <CheckCircle2 className="w-4 h-4 text-success" />
                        <h3 className="text-sm font-semibold text-foreground">Apps in use</h3>
                    </div>
                    <p className="text-xs text-muted-foreground mb-3">Only HR, only the POS, or all of it: the apps you switch off leave the menus, the app switcher and every page for everyone in this company. Nothing is deleted.</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {apps.map(a => (
                            <label key={a.id} className="flex items-start gap-2 rounded-lg border border-border/60 p-2.5 cursor-pointer hover:bg-muted/20">
                                <input type="checkbox" checked={a.on} disabled={busy === 'apps' || (a.on && apps.filter((x) => x.on).length === 1)} onChange={e => toggleApp(a.domain, e.target.checked)} aria-label={a.name} className="mt-0.5 accent-[var(--primary,#6366f1)]" />
                                <div>
                                    <span className="text-sm text-foreground">{a.name}</span>
                                    {APP_HINTS[a.domain] && <p className="text-[11px] text-muted-foreground">{APP_HINTS[a.domain]}</p>}
                                </div>
                            </label>
                        ))}
                    </div>
                </div>
            )}
            <div className="rounded-xl border border-border bg-card p-4 shrink-0">
                <div className="flex items-center gap-2 mb-1">
                    <ShieldCheck className={`w-4 h-4 ${twoFaMin != null ? 'text-success' : 'text-muted-foreground'}`} />
                    <h3 className="text-sm font-semibold text-foreground">Two-step sign-in</h3>
                </div>
                <p className="text-xs text-muted-foreground mb-3">Require a second step (an authenticator app or an email code) when people sign in. Anyone it applies to who hasn't turned it on can only open their profile until they do, and they can't switch it off.</p>
                <label htmlFor="require-2fa" className={labelCls}>Required for</label>
                <select id="require-2fa" value={twoFaMin == null ? '' : String(twoFaMin)} disabled={busy === 'twofa'} onChange={e => saveTwoFa(e.target.value)} className={`${inputCls} max-w-sm`}>
                    {TWO_FA_LEVELS.some(l => l.value === String(twoFaMin ?? '')) ? null : <option value={String(twoFaMin)}>Rank {twoFaMin} and up</option>}
                    {TWO_FA_LEVELS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
                </select>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shrink-0">
                <div className="flex items-center gap-2 mb-1">
                    {industries.some(i => i.enabled) ? <CheckCircle2 className="w-4 h-4 text-success" /> : <Circle className="w-4 h-4 text-muted-foreground" />}
                    <h3 className="text-sm font-semibold text-foreground">Choose your industry</h3>
                </div>
                <p className="text-xs text-muted-foreground mb-3">Enable specializations — enforcement and reports adapt to how your business runs.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {industries.map(i => (
                        <label key={i.key} className="flex items-start gap-2 rounded-lg border border-border/60 p-2.5 cursor-pointer hover:bg-muted/20">
                            <input type="checkbox" checked={i.enabled} disabled={busy === 'industry'} onChange={e => toggleIndustry(i.key, e.target.checked)} className="mt-0.5 accent-[var(--primary,#6366f1)]" />
                            <div>
                                <span className="text-sm text-foreground capitalize">{i.key}</span>
                                <p className="text-[11px] text-muted-foreground">{i.description}</p>
                            </div>
                        </label>
                    ))}
                </div>
            </div>
            {}
            {status && status.steps.some(s => s.key === 'warehouse' && !s.done) && (
                <div className="rounded-xl border border-primary/40 bg-card p-4 shrink-0">
                    <h3 className="text-sm font-semibold text-foreground mb-2">Create your first warehouse</h3>
                    <div className="flex items-end gap-2 flex-wrap">
                        <div className="w-32"><label className={labelCls}>Code</label><input value={whCode} onChange={e => setWhCode(e.target.value.toUpperCase())} className={inputCls} placeholder="MAIN" /></div>
                        <div className="w-64"><label className={labelCls}>Name</label><input value={whName} onChange={e => setWhName(e.target.value)} className={inputCls} placeholder="Main Warehouse" /></div>
                        <button onClick={createWarehouse} disabled={busy === 'warehouse'} className={btnPrimary}>
                            {busy === 'warehouse' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Create
                        </button>
                    </div>
                </div>
            )}
            {}
            <div className="rounded-xl border border-border bg-card divide-y divide-border/40 shrink-0">
                {status?.steps.map(s => (
                    <div key={s.key} className="flex items-center gap-3 px-4 py-3">
                        {s.done ? <CheckCircle2 className="w-5 h-5 text-success shrink-0" /> : <Circle className="w-5 h-5 text-muted-foreground/50 shrink-0" />}
                        <div className="flex-1 min-w-0">
                            <p className={`text-sm ${s.done ? 'text-muted-foreground line-through' : 'text-foreground'}`}>{s.label}</p>
                            <p className="text-[11px] text-muted-foreground">{s.hint}</p>
                        </div>
                        {s.done
                            ? <span className="text-[10px] text-success shrink-0">{s.count > 1 ? `${s.count} set up` : 'Done'}</span>
                            : <a href={s.route} className="flex items-center gap-1 text-xs text-primary hover:underline shrink-0">Set up <ArrowRight className="w-3 h-3" /></a>}
                    </div>
                ))}
            </div>
        </div>
    );
}