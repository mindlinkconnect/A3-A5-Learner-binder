// /binder/quarters (backend binder/progress.ts): the school's quarters, closing one (which stores every learner's
// scores), the counts an administrator may see (per level and band, never a learner's own scores), and the scoring
// rules (mockup #21, #103-106). The server checks rank: quarters and rules need an administrator, closing and counts a manager.
import { useEffect, useState } from 'react';
import { CalendarRange, Loader2, Plus, Pencil, Lock, LockOpen, Check, X, Bell, Download, Users } from 'lucide-react';
import { api } from '@tracker/ui/lib/api.ts';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, fmtDateTime, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { BANDS, DIMENSIONS, LEVELS, Field, Select, cardCls, dayInput, fmtDay, keyLabel, optionLabel, type BinderRules, type Option } from './shared';

type Term = { id: string; school_year: string; quarter: number; theme: string | null; starts_on: string; ends_on: string; locked_at: string | null };
type Summary = {
    id: string; label: string; locked: boolean; rule_set_version: number;
    levels: { level: string | null; learners: number; with_scores: number; bands: Record<string, Record<string, number>> }[];
    classes_missing: { class_id: string; name: string; missing: number }[];
    casa: { learners: number; work_cycles: number };
    ready: number; total: number; ready_pct: number; big_drops: number; compared_with: string | null;
    lock_requested: { by: string; at: string; mine: boolean } | null;
};
const EXPORTS: Option[] = [['bands', 'A³ bands by grade'], ['coverage', 'Observation coverage by class'], ['consent', 'Consent completion'], ['ce', 'CE module completion']];
/** Downloads a counts file (#108): the server watermarks it, hides small groups and logs the export. */
async function download(termId: string, report: string, format: string) {
    try {
        const res = await api.get('/binder-exports/counts', { params: { term_id: termId, report, format }, responseType: 'blob' });
        const url = URL.createObjectURL(res.data);
        const a = document.createElement('a');
        a.href = url; a.download = `binder-${report}.${format}`; document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
    } catch (e: any) {
        const text = e?.response?.data instanceof Blob ? await e.response.data.text() : '';
        alert((() => { try { return JSON.parse(text).error; } catch { return e.message; } })());
    }
}
const QUARTERS: Option[] = [['1', 'Q1'], ['2', 'Q2'], ['3', 'Q3'], ['4', 'Q4']];
const THEMES = ['Belonging', 'Community', 'Inquiry', 'Showcase'];
const BLANK = { school_year: '', quarter: '1', theme: '', starts_on: '', ends_on: '' };

export function BinderQuarters() {
    const [terms, setTerms] = useState<Term[] | null>(null);
    const [form, setForm] = useState<(typeof BLANK & { id?: string }) | null>(null);
    const [open, setOpen] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`{ binderTerms }`).then((d) => setTerms(d.binderTerms)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const save = async () => {
        const { id, ...input } = form!;
        try {
            await gql(`mutation($id:ID,$i:JSON!){ saveBinderTerm(id:$id, input:$i) }`, { id: id ?? null, i: { ...input, quarter: Number(input.quarter) } });
            setForm(null); setError(null); load();
        } catch (e: any) { setError(e.message); }
    };
    const set = (k: keyof typeof BLANK, v: string) => setForm((f) => ({ ...f!, [k]: v }));
    return (
        <div className="p-6 max-w-5xl space-y-4">
            <PageHeader icon={<CalendarRange className="w-5 h-5 text-primary" />} title="Quarters" subtitle="Set up the school year, close a quarter to store its scores, and see the counts per level" />
            <ErrorBanner message={error} />
            {!form && <button onClick={() => setForm(BLANK)} className={btnPrimary}><Plus className="w-3 h-3" /> New quarter</button>}
            {form && (
                <section aria-label={form.id ? 'Edit quarter' : 'New quarter'} className={cn(cardCls, 'p-4 space-y-3')}>
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                        <Field label="School year *"><input value={form.school_year} onChange={(e) => set('school_year', e.target.value)} placeholder="2026-2027" className={inputCls} /></Field>
                        <Field label="Quarter *"><Select value={form.quarter} onChange={(v) => set('quarter', v)} options={QUARTERS} /></Field>
                        <Field label="Theme"><input value={form.theme} onChange={(e) => set('theme', e.target.value)} list="quarter-themes" className={inputCls} /></Field>
                        <Field label="Starts *"><input type="date" value={form.starts_on} onChange={(e) => set('starts_on', e.target.value)} className={inputCls} /></Field>
                        <Field label="Ends *"><input type="date" value={form.ends_on} onChange={(e) => set('ends_on', e.target.value)} className={inputCls} /></Field>
                    </div>
                    <datalist id="quarter-themes">{THEMES.map((t) => <option key={t} value={t} />)}</datalist>
                    <div className="flex gap-2">
                        <button onClick={save} className={btnPrimary}><Check className="w-3 h-3" /> Save</button>
                        <button onClick={() => setForm(null)} className={btnGhost}><X className="w-3 h-3" /> Cancel</button>
                    </div>
                </section>
            )}
            {!terms ? (!error && <Loader2 className="w-5 h-5 animate-spin text-primary" />) : terms.length === 0 ? <p className="text-sm text-muted-foreground">No quarters yet. Add the first one so observations have a quarter to count toward.</p> : (
                <ul className="space-y-2">
                    {terms.map((t) => (
                        <li key={t.id} className={cn(cardCls, 'px-4 py-3 flex items-center justify-between gap-3 flex-wrap')}>
                            <span>
                                <span className="block text-sm font-medium text-foreground">{t.school_year} Q{t.quarter}{t.theme && <span className="text-muted-foreground font-normal"> · {t.theme}</span>}</span>
                                <span className="block text-xs text-muted-foreground">{fmtDay(t.starts_on)} to {fmtDay(t.ends_on)} · {t.locked_at ? `Closed ${fmtDateTime(t.locked_at)}` : 'Open'}</span>
                            </span>
                            <span className="flex gap-2">
                                {!t.locked_at && <button onClick={() => setForm({ id: t.id, school_year: t.school_year, quarter: String(t.quarter), theme: t.theme ?? '', starts_on: dayInput(t.starts_on), ends_on: dayInput(t.ends_on) })} className={btnGhost}><Pencil className="w-3 h-3" /> Edit</button>}
                                <button onClick={() => setOpen(open === t.id ? null : t.id)} aria-expanded={open === t.id} className={btnGhost}>{open === t.id ? 'Hide counts' : 'Counts'}</button>
                            </span>
                            {open === t.id && <div className="w-full"><Counts termId={t.id} onChanged={load} /></div>}
                        </li>
                    ))}
                </ul>
            )}
            <Rules />
            <AiSwitch />
        </div>
    );
}

function Counts({ termId, onChanged }: { termId: string; onChanged: () => void }) {
    const [s, setS] = useState<Summary | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($id:ID!){ binderTermSummary(id:$id) }`, { id: termId }).then((d) => setS(d.binderTermSummary)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [termId]);
    const [note, setNote] = useState<string | null>(null);
    const [report, setReport] = useState('bands');
    const run = async (q: string, ask: string | null, vars: Record<string, unknown> = {}) => {
        if (ask && !confirm(ask)) return;
        setBusy(true); setError(null); setNote(null);
        try { const r = await gql(q, { id: termId, ...vars }); await load(); onChanged(); return r; } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    const reopen = () => { const reason = prompt(`Why reopen ${s!.label}? Its stored scores are dropped and worked out again when it is next closed. This is logged.`); if (reason?.trim()) run(`mutation($id:ID!,$r:String){ reopenBinderTerm(id:$id, reason:$r) }`, null, { r: reason.trim() }); };
    const remind = async () => { const r = await run(`mutation($id:ID!){ remindBinderTermTeachers(id:$id) }`, null); if (r) setNote(`Reminded ${r.remindBinderTermTeachers} teacher${r.remindBinderTermTeachers === 1 ? '' : 's'}`); };
    if (!s) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-4 h-4 animate-spin text-primary" />;
    return (
        <div className="space-y-3 border-t border-border pt-3">
            <ErrorBanner message={error} />
            {s.levels.length === 0 ? <p className="text-sm text-muted-foreground">No active learners.</p> : (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <caption className="text-left text-xs text-muted-foreground pb-2">Learners in each band, per level. Levels aren't added together. Scoring rules v{s.rule_set_version}.</caption>
                        <thead>
                            <tr className="text-left text-xs text-muted-foreground"><th className="font-normal" rowSpan={2}>Level</th><th className="font-normal" rowSpan={2}>Learners</th><th className="font-normal" rowSpan={2}>With scores</th>
                                {DIMENSIONS.map(([d, l]) => <th key={d} className="font-normal text-center" colSpan={3}>{l}</th>)}</tr>
                            <tr className="text-xs text-muted-foreground">{DIMENSIONS.flatMap(([d]) => BANDS.map(([b, l]) => <th key={d + b} className="font-normal px-1" title={l}>{l.slice(0, 4)}.</th>))}</tr>
                        </thead>
                        <tbody>{s.levels.map((l) => (
                            <tr key={l.level ?? 'none'} className="border-t border-border text-foreground">
                                <td className="py-1.5">{l.level ? optionLabel(LEVELS, l.level) : 'No level set'}</td><td>{l.learners}</td><td>{l.with_scores}</td>
                                {DIMENSIONS.flatMap(([d]) => BANDS.map(([b]) => <td key={d + b} className="text-center">{l.bands[d][b]}</td>))}
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            )}
            {s.casa.learners > 0 && <p className="text-xs text-muted-foreground">Casa: {s.casa.learners} learner{s.casa.learners === 1 ? '' : 's'}, {s.casa.work_cycles} work cycle{s.casa.work_cycles === 1 ? '' : 's'} this quarter. Casa keeps its own record and isn't scored in bands.</p>}
            {s.classes_missing.length > 0 && (
                <p className="text-xs text-warning">Nothing logged yet for some learners: {s.classes_missing.map((c) => `${c.name} (${c.missing})`).join(', ')}. Closing now leaves them without a score for this quarter.</p>
            )}
            {!s.locked && (
                <div className="grid sm:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-border p-3"><b className="block text-2xl font-bold text-foreground">{s.ready_pct}%</b><span className="text-xs text-muted-foreground">{s.ready} of {s.total} learners have enough to score</span></div>
                    <div className="rounded-lg border border-border p-3"><b className="block text-2xl font-bold text-foreground">{s.big_drops}</b><span className="text-xs text-muted-foreground">{s.compared_with ? `Big drops (20+ points) since ${s.compared_with}: worth a look, and a prompt for counselors` : 'No closed quarter to compare with yet'}</span></div>
                </div>
            )}
            {note && <p role="status" className="text-sm text-success"><Check className="inline w-4 h-4" /> {note}</p>}
            <div className="flex flex-wrap gap-2 items-center">
                {s.locked
                    ? <button disabled={busy} onClick={reopen} className={btnGhost}><LockOpen className="w-3 h-3" /> Reopen quarter</button>
                    : <>
                        {s.classes_missing.length > 0 && <button disabled={busy} onClick={remind} className={btnGhost}><Bell className="w-3 h-3" /> Remind the teachers</button>}
                        {!s.lock_requested && <button disabled={busy} onClick={() => run(`mutation($id:ID!){ requestBinderTermLock(id:$id) }`, `Ask to close ${s.label}? A second person then reviews this preview and locks it.`)} className={btnPrimary}><Users className="w-3 h-3" /> Ask a second person to lock</button>}
                        {s.lock_requested && !s.lock_requested.mine && <button disabled={busy} onClick={() => run(`mutation($id:ID!){ lockBinderTerm(id:$id) }`, `Lock ${s.label}? Every score is saved with rules v${s.rule_set_version}, reports open, and no more observations can be added to it.`)} className={btnPrimary}><Lock className="w-3 h-3" /> Approve and lock</button>}
                        {s.lock_requested && <span className="text-xs text-muted-foreground">{s.lock_requested.mine ? 'You asked to close this quarter; a second person locks it.' : `${s.lock_requested.by} asked to close this quarter on ${fmtDateTime(s.lock_requested.at)}.`}</span>}
                        {s.lock_requested?.mine && <button disabled={busy} onClick={() => run(`mutation($id:ID!){ requestBinderTermLock(id:$id, cancel:true) }`, null)} className={btnGhost}><X className="w-3 h-3" /> Withdraw</button>}
                    </>}
            </div>
            <div className="flex flex-wrap gap-2 items-end border-t border-border pt-3">
                <Field label="Export counts" className="w-64"><Select value={report} onChange={setReport} options={EXPORTS} /></Field>
                <button onClick={() => download(termId, report, 'xlsx')} className={btnGhost}><Download className="w-3 h-3" /> Spreadsheet</button>
                <button onClick={() => download(termId, report, 'pdf')} className={btnGhost}><Download className="w-3 h-3" /> PDF</button>
                <p className="text-xs text-muted-foreground w-full">Watermarked with your name and the date. Counts only; groups under 5 learners are hidden. Every export is logged.</p>
            </div>
        </div>
    );
}

type RulesData = { version: number; rules: BinderRules & { observation_options_fil?: Record<string, string[]>; level_hints?: Record<string, string[][]> }; note: string | null; history: { version: number; note: string | null; by: string; created_at: string; quarters: string[] }[] };
const lines = (xs: string[]) => xs.join(', ');
const unlines = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

/** The scoring rules. Publishing adds a version; closed quarters keep the version they closed with. */
function Rules() {
    const [data, setData] = useState<RulesData | null>(null);
    const [draft, setDraft] = useState<{ proficient: string; approaching: string; formative: string; scale: string; criteria: Record<string, string>; options: Record<string, string>; fil: Record<string, string>; hints: Record<string, string[]>; note: string } | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`{ binderRules }`).then((d) => setData(d.binderRules)).catch((e) => setError(e.message)); }, []);
    if (!data) return error ? <ErrorBanner message={error} /> : null;
    const r = data.rules;
    const edit = () => setDraft({
        proficient: String(r.bands.proficient_min_pct), approaching: String(r.bands.approaching_min_pct), formative: String(Math.round(r.academic_weights.formative * 100)), scale: String(r.scale_max), note: '',
        criteria: Object.fromEntries(Object.entries(r.criteria).map(([k, v]) => [k, lines(v)])), options: Object.fromEntries(Object.entries(r.observation_options).map(([k, v]) => [k, lines(v)])),
        fil: Object.fromEntries(Object.keys(r.observation_options).map((k) => [k, lines(r.observation_options_fil?.[k] ?? [])])),
        hints: Object.fromEntries(Object.entries(r.criteria).map(([d, cs]) => [d, cs.map((_, i) => (r.level_hints?.[d]?.[i] ?? []).join(' | '))])),
    });
    const publish = async () => {
        const d = draft!;
        if (!confirm(`Publish scoring rules v${data.version + 1}? Open quarters are scored with them from now on.`)) return;
        try {
            const res = await gql(`mutation($r:JSON!,$n:String){ publishBinderRules(rules:$r, note:$n) }`, { n: d.note.trim() || null, r: {
                scale_max: Number(d.scale), bands: { proficient_min_pct: Number(d.proficient), approaching_min_pct: Number(d.approaching) }, academic_weights: { formative: Number(d.formative) / 100 },
                criteria: Object.fromEntries(Object.entries(d.criteria).map(([k, v]) => [k, unlines(v)])), observation_options: Object.fromEntries(Object.entries(d.options).map(([k, v]) => [k, unlines(v)])),
                observation_options_fil: Object.fromEntries(Object.entries(d.fil).map(([k, v]) => [k, unlines(v)])),
                level_hints: Object.fromEntries(Object.entries(d.hints).map(([k, hs]) => [k, hs.map((h) => h.split('|').map((x) => x.trim()))])),
            } });
            setData(res.publishBinderRules); setDraft(null); setError(null);
        } catch (e: any) { setError(e.message); }
    };
    const num = (k: 'proficient' | 'approaching' | 'formative' | 'scale', label: string) => <Field label={label}><input type="number" value={draft![k]} onChange={(e) => setDraft({ ...draft!, [k]: e.target.value })} className={inputCls} /></Field>;
    return (
        <section aria-label="Scoring rules" className={cn(cardCls, 'p-4 space-y-3')}>
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-foreground">Scoring rules <span className="text-muted-foreground font-normal">· {data.version ? `v${data.version}` : 'starting values'}</span></h2>
                {!draft && <button onClick={edit} className={btnGhost}><Pencil className="w-3 h-3" /> Change</button>}
            </div>
            <ErrorBanner message={error} />
            {!draft ? (
                <dl className="grid md:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                    <div className="flex justify-between"><dt className="text-muted-foreground">Proficient from</dt><dd className="text-foreground">{r.bands.proficient_min_pct}%</dd></div>
                    <div className="flex justify-between"><dt className="text-muted-foreground">Approaching from</dt><dd className="text-foreground">{r.bands.approaching_min_pct}%</dd></div>
                    <div className="flex justify-between"><dt className="text-muted-foreground">Academic weighting</dt><dd className="text-foreground">{Math.round(r.academic_weights.formative * 100)}% formative, {Math.round(r.academic_weights.summative * 100)}% summative</dd></div>
                    <div className="flex justify-between"><dt className="text-muted-foreground">Ratings</dt><dd className="text-foreground">1 to {r.scale_max}</dd></div>
                    {DIMENSIONS.map(([d, l]) => <div key={d} className="md:col-span-2"><dt className="text-muted-foreground">{l} criteria</dt><dd className="text-foreground">{lines(r.criteria[d])}</dd></div>)}
                </dl>
            ) : (
                <div className="space-y-3">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{num('proficient', 'Proficient from (%)')}{num('approaching', 'Approaching from (%)')}{num('formative', 'Formative weight (%)')}{num('scale', 'Top rating')}</div>
                    <p className="text-xs text-muted-foreground">Lists below: separate entries with commas.</p>
                    {DIMENSIONS.map(([d, l]) => <Field key={d} label={`${l} criteria`}><input value={draft.criteria[d]} onChange={(e) => setDraft({ ...draft, criteria: { ...draft.criteria, [d]: e.target.value } })} className={inputCls} /></Field>)}
                    <details className="rounded-lg border border-border p-3">
                        <summary className="text-sm text-foreground cursor-pointer">Level hints teachers see while rating (optional)</summary>
                        <p className="text-xs text-muted-foreground my-2">One line per level from 1 to {draft.scale}, separated by "|". Describe the work, never the child.</p>
                        {DIMENSIONS.map(([d, l]) => unlines(draft.criteria[d] ?? '').map((c, i) => <Field key={d + i} label={`${l} · ${c}`}><input value={draft.hints[d]?.[i] ?? ''} onChange={(e) => { const hs = [...(draft.hints[d] ?? [])]; hs[i] = e.target.value; setDraft({ ...draft, hints: { ...draft.hints, [d]: hs } }); }} placeholder="Not yet | With help | Explains how they got the answer | Explains and gives an example" className={inputCls} /></Field>))}
                    </details>
                    <p className="text-xs text-muted-foreground">Observation dropdowns describe what was seen, never the child ("hard to focus today", not "lazy"). English and Filipino are both required, option for option.</p>
                    {Object.keys(draft.options).map((k) => <div key={k} className="grid md:grid-cols-2 gap-3">
                        <Field label={`${keyLabel(k)} options`}><input value={draft.options[k]} onChange={(e) => setDraft({ ...draft, options: { ...draft.options, [k]: e.target.value } })} className={inputCls} /></Field>
                        <Field label={`${keyLabel(k)} · Filipino`}><input value={draft.fil[k] ?? ''} onChange={(e) => setDraft({ ...draft, fil: { ...draft.fil, [k]: e.target.value } })} className={inputCls} /></Field>
                    </div>)}
                    <Field label="What changed (optional)"><input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} maxLength={500} className={inputCls} /></Field>
                    <div className="flex gap-2">
                        <button onClick={publish} className={btnPrimary}><Check className="w-3 h-3" /> Publish v{data.version + 1}</button>
                        <button onClick={() => setDraft(null)} className={btnGhost}><X className="w-3 h-3" /> Cancel</button>
                    </div>
                </div>
            )}
            {data.history.length > 0 && <ul className="text-xs text-muted-foreground space-y-0.5" aria-label="Versions">{data.history.map((h) => <li key={h.version}>v{h.version} · {fmtDateTime(h.created_at)} by {h.by}{h.note && `: ${h.note}`}{h.quarters.length > 0 ? ` · scored ${h.quarters.join(', ')}` : h.version === data.version ? ' · in use' : ''}</li>)}</ul>}
            <p className="text-xs text-muted-foreground">Changing the rules makes a new version; closed quarters keep the version they were scored with.</p>
        </section>
    );
}

/** Rank 90: whether teachers may ask AI to sort a class note into learners (mockup #11). Off until turned on. */
function AiSwitch() {
    const [s, setS] = useState<{ enabled: boolean; combo: boolean } | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`{ binderAiSetting }`).then((d) => setS(d.binderAiSetting)).catch((e) => setError(e.message)); }, []);
    if (!s) return error ? <ErrorBanner message={error} /> : null;
    const flip = async () => {
        if (!s.enabled && !confirm("Turn on AI for class notes? Teachers' notes and learners' first names and last initials will be sent to the company's AI to suggest entries. Teachers confirm every entry.")) return;
        try { setS((await gql(`mutation($on:Boolean!){ setBinderAi(on:$on) }`, { on: !s.enabled })).setBinderAi); setError(null); } catch (e: any) { setError(e.message); }
    };
    return (
        <section aria-label="AI for class notes" className={cn(cardCls, 'p-4 space-y-2')}>
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-foreground">AI for class notes <span className="text-muted-foreground font-normal">· {s.enabled ? 'on' : 'off'}</span></h2>
                <button onClick={flip} className={btnGhost}>{s.enabled ? 'Turn off' : 'Turn on'}</button>
            </div>
            <p className="text-xs text-muted-foreground">When on, a teacher can ask AI which learners and criteria a class note is about. It gets first names and last initials only, drafts words only, never scores or labels a child, and every entry is confirmed by the teacher.{!s.combo && ' No AI is set up for this company yet, so teachers will add entries by hand.'}</p>
            <ErrorBanner message={error} />
        </section>
    );
}
