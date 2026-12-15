import { useState, useEffect } from 'react';
import { Loader2, SlidersHorizontal, CheckCircle2 } from 'lucide-react';
import { api } from '@tracker/ui/lib/api.ts';
import { LANGUAGES } from '@tracker/ui/lib/i18n.ts';
const QUERY = `query { platformSettings { company_timezone enabled_languages default_language } }`;
const MUTATION = `mutation($tz: String, $langs: [String!], $def: String){ updatePlatformSettings(company_timezone: $tz, enabled_languages: $langs, default_language: $def){ company_timezone enabled_languages default_language } }`;
// The runtime's own list of IANA zones (Asia/Manila, …); older browsers fall back to typing it.
const ZONES: string[] = (Intl as any).supportedValuesOf?.('timeZone') ?? [];
export function GeneralSettings() {
    const [tz, setTz] = useState('UTC');
    // The UI languages people may choose, and the one new accounts and the sign-in page start in.
    const [langs, setLangs] = useState<string[]>(LANGUAGES.map((l) => l.code));
    const [def, setDef] = useState('en');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        api.post('/graphql', { query: QUERY }).then(res => {
            if (res.data.errors) setError(res.data.errors[0]?.message);
            const s = res.data.data?.platformSettings;
            if (s) { setTz(s.company_timezone); if (s.enabled_languages) setLangs(s.enabled_languages); if (s.default_language) setDef(s.default_language); }
        }).catch(e => setError(e.message)).finally(() => setLoading(false));
    }, []);
    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            if (!langs.length) throw new Error('Keep at least one language on.');
            if (!langs.includes(def)) throw new Error('Pick a default language that is on.');
            const res = await api.post('/graphql', { query: MUTATION, variables: { tz, langs, def } });
            if (res.data.errors) throw new Error(res.data.errors[0]?.message);
            setSaved(true);
            setTimeout(() => setSaved(false), 1500);
        } catch (e: any) {
            setError(e.message ?? 'Save failed');
        } finally {
            setSaving(false);
        }
    };
    if (loading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
    const inputCls = 'w-full px-3 py-2 text-sm border border-border rounded-lg bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-ring';
    return (
        <div className="max-w-xl">
            <div className="mb-6">
                <div className="flex items-center gap-2 mb-1">
                    <SlidersHorizontal className="w-5 h-5 text-primary" />
                    <h1 className="text-xl font-semibold text-foreground">General</h1>
                </div>
                <p className="text-sm text-muted-foreground">Defaults for the whole platform.</p>
            </div>
            <div className="bg-card border border-border rounded-2xl px-5 py-4 space-y-4">
                <div>
                    <label htmlFor="company-tz" className="text-xs text-muted-foreground block mb-1">Timezone for new companies</label>
                    {ZONES.length ? (
                        <select id="company-tz" value={tz} onChange={e => setTz(e.target.value)} className={inputCls}>
                            {!ZONES.includes(tz) && <option value={tz}>{tz}</option>}
                            {ZONES.map(z => <option key={z} value={z}>{z}</option>)}
                        </select>
                    ) : (
                        <input id="company-tz" value={tz} onChange={e => setTz(e.target.value)} placeholder="Asia/Manila" className={inputCls} />
                    )}
                    <p className="text-[11px] text-muted-foreground mt-1">
                        A new company starts with this; each company can change its own under Organization → Companies.
                        HR attendance and payroll read times in the company's timezone.
                    </p>
                </div>
                <fieldset className="border-t border-border pt-4 space-y-2">
                    <legend className="text-sm font-semibold text-foreground">Languages</legend>
                    <p className="text-[11px] text-muted-foreground">The languages people can choose on their profile, on the web and the phone. Someone using a language you switch off sees the default instead.</p>
                    {LANGUAGES.map((l) => (
                        <label key={l.code} className="flex items-center gap-2 text-sm text-foreground">
                            <input type="checkbox" checked={langs.includes(l.code)} onChange={(e) => setLangs((x) => (e.target.checked ? LANGUAGES.map((y) => y.code).filter((c) => c === l.code || x.includes(c)) : x.filter((c) => c !== l.code)))} className="rounded-md" />
                            <span lang={l.code}>{l.label}</span>
                        </label>
                    ))}
                    <div>
                        <label htmlFor="default-language" className="text-xs text-muted-foreground block mb-1">Default language</label>
                        <select id="default-language" value={def} onChange={e => setDef(e.target.value)} className={inputCls}>
                            {LANGUAGES.filter((l) => langs.includes(l.code)).map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.label}</option>)}
                        </select>
                        <p className="text-[11px] text-muted-foreground mt-1">What new accounts and the sign-in page start in. The phone app has English and Filipino; other languages show in English there.</p>
                    </div>
                </fieldset>
                <div className="flex items-center justify-end gap-2">
                    {saved && <CheckCircle2 className="w-4 h-4 text-success" />}
                    <button onClick={save} disabled={saving}
                        className="px-3 py-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg disabled:opacity-50 flex items-center gap-1.5">
                        {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save
                    </button>
                </div>
                {error && <p className="text-xs text-destructive">{error}</p>}
            </div>
        </div>
    );
}
