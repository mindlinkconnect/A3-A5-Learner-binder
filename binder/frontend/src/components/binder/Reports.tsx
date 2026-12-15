// Quarter reports (docs/BINDER-PLAN.md W6; backend binder/reports.ts): a class's reports with their status (#47), the
// report built from the data, edited, finalized and shared (#14) with the family's plain-language guide (#116), and the
// showcase picks (#86). Reports open once a quarter is closed. Nothing is shared until finalized.
import { useEffect, useState } from 'react';
import { FileText, Loader2, Check, X, Lock, Share2, Printer, Star, Wand2 } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { BandPill, DIMENSIONS, Field, Select, cardCls, fmtDay, initials, type Option } from './shared';

const STATUS: Record<string, [string, string]> = {
    shared: ['Shared', 'bg-success/15 text-success'], final: ['Final', 'bg-primary/10 text-primary'], draft: ['Draft', 'bg-warning/15 text-warning'],
    blocked: ['Blocked', 'bg-destructive/10 text-destructive'], not_started: ['Not started', 'bg-muted text-muted-foreground'],
};
const Pill = ({ s }: { s: string }) => <span className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0', STATUS[s]?.[1])}>{STATUS[s]?.[0] ?? s}</span>;
const FILTERS: Option[] = [['all', 'All'], ['draft', 'Drafts'], ['final', 'Final'], ['shared', 'Shared']];

export function BinderReports() {
    const [tab, setTab] = useState(() => (typeof window === 'undefined' ? 'reports' : new URLSearchParams(window.location.search).get('tab') ?? 'reports'));
    const [classes, setClasses] = useState<Option[] | null>(null);
    const [cls, setCls] = useState('');
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`{ binderClasses }`).then((r) => { const o = r.binderClasses.filter((c: any) => c.is_active).map((c: any): Option => [c.id, c.name]); setClasses(o); if (o[0]) setCls(o[0][0]); }).catch((e) => setError(e.message)); }, []);
    const pick = (k: string) => { setTab(k); window.history.replaceState(null, '', `?tab=${k}`); };
    return (
        <div className="p-6 max-w-5xl space-y-4">
            <PageHeader icon={<FileText className="w-5 h-5 text-primary" />} title="Reports" subtitle="Quarter reports drafted from the data the Binder already holds, reviewed one by one, locked once finalized, then shared to the family app" />
            <div className="flex items-end justify-between gap-3 flex-wrap">
                <div role="tablist" className="flex gap-1 border-b border-border">{[['reports', 'Quarter reports'], ['showcase', 'Showcase picks']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => pick(k)} className={cn('px-3 py-2 text-sm -mb-px border-b-2', tab === k ? 'border-primary text-foreground font-medium' : 'border-transparent text-muted-foreground')}>{l}</button>)}</div>
                {classes && classes.length > 1 && <Field label="Class" className="w-60"><Select value={cls} onChange={setCls} options={classes} /></Field>}
            </div>
            <ErrorBanner message={error} />
            {classes?.length === 0 && <p className="text-sm text-muted-foreground">You don't teach a class yet.</p>}
            {cls && (tab === 'reports' ? <ClassReports classId={cls} /> : <Showcase classId={cls} />)}
        </div>
    );
}

function ClassReports({ classId }: { classId: string }) {
    const [term, setTerm] = useState<string | null>(null);
    const [d, setD] = useState<any>(null);
    const [filter, setFilter] = useState('all');
    const [open, setOpen] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($c:ID!,$t:ID){ binderReports(class_id:$c, term_id:$t) }`, { c: classId, t: term }).then((r) => { setD(r.binderReports); setError(null); }).catch((e) => { setD(null); setError(e.message); });
    useEffect(() => { setOpen(null); load(); }, [classId, term]);
    const draftAll = async () => { setBusy(true); try { await gql(`mutation($c:ID!,$t:ID){ draftBinderReports(class_id:$c, term_id:$t) }`, { c: classId, t: d.term.id }); await load(); } catch (e: any) { setError(e.message); } finally { setBusy(false); } };
    if (open) return <ReportEditor id={open} onBack={() => { setOpen(null); load(); }} />;
    if (!d) return error ? <p className="text-sm text-muted-foreground">{error}</p> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const toDraft = d.rows.filter((r: any) => r.status === 'not_started').length;
    const rows = d.rows.filter((r: any) => filter === 'all' || r.status === filter);
    return (
        <section aria-label="Quarter reports" className={cn(cardCls, 'p-4 space-y-3')}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-foreground">{d.class_name} · {d.term.label} reports <span className="text-muted-foreground font-normal">· {d.done} / {d.rows.length} done</span></h2>
                {d.terms.length > 1 && <Field label="Quarter" className="w-44"><Select value={d.term.id} onChange={setTerm} options={d.terms.map((t: any) => [t.id, t.label])} /></Field>}
            </div>
            <div role="tablist" aria-label="Filter" className="flex gap-1">{FILTERS.map(([k, l]) => <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={cn('px-2.5 py-1 rounded-full text-xs border', filter === k ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground')}>{l}</button>)}</div>
            <ErrorBanner message={error} />
            <ul className="divide-y divide-border">{rows.map((r: any) => (
                <li key={r.learner_id}>
                    <button disabled={!r.report_id} onClick={() => setOpen(r.report_id)} className="w-full text-left py-2 flex items-center gap-3 disabled:cursor-default hover:enabled:bg-muted/40 rounded">
                        <span className="w-8 h-8 rounded-full bg-muted grid place-items-center text-xs font-semibold text-foreground shrink-0">{initials(r.name)}</span>
                        <span className="flex-1"><span className="block text-sm text-foreground">{r.name}</span><span className="block text-xs text-muted-foreground">{r.blocked ?? (r.finalized_at ? `Finalized ${fmtDay(r.finalized_at)}` : r.status === 'draft' ? 'Draft from data' : r.status === 'not_started' ? 'Not started' : '')}</span></span>
                        <Pill s={r.status} />
                    </button>
                </li>
            ))}</ul>
            {toDraft > 0 && <button onClick={draftAll} disabled={busy} className={btnPrimary}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />} Draft the rest from data ({toDraft})</button>}
            <p className="text-xs text-muted-foreground">Each draft opens in the editor. Nothing is shared until finalized.</p>
        </section>
    );
}

/** #14: built from the data, edited, finalized (locked) and shared; with the family's guide (#116) to preview. */
function ReportEditor({ id, onBack }: { id: string; onBack: () => void }) {
    const [r, setR] = useState<any>(null);
    const [f, setF] = useState({ strengths: '', next_steps: '' });
    const [lang, setLang] = useState<'en' | 'fil'>('en');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    const take = (x: any) => { setR(x); setF({ strengths: x.strengths, next_steps: x.next_steps }); };
    useEffect(() => { gql(`query($id:ID!){ binderReport(id:$id) }`, { id }).then((x) => take(x.binderReport)).catch((e) => setError(e.message)); }, [id]);
    const act = async (q: string, key: string, vars: Record<string, unknown> = {}, ask?: string) => {
        if (ask && !confirm(ask)) return;
        setBusy(true); setError(null);
        try { take((await gql(q, { id, ...vars }))[key]); setSaved(key === 'saveBinderReport'); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    if (!r) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const b = r.built_from;
    const draft = r.status === 'draft';
    const changed = f.strengths !== r.strengths || f.next_steps !== r.next_steps;
    const ex = r.explain[lang];
    return (
        <section aria-label={`Report for ${r.learner_name}`} className={cn(cardCls, 'p-4 space-y-4')}>
            <button onClick={onBack} className="text-xs text-muted-foreground hover:text-foreground">← All reports</button>
            <div className="flex items-start justify-between gap-2 flex-wrap">
                <div><h2 className="text-base font-semibold text-foreground">{r.learner_name} · {r.term_label} · progress report</h2><p className="text-xs text-muted-foreground">{r.grade}</p></div>
                <Pill s={r.status} />
            </div>
            <div className="rounded-lg bg-muted/40 p-3 text-sm space-y-0.5">
                <p className="text-xs font-medium text-muted-foreground">Built from</p>
                <p className="text-foreground">✓ {b.observations} observations · ✓ {b.rubric_checks} rubric checks · ✓ {b.portfolio} portfolio pieces · ✓ A³ scores (rules v{b.rules_version ?? 0})</p>
                {b.showcase && <p className="text-foreground">⭐ Showcase: {b.showcase.title}{b.showcase.reflection && ` · "${b.showcase.reflection}"`}</p>}
                <p className="text-muted-foreground">✕ Wellbeing results left out (restricted)</p>
                {Object.keys(b.bands ?? {}).length > 0 && <p className="flex gap-2 flex-wrap pt-1">{DIMENSIONS.filter(([d]) => b.bands[d]).map(([d, l]) => <span key={d} className="text-xs text-muted-foreground">{l} <BandPill band={b.bands[d].band} /></span>)}</p>}
            </div>
            {draft ? <>
                <Field label="Strengths"><textarea value={f.strengths} onChange={(e) => { setF({ ...f, strengths: e.target.value }); setSaved(false); }} rows={4} className={inputCls} /></Field>
                <Field label="Next steps"><textarea value={f.next_steps} onChange={(e) => { setF({ ...f, next_steps: e.target.value }); setSaved(false); }} rows={3} className={inputCls} /></Field>
                <p className="text-xs text-muted-foreground">Write in the school's house style; every number comes from the data.</p>
            </> : <>
                <div><h3 className="text-xs font-medium text-muted-foreground">Strengths</h3><p className="text-sm text-foreground whitespace-pre-line">{r.strengths}</p></div>
                <div><h3 className="text-xs font-medium text-muted-foreground">Next steps</h3><p className="text-sm text-foreground whitespace-pre-line">{r.next_steps}</p></div>
                <p className="text-xs text-muted-foreground"><Lock className="inline w-3 h-3" /> Finalized {fmtDay(r.finalized_at)} by {r.finalized_by}{r.shared_at && ` · shared ${fmtDay(r.shared_at)} by ${r.shared_by}`} · <span className="font-mono">{String(r.fingerprint).slice(0, 12)}</span></p>
            </>}
            <ErrorBanner message={error} />
            <div className="flex gap-2 flex-wrap">
                {draft && <button onClick={() => act(`mutation($id:ID!,$i:JSON!){ saveBinderReport(id:$id, input:$i) }`, 'saveBinderReport', { i: f })} disabled={busy || !changed} className={btnGhost}>{saved ? <><Check className="w-3 h-3" /> Saved</> : 'Save'}</button>}
                {draft && <button onClick={() => act(`mutation($id:ID!){ finalizeBinderReport(id:$id) }`, 'finalizeBinderReport', {}, `Finalize ${r.learner_name}'s report? It is locked from then on.`)} disabled={busy || changed} title={changed ? 'Save your changes first' : undefined} className={btnPrimary}><Lock className="w-3 h-3" /> Finalize</button>}
                {r.status === 'final' && <button onClick={() => act(`mutation($id:ID!){ shareBinderReport(id:$id) }`, 'shareBinderReport', {}, `Share ${r.learner_name}'s report to the family app?`)} disabled={busy} className={btnPrimary}><Share2 className="w-3 h-3" /> Share with family</button>}
                <a href={`/binder/reports/print?id=${r.id}`} target="_blank" rel="noopener" className={btnGhost}><Printer className="w-3 h-3" /> Print / PDF</a>
            </div>
            <details className="rounded-lg border border-border p-3">
                <summary className="text-sm text-foreground cursor-pointer">For parents: "Explain this report"</summary>
                <div className="mt-2 space-y-2">
                    <div role="group" aria-label="Language" className="inline-flex rounded-lg border border-border overflow-hidden text-xs">{([['en', 'English'], ['fil', 'Filipino']] as const).map(([k, l]) => <button key={k} aria-pressed={lang === k} onClick={() => setLang(k)} className={cn('px-2.5 py-1', lang === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>{l}</button>)}</div>
                    <Explain ex={ex} lang={lang} />
                </div>
            </details>
        </section>
    );
}

/** The plain-language guide (#116), the same on the staff preview and in the family app. */
export function Explain({ ex, lang }: { ex: any; lang: 'en' | 'fil' }) {
    const L = lang === 'fil' ? { short: 'Sa madaling salita', strong: 'Saan siya magaling', grow: 'Saan siya lumalago', home: 'Paano makakatulong sa bahay', ask: 'Mga tanong para sa guro' } : { short: 'In short', strong: 'Where they shine', grow: 'Where they are growing', home: 'How to help at home', ask: 'Questions for the teacher' };
    return (
        <div className="space-y-2 text-sm text-foreground">
            <p><b>{L.short}:</b> {ex.in_short}</p>
            {ex.strong && <p>💪 <b>{L.strong}:</b> {ex.strong}</p>}
            {ex.growing && <p>🌱 <b>{L.grow}:</b> {ex.growing}</p>}
            <p>🏠 <b>{L.home}:</b> {ex.home}</p>
            <p><b>{L.ask}:</b> {ex.questions.join(' · ')}</p>
            <p className="text-xs text-muted-foreground">{ex.note}</p>
        </div>
    );
}

/** /binder/reports/print?id=: the report as a page to print or save as PDF, marked with who printed it and when. */
export function ReportPrint() {
    const id = typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('id') ?? '';
    const [r, setR] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`query($id:ID!){ binderReport(id:$id, print:true) }`, { id }).then((x) => setR(x.binderReport)).catch((e) => setError(e.message)); }, [id]);
    if (!r) return <div className="p-6">{error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />}</div>;
    const b = r.built_from;
    return (
        <article className="max-w-2xl mx-auto p-8 space-y-4 bg-white text-black print:p-0">
            <button onClick={() => window.print()} className={cn(btnPrimary, 'print:hidden')}><Printer className="w-3 h-3" /> Print or save as PDF</button>
            <header><h1 className="text-xl font-bold">{r.learner_name}</h1><p className="text-sm">{r.grade} · {r.term_label} · progress report{r.status === 'draft' && ' · DRAFT'}</p></header>
            <section><h2 className="font-semibold">A³</h2><p className="text-sm">{DIMENSIONS.filter(([d]) => b.bands?.[d]).map(([d, l]) => `${l}: ${b.bands[d].band}`).join(' · ') || 'No scores stored'}</p></section>
            <section><h2 className="font-semibold">Strengths</h2><p className="text-sm whitespace-pre-line">{r.strengths}</p></section>
            <section><h2 className="font-semibold">Next steps</h2><p className="text-sm whitespace-pre-line">{r.next_steps}</p></section>
            {b.showcase && <section><h2 className="font-semibold">Showcase</h2><p className="text-sm">{b.showcase.title}{b.showcase.reflection && ` · "${b.showcase.reflection}"`}</p></section>}
            <footer className="text-xs text-gray-500 border-t pt-2">{r.finalized_at ? `Finalized ${fmtDay(r.finalized_at)} by ${r.finalized_by} · ${r.fingerprint}` : 'Draft: not finalized'} · Printed by {r.printed_by} on {new Date().toISOString().slice(0, 10)}</footer>
        </article>
    );
}

// ================= showcase picks (#86) =================
function Showcase({ classId }: { classId: string }) {
    const [d, setD] = useState<any>(null);
    const [choosing, setChoosing] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($c:ID!){ binderShowcase(class_id:$c) }`, { c: classId }).then((r) => { setD(r.binderShowcase); setError(null); }).catch((e) => setError(e.message));
    useEffect(() => { setChoosing(null); load(); }, [classId]);
    if (!d) return error ? <p className="text-sm text-muted-foreground">{error}</p> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    return (
        <section aria-label="Showcase picks" className={cn(cardCls, 'p-4 space-y-3')}>
            <h2 className="text-sm font-semibold text-foreground">{d.term.label}{d.term.theme && ` · ${d.term.theme}`} showcase <span className="text-muted-foreground font-normal">· {d.picked} / {d.learners} chosen</span></h2>
            <p className="text-xs text-muted-foreground">The learner chooses their piece with you and adds a reflection: a picture or voice note in Grades 1–2, written in Grade 3.</p>
            <ul className="divide-y divide-border">{d.rows.map((r: any) => (
                <li key={r.learner_id} className="py-2 space-y-2">
                    <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-full bg-muted grid place-items-center text-xs font-semibold text-foreground shrink-0">{initials(r.name)}</span>
                        <span className="flex-1">
                            <span className="block text-sm text-foreground">{r.name}{r.pick && <> · <Star className="inline w-3.5 h-3.5 text-warning" /> {r.pick.title}</>}</span>
                            <span className="block text-xs text-muted-foreground">{r.pick ? (r.pick.reflection ? `"${r.pick.reflection}"` : 'Reflection recorded as a voice note or picture') : `Still choosing · ${r.pieces.length} piece${r.pieces.length === 1 ? '' : 's'} to choose from`}</span>
                        </span>
                        <button onClick={() => setChoosing(choosing === r.learner_id ? null : r.learner_id)} disabled={!r.pieces.length} className={btnGhost}>{r.pick ? 'Change' : 'Choose with learner'}</button>
                    </div>
                    {choosing === r.learner_id && <PickForm termId={d.term.id} row={r} onDone={() => { setChoosing(null); load(); }} onCancel={() => setChoosing(null)} />}
                </li>
            ))}</ul>
        </section>
    );
}
function PickForm({ termId, row, onDone, onCancel }: { termId: string; row: any; onDone: () => void; onCancel: () => void }) {
    const [f, setF] = useState({ evidence_id: row.pick?.evidence_id ?? row.pieces[0]?.id ?? '', reflection: row.pick?.reflection ?? '', reflection_evidence_id: row.pick?.reflection_evidence_id ?? '' });
    const [error, setError] = useState<string | null>(null);
    const save = async () => { try { await gql(`mutation($i:JSON!){ saveBinderShowcasePick(input:$i) }`, { i: { learner_id: row.learner_id, term_id: termId, ...f, reflection_evidence_id: f.reflection_evidence_id || null } }); onDone(); } catch (e: any) { setError(e.message); } };
    const pieces: Option[] = row.pieces.map((p: any) => [p.id, `${p.title} · ${fmtDay(p.created_at)}`]);
    return (
        <div className="rounded-lg border border-primary/40 p-3 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Their pick"><Select value={f.evidence_id} onChange={(v) => setF({ ...f, evidence_id: v })} options={pieces} /></Field>
                <Field label="Reflection as a voice note or picture (optional)"><Select value={f.reflection_evidence_id} onChange={(v) => setF({ ...f, reflection_evidence_id: v })} options={row.pieces.filter((p: any) => /^(audio|image)\//.test(p.mime_type)).map((p: any) => [p.id, p.title])} empty="—" /></Field>
            </div>
            <Field label="Their reflection, in their words"><input value={f.reflection} onChange={(e) => setF({ ...f, reflection: e.target.value })} maxLength={500} placeholder={`"I'm proud because…"`} className={inputCls} /></Field>
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={save} disabled={!f.evidence_id} className={btnPrimary}><Check className="w-3 h-3" /> Save pick</button><button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button></div>
        </div>
    );
}
