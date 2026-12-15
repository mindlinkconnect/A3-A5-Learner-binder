import { useState, useEffect } from 'react';
import { Loader2, Plus, MapPin, Pencil, Check, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useOrgStore } from '../../store/useOrgStore';
import { treeOrder } from '../../lib/utils';
type Company = { id: string; name: string };
type Location = {
    id: string; parent_id: string | null; type: string; name: string; code: string | null;
    address: string | null; city: string | null; country_code: string | null; is_active: boolean;
};
// Same values as the LocationType enum (prisma/schema/tenancy.prisma).
const AREAS = ['region', 'area', 'district', 'zone'];
const PLACES = ['headquarters', 'branch', 'store', 'outlet', 'office', 'warehouse', 'facility', 'site', 'campus', 'building', 'floor'];
const label = (t: string) => t[0].toUpperCase() + t.slice(1);
const gql = (query: string, variables?: any) =>
    api.post('/graphql', { query, variables }).then((r) => {
        if (r.data.errors) throw new Error(r.data.errors[0]?.message);
        return r.data.data;
    });
const inputCls = 'w-full px-2.5 py-1.5 text-sm bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring';
const COLS = '1fr 120px 110px 180px 70px 40px';
const EMPTY = { type: 'branch', name: '', parent_id: '', code: '', address: '', city: '', country_code: '' };
export function LocationsManagement() {
    const { company } = useOrgStore();
    const [companies, setCompanies] = useState<Company[]>([]);
    const [companyId, setCompanyId] = useState<string>(company?.id ?? '');
    const [rows, setRows] = useState<Location[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [form, setForm] = useState(EMPTY);
    const [busy, setBusy] = useState(false);
    // The location being edited in the form below, or null when the form adds a new one.
    const [editId, setEditId] = useState<string | null>(null);
    const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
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
            const d = await gql(`query($c:String!){ orgLocations(company_id:$c){ id parent_id type name code address city country_code is_active } }`, { c: cid });
            setRows(d.orgLocations ?? []);
        } catch (e: any) { setError(e.message); } finally { setLoading(false); }
    };
    useEffect(() => { load(companyId); }, [companyId]);
    const create = async () => {
        if (!form.name.trim() || !companyId) return;
        setBusy(true);
        try {
            const v = Object.fromEntries(Object.entries(form).map(([k, x]) => [k, x.trim() || null]));
            if (editId) {
                await gql(`mutation($id:ID!,$type:LocationType,$name:String,$parent_id:String,$code:String,$address:String,$city:String,$country_code:String){
                    updateLocation(id:$id, type:$type, name:$name, parent_id:$parent_id, code:$code, address:$address, city:$city, country_code:$country_code){ id } }`,
                    { id: editId, ...v });
                setEditId(null);
                setForm(EMPTY);
            } else {
                await gql(`mutation($c:String!,$type:LocationType!,$name:String!,$parent_id:String,$code:String,$address:String,$city:String,$country_code:String){
                    createLocation(company_id:$c, type:$type, name:$name, parent_id:$parent_id, code:$code, address:$address, city:$city, country_code:$country_code){ id } }`,
                    { c: companyId, ...v });
                setForm((f) => ({ ...EMPTY, type: f.type, parent_id: f.parent_id }));
            }
            await load(companyId);
        } catch (e: any) { alert(e.message); } finally { setBusy(false); }
    };
    const edit = (l: Location) => {
        setEditId(l.id);
        setForm({ type: l.type, name: l.name, parent_id: l.parent_id ?? '', code: l.code ?? '', address: l.address ?? '', city: l.city ?? '', country_code: l.country_code ?? '' });
    };
    const cancelEdit = () => { setEditId(null); setForm(EMPTY); };
    // Closing a school keeps its records; it just stops being offered in pickers.
    const toggleActive = async (l: Location) => {
        try {
            await gql(`mutation($id:ID!,$a:Boolean){ updateLocation(id:$id, is_active:$a){ id } }`, { id: l.id, a: !l.is_active });
            await load(companyId);
        } catch (e: any) { alert(e.message); }
    };
    // A location can't move under itself or one of its own places.
    const underEdited = (id: string | null): boolean => !!editId && !!id && (id === editId || underEdited(rows.find((r) => r.id === id)?.parent_id ?? null));
    const tree = treeOrder(rows);
    return (
        <div className="p-6 space-y-6">
            <div className="flex items-center justify-between gap-4">
                <div>
                    <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
                        <MapPin className="w-5 h-5 text-primary" /> Locations
                    </h1>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Places the company works at, grouped by area: Region → District → Store, Campus → Building → Floor.
                    </p>
                </div>
                <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={inputCls + ' w-56'}>
                    <option value="">Select company…</option>
                    {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
            </div>
            {error && <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
            <div className="rounded-xl border border-border overflow-hidden">
                <div className="grid bg-muted/50 border-b border-border px-4 py-2.5" style={{ gridTemplateColumns: COLS }}>
                    {['Location', 'Type', 'Code', 'City', 'Active', ''].map((h) => <span key={h} className="text-xs font-semibold text-muted-foreground">{h}</span>)}
                </div>
                {loading ? (
                    <div className="flex items-center justify-center h-24 bg-card"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : tree.length === 0 ? (
                    <div className="px-4 py-10 text-center text-sm text-muted-foreground bg-card">{companyId ? 'No locations yet.' : 'Select a company.'}</div>
                ) : tree.map((l) => (
                    <div key={l.id} className={`grid items-center px-4 py-3 border-b border-border/50 last:border-0 ${l.id === editId ? 'bg-primary/5' : 'bg-card'}`} style={{ gridTemplateColumns: COLS }}>
                        <span className="text-sm font-medium text-foreground truncate" style={{ paddingLeft: l.depth * 20 }} title={l.address ?? undefined}>
                            {l.depth > 0 && <span className="text-muted-foreground">└ </span>}{l.name}
                        </span>
                        <span className={`text-xs ${AREAS.includes(l.type) ? 'text-primary' : 'text-foreground'}`}>{label(l.type)}</span>
                        <span className="text-xs font-mono text-muted-foreground">{l.code ?? '—'}</span>
                        <span className="text-xs text-muted-foreground truncate">{[l.city, l.country_code].filter(Boolean).join(', ') || '—'}</span>
                        <button onClick={() => toggleActive(l)} className="text-xs text-left w-fit hover:underline" title={l.is_active ? 'Close this location' : 'Reopen this location'}>
                            {l.is_active ? <span className="text-success">Yes</span> : <span className="text-muted-foreground">No</span>}
                        </button>
                        <button onClick={() => edit(l)} className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted w-fit" aria-label={`Edit ${l.name}`}><Pencil className="w-3 h-3" /></button>
                    </div>
                ))}
                {companyId && (
                    <div className="px-4 py-3 bg-card border-t border-border space-y-2">
                        <div className="flex items-end gap-2">
                            <div className="w-40"><label className="text-xs text-muted-foreground mb-1 block">Type</label>
                                <select value={form.type} onChange={set('type')} className={inputCls}>
                                    <optgroup label="Areas">{AREAS.map((t) => <option key={t} value={t}>{label(t)}</option>)}</optgroup>
                                    <optgroup label="Places">{PLACES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</optgroup>
                                </select></div>
                            <div className="flex-1"><label className="text-xs text-muted-foreground mb-1 block">Name</label>
                                <input value={form.name} onChange={set('name')} onKeyDown={(e) => e.key === 'Enter' && create()} placeholder="e.g. Cebu Branch" className={inputCls} /></div>
                            <div className="w-56"><label className="text-xs text-muted-foreground mb-1 block">Under</label>
                                <select value={form.parent_id} onChange={set('parent_id')} className={inputCls}>
                                    <option value="">— Top level —</option>
                                    {tree.filter((l) => !underEdited(l.id)).map((l) => <option key={l.id} value={l.id}>{'  '.repeat(l.depth)}{l.name} ({label(l.type)})</option>)}
                                </select></div>
                        </div>
                        <div className="flex items-end gap-2">
                            <div className="w-32"><label className="text-xs text-muted-foreground mb-1 block">Code</label>
                                <input value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} placeholder="CEB" className={inputCls} /></div>
                            <div className="flex-1"><label className="text-xs text-muted-foreground mb-1 block">Address</label>
                                <input value={form.address} onChange={set('address')} placeholder="Street, building" className={inputCls} /></div>
                            <div className="w-40"><label className="text-xs text-muted-foreground mb-1 block">City</label>
                                <input value={form.city} onChange={set('city')} placeholder="Cebu City" className={inputCls} /></div>
                            <div className="w-20"><label className="text-xs text-muted-foreground mb-1 block">Country</label>
                                <input value={form.country_code} onChange={(e) => setForm((f) => ({ ...f, country_code: e.target.value.toUpperCase().slice(0, 2) }))} placeholder="PH" maxLength={2} className={inputCls} /></div>
                            <button onClick={create} disabled={busy || !form.name.trim()} className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground rounded-md h-[34px]">
                                {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : editId ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />} {editId ? 'Save' : 'Add'}
                            </button>
                            {editId && (
                                <button onClick={cancelEdit} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-border hover:bg-muted text-foreground rounded-md h-[34px]">
                                    <X className="w-3 h-3" /> Cancel
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
