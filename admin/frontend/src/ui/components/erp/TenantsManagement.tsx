import { useState, useEffect } from 'react';
import { Loader2, Plus, Check, X, Globe } from 'lucide-react';
import { api } from '../../lib/api';
type Membership = {
    id: string;
    is_owner: boolean;
    tenant: { id: string; name: string; slug: string; plan: string; is_active: boolean };
};
const gql = (query: string, variables?: any) =>
    api.post('/graphql', { query, variables }).then((r) => {
        if (r.data.errors) throw new Error(r.data.errors[0]?.message);
        return r.data.data;
    });
const inputCls = 'w-full px-2.5 py-1.5 text-sm bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring';
const labelCls = 'text-xs text-muted-foreground mb-1 block';
const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export function TenantsManagement() {
    const [rows, setRows] = useState<Membership[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [adding, setAdding] = useState(false);
    const [name, setName] = useState('');
    const [slug, setSlug] = useState('');
    const [slugTouched, setSlugTouched] = useState(false);
    const [busy, setBusy] = useState(false);
    const load = async () => {
        setLoading(true); setError(null);
        try {
            const d = await gql(`{ myTenants { id is_owner tenant { id name slug plan is_active } } }`);
            setRows(d.myTenants ?? []);
        } catch (e: any) { setError(e.message); } finally { setLoading(false); }
    };
    useEffect(() => { load(); }, []);
    const create = async () => {
        setBusy(true);
        try {
            await gql(`mutation($n:String!,$s:String!){ createTenant(name:$n, slug:$s){ id } }`,
                { n: name.trim(), s: (slugTouched ? slug : slugify(name)).trim() });
            setAdding(false); setName(''); setSlug(''); setSlugTouched(false); await load();
        } catch (e: any) { alert(e.message); } finally { setBusy(false); }
    };
    return (
        <div className="p-6 max-w-3xl space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
                        <Globe className="w-5 h-5 text-primary" /> Tenants
                    </h1>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Top-level isolation boundary. Each tenant has its own companies, data and users. (Creating a tenant requires Super Administrator.)
                    </p>
                </div>
                {!adding && (
                    <button onClick={() => setAdding(true)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-md">
                        <Plus className="w-3.5 h-3.5" /> New tenant
                    </button>
                )}
            </div>
            {error && <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
            {adding && (
                <div className="rounded-xl border border-primary/40 bg-card p-4 space-y-3">
                    <div className="grid gap-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
                        <div><label className={labelCls}>Tenant name *</label>
                            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Northwind Group" className={inputCls} /></div>
                        <div><label className={labelCls}>Slug (subdomain)</label>
                            <input value={slugTouched ? slug : slugify(name)} onChange={(e) => { setSlug(slugify(e.target.value)); setSlugTouched(true); }} placeholder="northwind" className={inputCls} /></div>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={create} disabled={busy || !name.trim()} className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground rounded-md">
                            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Create tenant
                        </button>
                        <button onClick={() => setAdding(false)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-secondary hover:bg-secondary/80 text-foreground rounded-md">
                            <X className="w-3 h-3" /> Cancel
                        </button>
                    </div>
                </div>
            )}
            <div className="rounded-xl border border-border overflow-hidden">
                <div className="grid bg-muted/50 border-b border-border px-4 py-2.5" style={{ gridTemplateColumns: '1fr 160px 100px 90px' }}>
                    {['Tenant', 'Slug', 'Plan', 'Role'].map((h) => (
                        <span key={h} className="text-xs font-semibold text-muted-foreground">{h}</span>
                    ))}
                </div>
                {loading ? (
                    <div className="flex items-center justify-center h-32 bg-card"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : rows.length === 0 ? (
                    <div className="px-4 py-12 text-center text-sm text-muted-foreground bg-card">You don't belong to any tenant yet.</div>
                ) : rows.map((m) => (
                    <div key={m.id} className="grid items-center px-4 py-3 bg-card border-b border-border/50 last:border-0" style={{ gridTemplateColumns: '1fr 160px 100px 90px' }}>
                        <span className="text-sm font-medium text-foreground truncate">{m.tenant.name}</span>
                        <span className="text-xs font-mono text-muted-foreground">{m.tenant.slug}</span>
                        <span className="text-xs text-muted-foreground capitalize">{m.tenant.plan}</span>
                        <span className="text-xs">{m.is_owner ? <span className="text-primary">Owner</span> : <span className="text-muted-foreground">Member</span>}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}