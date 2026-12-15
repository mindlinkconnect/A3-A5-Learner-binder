import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Download, ExternalLink, Loader2, Pencil, Plus, RotateCw, Search, Sparkles, Trash2, X } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, iconBtn, inputCls, primaryBtn, secondaryBtn } from '@tracker/ui/components/proxy/ProvidersManagement.tsx';
type Skill = { id: string; source: string; skill_id: string; name: string; description: string; path: string; extra_files: string[]; updated_at: string };
type Hit = { source: string; skill_id: string; name: string; installs: number; installed_id: string | null };
const SKILL = 'id source skill_id name description path extra_files updated_at';
const HIT = 'source skill_id name installs installed_id';
const VIEWS = [{ id: 'all-time', label: 'All time' }, { id: 'trending', label: 'Trending' }, { id: 'hot', label: 'Hot' }] as const;
type View = (typeof VIEWS)[number]['id'];
const keyOf = (s: { source: string; skill_id: string }) => `${s.source}/${s.skill_id}`;
const fmt = new Intl.NumberFormat(undefined, { notation: 'compact' });
export function SkillsManagement() {
    const [skills, setSkills] = useState<Skill[]>([]);
    const [loading, setLoading] = useState(true);
    const [q, setQ] = useState('');
    const [hits, setHits] = useState<Hit[] | null>(null);
    const [searching, setSearching] = useState(false);
    const [view, setView] = useState<View>('all-time');
    const [board, setBoard] = useState<{ skills: Hit[]; page: number; total: number; has_more: boolean } | null>(null);
    const [boardLoading, setBoardLoading] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [draft, setDraft] = useState<{ id: string | null; name: string; description: string; body: string } | null>(null);
    useEffect(() => {
        gql(`query { aiSkills { ${SKILL} } }`)
            .then((d) => setSkills(d.aiSkills))
            .catch((e) => setError(e.message))
            .finally(() => setLoading(false));
    }, []);
    const browse = async (v: View, page: number) => {
        setBoardLoading(true); setError(null);
        try {
            const d = (await gql(`query($v:String!,$p:Int!){ browseAiSkills(view:$v, page:$p){ skills { ${HIT} } total has_more } }`, { v, p: page })).browseAiSkills;
            setBoard((b) => ({ ...d, page, skills: page && b ? [...b.skills, ...d.skills] : d.skills }));
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBoardLoading(false);
        }
    };
    useEffect(() => { setBoard(null); browse(view, 0); }, [view]);
    /** Marks a catalog skill downloaded (id) or not (null) in the leaderboard and the search results. */
    const mark = (key: string, id: string | null) => {
        const set = (hs: Hit[]) => hs.map((h) => (keyOf(h) === key ? { ...h, installed_id: id } : h));
        setHits((hs) => hs && set(hs));
        setBoard((b) => b && { ...b, skills: set(b.skills) });
    };
    const search = async (e: React.FormEvent) => {
        e.preventDefault();
        if (q.trim().length < 2) return;
        setSearching(true); setError(null);
        try {
            setHits((await gql(`query($q:String!){ searchAiSkills(q:$q){ ${HIT} } }`, { q })).searchAiSkills);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setSearching(false);
        }
    };
    const install = async (s: { source: string; skill_id: string }) => {
        setBusy(keyOf(s)); setError(null);
        try {
            const row: Skill = (await gql(`mutation($s:String!,$id:String!){ installAiSkill(source:$s, skill_id:$id){ ${SKILL} } }`, { s: s.source, id: s.skill_id })).installAiSkill;
            setSkills((all) => [...all.filter((x) => x.id !== row.id), row].sort((a, b) => a.name.localeCompare(b.name)));
            mark(keyOf(row), row.id);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusy(null);
        }
    };
    /** Opens a custom skill in the form; its instructions are loaded only now, the list leaves them out. */
    const edit = async (s: Skill) => {
        setBusy(keyOf(s)); setError(null);
        try {
            const row = (await gql('query($id:ID!){ aiSkill(id:$id){ id name description body } }', { id: s.id })).aiSkill;
            if (!row) throw new Error('Skill not found');
            setDraft(row);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusy(null);
        }
    };
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!draft) return;
        setBusy('draft'); setError(null);
        try {
            const row: Skill = (await gql(`mutation($id:ID,$n:String!,$d:String!,$b:String!){ saveAiSkill(id:$id, name:$n, description:$d, body:$b){ ${SKILL} } }`, { id: draft.id, n: draft.name, d: draft.description, b: draft.body })).saveAiSkill;
            setSkills((all) => [...all.filter((x) => x.id !== row.id), row].sort((a, b) => a.name.localeCompare(b.name)));
            setDraft(null);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusy(null);
        }
    };
    const remove = async (s: Skill) => {
        if (!confirm(`Delete skill "${s.name}"?`)) return;
        setBusy(keyOf(s)); setError(null);
        try {
            await gql('mutation($id:ID!){ deleteAiSkill(id:$id) }', { id: s.id });
            setSkills((all) => all.filter((x) => x.id !== s.id));
            mark(keyOf(s), null);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusy(null);
        }
    };
    return (
        <div className="flex-1 overflow-auto">
            <div className="p-6 space-y-6">
                <div>
                    <h1 className="text-xl font-semibold text-foreground">Skills</h1>
                    <p className="text-xs text-muted-foreground mt-0.5">Browse the skills.sh catalog online or write your own. Only the skills you download or create are stored, and any agent on any provider can use them.</p>
                </div>
                {error && <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
                <section className="space-y-3">
                    <div className="flex items-center">
                        <h2 className="text-sm font-medium text-foreground">Your skills</h2>
                        {!draft && <button className={cn(secondaryBtn, 'ml-auto')} onClick={() => setDraft({ id: null, name: '', description: '', body: '' })}><Plus className="w-3.5 h-3.5" /> New skill</button>}
                    </div>
                    {draft && (
                        <form onSubmit={save} className="rounded-xl border border-border bg-card p-3 space-y-2 max-w-2xl">
                            <input className={inputCls} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={100} required autoFocus placeholder="Name, e.g. code-review" aria-label="Skill name" />
                            <input className={inputCls} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} maxLength={10000} placeholder="When agents should use it" aria-label="Skill description" />
                            <textarea className={cn(inputCls, 'text-xs font-mono resize-y')} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} rows={10} required placeholder="Instructions (Markdown), like the body of a SKILL.md" aria-label="Skill instructions" />
                            <div className="flex gap-2 justify-end">
                                <button type="button" className={secondaryBtn} onClick={() => setDraft(null)}>Cancel</button>
                                <button type="submit" className={primaryBtn} disabled={busy === 'draft' || !draft.name.trim() || !draft.body.trim()}>
                                    {busy === 'draft' && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {draft.id ? 'Save' : 'Create'}
                                </button>
                            </div>
                        </form>
                    )}
                    {loading ? (
                        <div className="flex items-center justify-center h-24"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                    ) : skills.length === 0 ? (
                        <div className="px-4 py-8 text-center text-sm text-muted-foreground rounded-xl border border-dashed border-border">No skills yet. Create one, or search the catalog below and download the ones you need.</div>
                    ) : (
                        <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
                            {skills.map((s) => (
                                <div key={s.id} className="rounded-xl border border-border bg-card p-3 flex flex-col gap-2">
                                    <div className="flex items-start gap-2.5 min-w-0">
                                        <Sparkles className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                                        <div className="min-w-0 flex-1">
                                            <div className="text-sm font-medium text-foreground truncate">{s.name}</div>
                                            <div className="text-[11px] font-mono text-muted-foreground truncate" title={`${s.source}/${s.path}`}>{s.source}</div>
                                        </div>
                                        {s.source === 'custom' ? (
                                            <button className={iconBtn} disabled={busy === keyOf(s)} onClick={() => edit(s)} title="Edit" aria-label={`Edit ${s.name}`}>
                                                {busy === keyOf(s) ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Pencil className="w-3.5 h-3.5" />}
                                            </button>
                                        ) : (
                                        <button className={iconBtn} disabled={busy === keyOf(s)} onClick={() => install(s)} title="Download again to update" aria-label={`Update ${s.name}`}>
                                            <RotateCw className={busy === keyOf(s) ? 'w-3.5 h-3.5 animate-spin' : 'w-3.5 h-3.5'} />
                                        </button>
                                        )}
                                        <button className={iconBtn} disabled={busy === keyOf(s)} onClick={() => remove(s)} aria-label={`Delete ${s.name}`}>
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                    {s.description && <p className="text-xs text-muted-foreground line-clamp-3">{s.description}</p>}
                                    {s.extra_files.length > 0 && (
                                        <span className="flex items-center gap-1 text-[11px] text-warning mt-auto" title={s.extra_files.join('\n')}>
                                            <AlertTriangle className="w-3 h-3 shrink-0" /> {s.extra_files.length} other {s.extra_files.length === 1 ? 'file' : 'files'} not downloaded
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </section>
                <section className="space-y-3">
                    <h2 className="text-sm font-medium text-foreground">skills.sh catalog</h2>
                    <form onSubmit={search} className="flex gap-2 max-w-xl">
                        <input className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search skills.sh, e.g. react, testing, pdf" aria-label="Search skills" />
                        <button type="submit" className={primaryBtn} disabled={searching || q.trim().length < 2}>
                            {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />} Search
                        </button>
                        {hits && <button type="button" className={secondaryBtn} onClick={() => { setHits(null); setQ(''); }}><X className="w-3.5 h-3.5" /> Clear</button>}
                    </form>
                    {hits ? (
                        <HitList hits={hits} busy={busy} install={install} empty="No skills found." />
                    ) : (
                        <>
                            <div className="flex items-center gap-1" role="tablist">
                                {VIEWS.map((v) => (
                                    <button key={v.id} role="tab" aria-selected={view === v.id} disabled={boardLoading} onClick={() => setView(v.id)}
                                        className={cn('px-3 py-1 text-xs rounded-md', view === v.id ? 'bg-primary/20 text-primary' : 'text-muted-foreground hover:bg-muted')}>
                                        {v.label}
                                    </button>
                                ))}
                                {board && <span className="ml-auto text-[11px] text-muted-foreground">{board.skills.length} of {fmt.format(board.total)}</span>}
                            </div>
                            {board ? <HitList hits={board.skills} busy={busy} install={install} empty="No skills here." /> : boardLoading && (
                                <div className="flex items-center justify-center h-24"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                            )}
                            {board?.has_more && (
                                <button className={cn(secondaryBtn, 'mx-auto')} disabled={boardLoading} onClick={() => browse(view, board.page + 1)}>
                                    {boardLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Load more
                                </button>
                            )}
                        </>
                    )}
                </section>
            </div>
        </div>
    );
}
function HitList({ hits, busy, install, empty }: { hits: Hit[]; busy: string | null; install: (h: Hit) => void; empty: string }) {
    if (!hits.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
    return (
        <div className="rounded-xl border border-border divide-y divide-border">
            {hits.map((h, i) => (
                <div key={keyOf(h)} className="flex items-center gap-3 px-3 py-2">
                    <span className="w-8 text-right text-[11px] font-mono text-muted-foreground shrink-0">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                        <div className="text-sm text-foreground truncate">{h.name}</div>
                        <div className="text-[11px] font-mono text-muted-foreground truncate">{h.source} · {fmt.format(h.installs)} installs</div>
                    </div>
                    <a href={`https://skills.sh/${keyOf(h)}`} target="_blank" rel="noreferrer" className={iconBtn} aria-label={`Open ${h.name} on skills.sh`}>
                        <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    {h.installed_id ? (
                        <span className={secondaryBtn}><Check className="w-3.5 h-3.5 text-success" /> Downloaded</span>
                    ) : (
                        <button className={primaryBtn} disabled={busy === keyOf(h)} onClick={() => install(h)}>
                            {busy === keyOf(h) ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Download
                        </button>
                    )}
                </div>
            ))}
        </div>
    );
}
