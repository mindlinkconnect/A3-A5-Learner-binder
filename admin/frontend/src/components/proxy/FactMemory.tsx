import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, Save, Search, Trash2 } from 'lucide-react';
import { gql, iconBtn, inputCls, primaryBtn, secondaryBtn } from '@tracker/ui/components/proxy/ProvidersManagement.tsx';
import { cn } from '@tracker/ui/lib/utils.ts';
type FactSettings = { configured: boolean; reachable: boolean; error: string | null; pending: number; combo_id: string | null; embed_connection_id: string | null; embed_model: string | null };
type Conn = { id: string; name: string; provider: string; models: string[] };
type ApiKey = { id: string; name: string; key_hint: string };
type Fact = { id: string; fact: string; valid_at: string | null; invalid_at: string | null; created_at: string; current: boolean };
const SETTINGS = 'configured reachable error pending combo_id embed_connection_id embed_model';
const time = (iso: string) => new Date(iso).toLocaleString();
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** Graphiti settings: which combo pulls facts out of conversations and which model embeds them, plus the fact browser. */
export function LongTermMemory({ combos }: { combos: { combo_id: string; name: string }[] }) {
    const [settings, setSettings] = useState<FactSettings | null>(null);
    const [draft, setDraft] = useState({ combo_id: '', embed_connection_id: '', embed_model: '' });
    const [conns, setConns] = useState<Conn[]>([]);
    const [keys, setKeys] = useState<ApiKey[]>([]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const show = (s: FactSettings) => {
        setSettings(s);
        setDraft({ combo_id: s.combo_id ?? '', embed_connection_id: s.embed_connection_id ?? '', embed_model: s.embed_model ?? '' });
    };
    useEffect(() => {
        gql(`query { aiFactSettings { ${SETTINGS} } aiProviderConnections { id name provider models } aiProviderCatalog { id category } aiApiKeys { id name key_hint } }`)
            .then((d) => {
                show(d.aiFactSettings);
                // Embeddings need an OpenAI-style endpoint: the local-server providers.
                const local = new Set(d.aiProviderCatalog.filter((p: { category: string }) => p.category === 'local').map((p: { id: string }) => p.id));
                setConns(d.aiProviderConnections.filter((c: Conn) => local.has(c.provider)));
                setKeys(d.aiApiKeys);
            })
            .catch((e) => setError(e.message));
    }, []);
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (settings?.embed_model && draft.embed_model !== settings.embed_model
            && !confirm("Facts already saved were embedded with the old model, so search won't find them well; forget them after switching. Continue?")) return;
        setSaving(true); setError(null);
        try {
            show((await gql(`mutation($c:ID,$e:ID,$m:String){ saveAiFactSettings(combo_id:$c, embed_connection_id:$e, embed_model:$m){ ${SETTINGS} } }`,
                { c: draft.combo_id || null, e: draft.embed_connection_id || null, m: draft.embed_model || null })).saveAiFactSettings);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setSaving(false);
        }
    };
    const conn = conns.find((c) => c.id === draft.embed_connection_id);
    const changed = settings && (draft.combo_id !== (settings.combo_id ?? '') || draft.embed_connection_id !== (settings.embed_connection_id ?? '') || draft.embed_model !== (settings.embed_model ?? ''));
    return (
        <section className="space-y-3">
            <div>
                <h2 className="text-sm font-medium text-foreground">Long-term memory (facts)</h2>
                {settings && (settings.reachable ? (
                    <p className="text-[11px] text-success">Graphiti connected{settings.pending ? ` · ${plural(settings.pending, 'conversation')} waiting to become facts` : ''}</p>
                ) : (
                    <p className="text-[11px] text-warning">{settings.configured ? 'Graphiti unreachable: ' : 'Not set up: '}{settings.error}</p>
                ))}
            </div>
            {error && <div className="p-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-md">{error}</div>}
            <form onSubmit={save} className="rounded-xl border border-border bg-card p-3 space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                    <label className="text-xs text-muted-foreground space-y-1">
                        <span className="block">Combo that pulls out facts</span>
                        <select className={inputCls} value={draft.combo_id} onChange={(e) => setDraft({ ...draft, combo_id: e.target.value })}>
                            <option value="">None</option>
                            {combos.map((c) => <option key={c.combo_id} value={c.combo_id}>{c.name}</option>)}
                        </select>
                    </label>
                    <label className="text-xs text-muted-foreground space-y-1">
                        <span className="block">Embedding connection</span>
                        <select className={inputCls} value={draft.embed_connection_id} onChange={(e) => setDraft({ ...draft, embed_connection_id: e.target.value })}>
                            <option value="">None</option>
                            {conns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                    </label>
                    <label className="text-xs text-muted-foreground space-y-1">
                        <span className="block">Embedding model</span>
                        <input className={inputCls} value={draft.embed_model} list="embed-models" placeholder="nomic-embed-text" maxLength={200}
                            onChange={(e) => setDraft({ ...draft, embed_model: e.target.value })} />
                        <datalist id="embed-models">{conn?.models.map((m) => <option key={m} value={m} />)}</datalist>
                    </label>
                </div>
                <p className="text-[11px] text-muted-foreground">
                    Graphiti sends 3–6 requests per message through the combo, each asking for JSON: pick a simple one (a lead agent with backups, no sub-agents) on a
                    model that is good at JSON. The embedding model runs on your own server, e.g. <code className="font-mono">ollama pull nomic-embed-text</code>; keep it once facts exist.
                </p>
                <button type="submit" className={primaryBtn} disabled={!changed || saving}>
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save
                </button>
            </form>
            {settings?.reachable && <FactBrowser keys={keys} />}
        </section>
    );
}
/** The facts remembered about one owner: you (test runs), an end user (X-User-Id), or an API key's callers without one. */
function FactBrowser({ keys }: { keys: ApiKey[] }) {
    const [kind, setKind] = useState<'me' | 'user' | 'key'>('me');
    const [id, setId] = useState('');
    const [query, setQuery] = useState('');
    const [list, setList] = useState<{ facts: Fact[]; pending: number } | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const owner = { kind, id: kind === 'me' ? null : id.trim() };
    const ready = kind === 'me' || !!owner.id;
    const run = async (fn: () => Promise<void>) => {
        setBusy(true); setError(null);
        try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    const load = () => run(async () => {
        setList((await gql('query($o:AiFactOwner!,$q:String){ aiFacts(owner:$o, query:$q){ pending facts { id fact valid_at invalid_at created_at current } } }', { o: owner, q: query })).aiFacts);
    });
    const forget = () => {
        if (!confirm('Forget everything remembered about this owner? This cannot be undone.')) return;
        run(async () => {
            await gql('mutation($o:AiFactOwner!){ forgetAiFacts(owner:$o) }', { o: owner });
            setList({ facts: [], pending: 0 });
        });
    };
    useEffect(() => { load(); }, []);
    const pickKind = (k: typeof kind) => { setKind(k); setId(k === 'key' ? keys[0]?.id ?? '' : ''); setList(null); };
    return (
        <div className="rounded-xl border border-border bg-card p-3 space-y-3">
            <form onSubmit={(e) => { e.preventDefault(); if (ready) load(); }} className="flex flex-wrap gap-2">
                <select className={cn(inputCls, 'w-44')} value={kind} onChange={(e) => pickKind(e.target.value as typeof kind)} aria-label="Whose facts">
                    <option value="me">Me (test runs)</option>
                    <option value="user">End user (X-User-Id)</option>
                    <option value="key">API key, no X-User-Id</option>
                </select>
                {kind === 'user' && <input className={cn(inputCls, 'w-48')} value={id} onChange={(e) => setId(e.target.value)} placeholder="User id" aria-label="User id" maxLength={100} />}
                {kind === 'key' && (
                    <select className={cn(inputCls, 'w-48')} value={id} onChange={(e) => setId(e.target.value)} aria-label="API key">
                        {!keys.length && <option value="">No API keys</option>}
                        {keys.map((k) => <option key={k.id} value={k.id}>{k.name} (…{k.key_hint})</option>)}
                    </select>
                )}
                <input className={cn(inputCls, 'flex-1 min-w-40')} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search facts (empty: newest)" aria-label="Search facts" />
                <button type="submit" className={primaryBtn} disabled={busy || !ready}>{busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />} Show</button>
                <button type="button" className={cn(secondaryBtn, 'hover:text-destructive')} disabled={busy || !ready || !list?.facts.length} onClick={forget}><Trash2 className="w-3.5 h-3.5" /> Forget</button>
            </form>
            {error && <div className="p-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-md">{error}</div>}
            {list && list.pending > 0 && (
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <Loader2 className="w-3 h-3 animate-spin" /> {plural(list.pending, 'conversation')} still being turned into facts
                    <button type="button" className={iconBtn} onClick={load} aria-label="Refresh facts"><RefreshCw className="w-3 h-3" /></button>
                </div>
            )}
            {list && (!list.facts.length ? (
                <p className="text-xs text-muted-foreground">No facts yet. Switch Facts on for a combo, then talk to it.</p>
            ) : (
                <ul className="divide-y divide-border rounded-md border border-border">
                    {list.facts.map((f) => (
                        <li key={f.id} className="px-2 py-1.5 space-y-0.5">
                            <div className={cn('text-xs', f.current ? 'text-foreground' : 'text-muted-foreground line-through')}>{f.fact}</div>
                            <div className="flex flex-wrap gap-x-3 text-[10px] text-muted-foreground">
                                {!f.current && <span className="text-warning">replaced or ended</span>}
                                {f.valid_at && <span>true from {time(f.valid_at)}</span>}
                                {f.invalid_at && <span>until {time(f.invalid_at)}</span>}
                                <span>learned {time(f.created_at)}</span>
                            </div>
                        </li>
                    ))}
                </ul>
            ))}
        </div>
    );
}
