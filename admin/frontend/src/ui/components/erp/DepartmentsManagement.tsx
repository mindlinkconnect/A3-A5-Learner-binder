import { useState, useEffect } from 'react';
import { Loader2, Plus, Check, X, Network } from 'lucide-react';
import { api } from '../../lib/api';
import { useOrgStore } from '../../store/useOrgStore';
import { treeOrder } from '../../lib/utils';
type Company = { id: string; name: string };
type Department = { id: string; parent_id: string | null; name: string; code: string | null; is_active: boolean };
const gql = (query: string, variables?: any) =>
    api.post('/graphql', { query, variables }).then((r) => {
        if (r.data.errors) throw new Error(r.data.errors[0]?.message);
        return r.data.data;
    });
const inputCls = 'w-full px-2.5 py-1.5 text-sm bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring';
export function DepartmentsManagement() {
    const { company } = useOrgStore();
    const [companies, setCompanies] = useState<Company[]>([]);
    const [companyId, setCompanyId] = useState<string>(company?.id ?? '');
    const [rows, setRows] = useState<Department[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [parentId, setParentId] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        gql(`{ orgCompanies { id name } }`).then((d) => {
            setCompanies(d.orgCompanies ?? []);
            if (!companyId && d.orgCompanies?.[0]) setCompanyId(d.orgCompanies[0].id);
        }).catch((e) => setError(e.message));
    }, []);
    const load = async (cid: string) => {
        if (!cid) { setRows([]); setLoading(false); return; }
        setLoading(true); setError(null);
        try {
            const d = await gql(`query($c:String!){ orgDepartments(company_id:$c){ id parent_id name code is_active } }`, { c: cid });
            setRows(d.orgDepartments ?? []);
        } catch (e: any) { setError(e.message); } finally { setLoading(false); }
    };
    useEffect(() => { load(companyId); }, [companyId]);
    const create = async () => {
        if (!name.trim() || !companyId) return;
        setBusy(true);
        try {
            await gql(`mutation($c:String!,$n:String!,$code:String,$p:String){ createDepartment(company_id:$c, name:$n, code:$code, parent_id:$p){ id } }`,
                { c: companyId, n: name.trim(), code: code.trim() || null, p: parentId || null });
            setName(''); setCode(''); await load(companyId);
        } catch (e: any) { alert(e.message); } finally { setBusy(false); }
    };
    const tree = treeOrder(rows);
    return (
        <div className="p-6 space-y-6">
            <div className="flex items-center justify-between gap-4">
                <div>
                    <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
                        <Network className="w-5 h-5 text-primary" /> Departments
                    </h1>
                    <p className="text-xs text-muted-foreground mt-0.5">Teams within a company. Nest them for divisions, sections and units.</p>
                </div>
                <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={inputCls + ' w-56'}>
                    <option value="">Select company…</option>
                    {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
            </div>
            {error && <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
            <div className="rounded-xl border border-border overflow-hidden">
                <div className="grid bg-muted/50 border-b border-border px-4 py-2.5" style={{ gridTemplateColumns: '1fr 140px 90px' }}>
                    {['Department', 'Code', 'Active'].map((h) => <span key={h} className="text-xs font-semibold text-muted-foreground">{h}</span>)}
                </div>
                {loading ? (
                    <div className="flex items-center justify-center h-24 bg-card"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : rows.length === 0 ? (
                    <div className="px-4 py-10 text-center text-sm text-muted-foreground bg-card">{companyId ? 'No departments yet.' : 'Select a company.'}</div>
                ) : tree.map((d) => (
                    <div key={d.id} className="grid items-center px-4 py-3 bg-card border-b border-border/50 last:border-0" style={{ gridTemplateColumns: '1fr 140px 90px' }}>
                        <span className="text-sm font-medium text-foreground truncate" style={{ paddingLeft: d.depth * 20 }}>{d.depth > 0 && <span className="text-muted-foreground">└ </span>}{d.name}</span>
                        <span className="text-xs font-mono text-muted-foreground">{d.code ?? '—'}</span>
                        <span className="text-xs">{d.is_active ? <span className="text-success">Yes</span> : <span className="text-muted-foreground">No</span>}</span>
                    </div>
                ))}
                {companyId && (
                    <div className="flex items-end gap-2 px-4 py-3 bg-card border-t border-border">
                        <div className="flex-1"><label className="text-xs text-muted-foreground mb-1 block">Name</label>
                            <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} placeholder="e.g. Operations" className={inputCls} /></div>
                        <div className="w-56"><label className="text-xs text-muted-foreground mb-1 block">Under</label>
                            <select value={parentId} onChange={(e) => setParentId(e.target.value)} className={inputCls}>
                                <option value="">— Top level —</option>
                                {tree.map((d) => <option key={d.id} value={d.id}>{'\u00a0\u00a0'.repeat(d.depth)}{d.name}</option>)}
                            </select></div>
                        <div className="w-32"><label className="text-xs text-muted-foreground mb-1 block">Code</label>
                            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="OPS" className={inputCls} /></div>
                        <button onClick={create} disabled={busy || !name.trim()} className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground rounded-md h-[34px]">
                            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />} Add
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}