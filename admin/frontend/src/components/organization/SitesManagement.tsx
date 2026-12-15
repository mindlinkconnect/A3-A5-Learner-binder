// Sites (Organization › Sites): each school's or client's website links to the shared sign-in page with ?site=<code>.
// That page offers only the site's apps, and new people ask to join the site's company (its admin approves).
import { useEffect, useState } from 'react';
import { Check, Copy, Globe, Loader2, Pencil, Plus, X } from 'lucide-react';
import { gql, inputCls, labelCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';

type App = { id: string; name: string };
type Site = { id: string; code: string; name: string; website: string | null; is_active: boolean; company_id: string; company_name: string; apps: App[] };
const EMPTY = { code: '', name: '', company_id: '', website: '', group_ids: [] as string[] };
const COLS = '1fr 160px 160px 1.4fr 70px 40px';
const FIELDS = 'id code name website is_active company_id company_name apps { id name }';

/** The link a school puts on its website: the shared sign-in page, with this site's code. */
export const signInLink = (code: string) => {
    const host = import.meta.env.PUBLIC_LOGIN_HOST || import.meta.env.PUBLIC_APP_DOMAIN || location.hostname;
    return `${location.protocol}//${host}${location.port ? ':' + location.port : ''}/login?site=${encodeURIComponent(code)}`;
};

export function SitesManagement() {
    const [rows, setRows] = useState<Site[]>([]);
    const [options, setOptions] = useState<{ companies: App[]; apps: App[] }>({ companies: [], apps: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [form, setForm] = useState(EMPTY);
    const [editing, setEditing] = useState<Site | null>(null);
    const [busy, setBusy] = useState(false);
    const [copied, setCopied] = useState<string | null>(null);

    const load = async () => {
        setError(null);
        try {
            const d = await gql(`{ sites { ${FIELDS} } siteFormOptions { companies { id name } apps { id name } } }`);
            setRows(d.sites ?? []);
            setOptions(d.siteFormOptions ?? { companies: [], apps: [] });
        } catch (e: any) { setError(e.message); } finally { setLoading(false); }
    };
    useEffect(() => { load(); }, []);

    const set = (k: 'code' | 'name' | 'company_id' | 'website') => (e: { target: { value: string } }) =>
        setForm((f) => ({ ...f, [k]: k === 'code' ? e.target.value.toLowerCase() : e.target.value }));
    const toggleApp = (id: string) => setForm((f) => ({ ...f, group_ids: f.group_ids.includes(id) ? f.group_ids.filter((x) => x !== id) : [...f.group_ids, id] }));
    const edit = (s: Site) => { setEditing(s); setForm({ code: s.code, name: s.name, company_id: s.company_id, website: s.website ?? '', group_ids: s.apps.map((a) => a.id) }); };
    const cancel = () => { setEditing(null); setForm(EMPTY); };
    const save = async () => {
        setBusy(true);
        try {
            const input = { ...form, id: editing?.id, code: form.code.trim(), name: form.name.trim(), website: form.website.trim() || null };
            await gql(`mutation($input: SiteInput!) { saveSite(input: $input) { id } }`, { input });
            cancel();
            await load();
        } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    // A turned-off site's link shows "isn't active"; its people and requests stay.
    const toggleActive = async (s: Site) => {
        try { await gql(`mutation($id: ID!, $a: Boolean!) { setSiteActive(id: $id, active: $a) { id } }`, { id: s.id, a: !s.is_active }); await load(); }
        catch (e: any) { setError(e.message); }
    };
    const copy = async (s: Site) => {
        await navigator.clipboard.writeText(signInLink(s.code));
        setCopied(s.id);
        setTimeout(() => setCopied((c) => (c === s.id ? null : c)), 1500);
    };
    const codeChanged = !!editing && form.code.trim() !== editing.code;

    return (
        <div className="p-6 space-y-6">
            <PageHeader icon={<Globe className="w-5 h-5 text-primary" />} title="Sites"
                subtitle="Each school's sign-in link offers only its apps. New people ask to join, and the school's admin approves them." />
            <ErrorBanner message={error} />
            <div className="rounded-xl border border-border overflow-hidden">
                <div className="grid bg-muted/50 border-b border-border px-4 py-2.5" style={{ gridTemplateColumns: COLS }}>
                    {['Site', 'School', 'Apps', 'Sign-in link', 'Active', ''].map((h) => <span key={h} className="text-xs font-semibold text-muted-foreground">{h}</span>)}
                </div>
                {loading ? (
                    <div className="flex items-center justify-center h-24 bg-card"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : rows.length === 0 ? (
                    <div className="px-4 py-10 text-center text-sm text-muted-foreground bg-card">No sites yet.</div>
                ) : rows.map((s) => (
                    <div key={s.id} className={`grid items-center gap-2 px-4 py-3 border-b border-border/50 last:border-0 ${s.id === editing?.id ? 'bg-primary/5' : 'bg-card'}`} style={{ gridTemplateColumns: COLS }}>
                        <span className="text-sm font-medium text-foreground truncate" title={s.website ?? undefined}>{s.name}</span>
                        <span className="text-xs text-muted-foreground truncate">{s.company_name}</span>
                        <span className="text-xs text-foreground truncate">{s.apps.map((a) => a.name).join(', ')}</span>
                        <span className="flex items-center gap-1.5 min-w-0">
                            <code className="text-xs text-muted-foreground truncate">{signInLink(s.code)}</code>
                            <button onClick={() => copy(s)} className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted shrink-0" aria-label={`Copy the sign-in link of ${s.name}`}>
                                {copied === s.id ? <Check className="w-3 h-3 text-success" /> : <Copy className="w-3 h-3" />}
                            </button>
                        </span>
                        <button onClick={() => toggleActive(s)} className="text-xs text-left w-fit hover:underline" title={s.is_active ? 'Turn this site off' : 'Turn this site back on'}>
                            {s.is_active ? <span className="text-success">Yes</span> : <span className="text-muted-foreground">No</span>}
                        </button>
                        <button onClick={() => edit(s)} className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted w-fit" aria-label={`Edit ${s.name}`}><Pencil className="w-3 h-3" /></button>
                    </div>
                ))}
                <div className="px-4 py-3 bg-card border-t border-border space-y-3">
                    <div className="flex flex-wrap items-end gap-2">
                        <div className="flex-1 min-w-48"><label className={labelCls} htmlFor="site-name">Name</label>
                            <input id="site-name" value={form.name} onChange={set('name')} placeholder="e.g. St. Mary's Academy" className={inputCls} /></div>
                        <div className="w-44"><label className={labelCls} htmlFor="site-code">Code (in the link)</label>
                            <input id="site-code" value={form.code} onChange={set('code')} placeholder="stmarys" className={inputCls + ' font-mono'} /></div>
                        <div className="w-56"><label className={labelCls} htmlFor="site-school">School</label>
                            <select id="site-school" value={form.company_id} onChange={set('company_id')} className={inputCls}>
                                <option value="">Select the school's company…</option>
                                {options.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select></div>
                        <div className="flex-1 min-w-48"><label className={labelCls} htmlFor="site-website">Website (optional)</label>
                            <input id="site-website" value={form.website} onChange={set('website')} placeholder="https://stmarys.edu.ph" className={inputCls} /></div>
                    </div>
                    <fieldset>
                        <legend className={labelCls}>Apps offered on its sign-in page</legend>
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                            {options.apps.map((a) => (
                                <label key={a.id} className="flex items-center gap-1.5 text-sm text-foreground">
                                    <input type="checkbox" checked={form.group_ids.includes(a.id)} onChange={() => toggleApp(a.id)} /> {a.name}
                                </label>
                            ))}
                        </div>
                    </fieldset>
                    {codeChanged && <p className="text-xs text-warning" role="alert">Old sign-in links stop working.</p>}
                    <div className="flex gap-2">
                        <button onClick={save} disabled={busy || !form.name.trim() || !form.code.trim()} className={btnPrimary}>
                            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : editing ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />} {editing ? 'Save' : 'Add site'}
                        </button>
                        {editing && <button onClick={cancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button>}
                    </div>
                </div>
            </div>
        </div>
    );
}
