import { useState, useEffect } from 'react';
import { Loader2, Plus, Pencil, Check, X, Building, Globe } from 'lucide-react';
import { api } from '../../lib/api';
import { useOrgStore } from '../../store/useOrgStore';
type Company = {
    kind: 'company' | 'individual';
    id: string;
    name: string;
    legal_name: string | null;
    tax_id: string | null;
    base_currency: string;
    timezone: string;
    fiscal_year_start: number;
    is_active: boolean;
};
const gql = (query: string, variables?: any) =>
    api.post('/graphql', { query, variables }).then((r) => {
        if (r.data.errors) throw new Error(r.data.errors[0]?.message);
        return r.data.data;
    });
const LOAD = `query {
  orgCompanies { id name kind legal_name tax_id base_currency timezone fiscal_year_start is_active }
  orgCanCreateCompany
}`;
// Timezone blank = the platform default (Settings → General).
const emptyForm = { name: '', legal_name: '', tax_id: '', base_currency: 'USD', timezone: '', fiscal_year_start: 1 };
type FormState = typeof emptyForm;
const inputCls = 'w-full px-2.5 py-1.5 text-sm bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring';
const labelCls = 'text-xs text-muted-foreground mb-1 block';
function CompanyForm({ form, setForm, onSubmit, onCancel, busy, label }: {
    form: FormState; setForm: (f: FormState) => void; onSubmit: () => void; onCancel: () => void; busy: boolean; label: string;
}) {
    const set = (k: keyof FormState, v: any) => setForm({ ...form, [k]: v });
    return (
        <div className="px-4 py-3 bg-card border-l-2 border-primary">
            <div className="grid gap-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div><label className={labelCls}>Company name *</label>
                    <input autoFocus value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Acme Trading Inc." className={inputCls} /></div>
                <div><label className={labelCls}>Legal name</label>
                    <input value={form.legal_name} onChange={(e) => set('legal_name', e.target.value)} placeholder="Registered legal name" className={inputCls} /></div>
            </div>
            <div className="grid gap-2 mt-2" style={{ gridTemplateColumns: '1fr 110px 130px 130px' }}>
                <div><label className={labelCls}>Tax ID / TIN</label>
                    <input value={form.tax_id} onChange={(e) => set('tax_id', e.target.value)} placeholder="VAT / TIN" className={inputCls} /></div>
                <div><label className={labelCls}>Currency</label>
                    <input value={form.base_currency} onChange={(e) => set('base_currency', e.target.value.toUpperCase().slice(0, 3))} placeholder="USD" className={inputCls} /></div>
                <div><label className={labelCls}>Timezone</label>
                    <input value={form.timezone} onChange={(e) => set('timezone', e.target.value)} placeholder="Default, e.g. Asia/Manila" className={inputCls} /></div>
                <div><label className={labelCls}>Fiscal start (mo.)</label>
                    <input type="number" min={1} max={12} value={form.fiscal_year_start} onChange={(e) => set('fiscal_year_start', Number(e.target.value))} className={inputCls} /></div>
            </div>
            <div className="flex gap-2 mt-2.5">
                <button onClick={onSubmit} disabled={busy || !form.name.trim()}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground rounded-md">
                    {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} {label}
                </button>
                <button onClick={onCancel} className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-secondary hover:bg-secondary/80 text-foreground rounded-md">
                    <X className="w-3 h-3" /> Cancel
                </button>
            </div>
        </div>
    );
}
export function CompaniesManagement() {
    const [companies, setCompanies] = useState<Company[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [adding, setAdding] = useState(false);
    // One company per account (platform admins can make more); add teams to it instead.
    const [canCreate, setCanCreate] = useState(false);
    const [editId, setEditId] = useState<string | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm);
    const [busy, setBusy] = useState(false);
    const { company: activeCompany, setCompany } = useOrgStore();
    const load = async () => {
        setLoading(true); setError(null);
        try {
            const data = await gql(LOAD);
            setCompanies(data.orgCompanies ?? []);
            setCanCreate(!!data.orgCanCreateCompany);
        } catch (e: any) { setError(e.message); } finally { setLoading(false); }
    };
    useEffect(() => { load(); }, []);
    const startAdd = () => { setForm(emptyForm); setAdding(true); setEditId(null); };
    const startEdit = (c: Company) => {
        setForm({ name: c.name, legal_name: c.legal_name ?? '', tax_id: c.tax_id ?? '', base_currency: c.base_currency, timezone: c.timezone, fiscal_year_start: c.fiscal_year_start });
        setEditId(c.id); setAdding(false);
    };
    const submitAdd = async () => {
        setBusy(true);
        try {
            await gql(
                `mutation($n:String!,$l:String,$t:String,$c:String,$tz:String,$f:Int){
                    createCompany(name:$n, legal_name:$l, tax_id:$t, base_currency:$c, timezone:$tz, fiscal_year_start:$f){ id }
                }`,
                { n: form.name.trim(), l: form.legal_name.trim() || null, t: form.tax_id.trim() || null, c: form.base_currency || 'USD', tz: form.timezone.trim() || null, f: form.fiscal_year_start || 1 }
            );
            setAdding(false); await load();
        } catch (e: any) { alert(e.message); } finally { setBusy(false); }
    };
    const submitEdit = async () => {
        setBusy(true);
        try {
            await gql(`mutation($id:ID!,$n:String,$l:String,$t:String,$c:String,$tz:String,$f:Int){ updateCompany(id:$id, name:$n, legal_name:$l, tax_id:$t, base_currency:$c, timezone:$tz, fiscal_year_start:$f){ id } }`,
                { id: editId, n: form.name.trim(), l: form.legal_name.trim() || null, t: form.tax_id.trim() || null, c: form.base_currency, tz: form.timezone.trim() || undefined, f: form.fiscal_year_start });
            setEditId(null); await load();
        } catch (e: any) { alert(e.message); } finally { setBusy(false); }
    };
    const makeActive = (c: Company) => {
        setCompany({ id: c.id, name: c.name, base_currency: c.base_currency, kind: c.kind });
        setTimeout(() => window.location.reload(), 50);
    };
    return (
        <div className="p-6 space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
                        <Building className="w-5 h-5 text-primary" /> Companies
                    </h1>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Legal entities you belong to. Set one active before you start.
                    </p>
                </div>
                {!adding && canCreate && (
                    <button onClick={startAdd} className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-md">
                        <Plus className="w-3.5 h-3.5" /> New company
                    </button>
                )}
            </div>
            {error && <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
            {adding && <div className="rounded-xl border border-primary/40 overflow-hidden"><CompanyForm form={form} setForm={setForm} onSubmit={submitAdd} onCancel={() => setAdding(false)} busy={busy} label="Create company" /></div>}
            <div className="rounded-xl border border-border overflow-hidden">
                <div className="grid bg-muted/50 border-b border-border px-4 py-2.5" style={{ gridTemplateColumns: '1fr 120px 90px 110px 120px' }}>
                    {['Company', 'Tax ID', 'Currency', 'Active', ''].map((h, i) => (
                        <span key={i} className="text-xs font-semibold text-muted-foreground">{h}</span>
                    ))}
                </div>
                {loading ? (
                    <div className="flex items-center justify-center h-32 bg-card"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : companies.length === 0 && !adding ? (
                    <div className="px-4 py-12 text-center text-sm text-muted-foreground bg-card">No companies yet. Create the first one above.</div>
                ) : companies.map((c) => (
                    <div key={c.id} className="border-b border-border/50 last:border-0">
                        {editId === c.id ? (
                            <CompanyForm form={form} setForm={setForm} onSubmit={submitEdit} onCancel={() => setEditId(null)} busy={busy} label="Save" />
                        ) : (
                            <div className="grid items-center px-4 py-3 bg-card hover:bg-muted/20 transition-colors group" style={{ gridTemplateColumns: '1fr 120px 90px 110px 120px' }}>
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-sm font-medium text-foreground truncate">{c.name}</span>
                                    {activeCompany?.id === c.id && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-success/15 text-success">active</span>}
                                    <button onClick={() => startEdit(c)} className="p-1 text-muted-foreground hover:text-primary rounded-md opacity-0 group-hover:opacity-100 transition-opacity"><Pencil className="w-3 h-3" /></button>
                                </div>
                                <span className="text-xs text-muted-foreground truncate">{c.tax_id ?? '—'}</span>
                                <span className="text-xs font-mono text-muted-foreground">{c.base_currency}</span>
                                <span className="text-xs">{c.is_active ? <span className="text-success">Yes</span> : <span className="text-muted-foreground">No</span>}</span>
                                <div>
                                    {activeCompany?.id !== c.id && (
                                        <button onClick={() => makeActive(c)} className="text-xs text-primary hover:text-primary/75">Set active</button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}