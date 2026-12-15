// Curriculum (docs/BINDER-PLAN.md W6; backend binder/curriculum.ts): standards & the DepEd crosswalk (#46) on
// /binder/curriculum, and a class's pacing plan (#16) with each lesson (#87) on /binder/pacing. The curriculum lead
// edits standards and teachers plan their own classes; the server decides who may.
import { useEffect, useState } from 'react';
import { BookOpen, CalendarDays, Loader2, Plus, Pencil, Trash2, Check, X, ClipboardCheck } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, Select, cardCls, fmtDay, type Option } from './shared';

const STAGES: Option[] = [['CASA', 'Casa 4–5'], ['G1', 'Grade 1'], ['G2', 'Grade 2'], ['G3', 'Grade 3']];
const APPROACHES: Option[] = [['waldorf', 'Waldorf'], ['montessori', 'Montessori'], ['reggio', 'Reggio'], ['direct', 'Direct']];
const APPROACH_TONE: Record<string, string> = { waldorf: 'bg-warning/15 text-warning', montessori: 'bg-success/15 text-success', reggio: 'bg-primary/10 text-primary', direct: 'bg-muted text-muted-foreground' };
const label = (opts: Option[], k: string) => opts.find(([v]) => v === k)?.[1] ?? k;
const Approach = ({ a }: { a: string }) => <span className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-full', APPROACH_TONE[a])}>{label(APPROACHES, a)}</span>;

// ================= standards & crosswalk (#46) =================
const BLANK_STD = { subject: '', strand: '', stage: 'G2', code: '', statement: '', outcome: '', deped_code: '', method: '', evidence: '', status: 'draft' };

export function BinderCurriculum() {
    const [d, setD] = useState<any>(null);
    const [subject, setSubject] = useState<string | null>(null);
    const [form, setForm] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`{ binderStandards }`).then((r) => setD(r.binderStandards)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const remove = async (s: any) => { if (!confirm(`Remove ${s.code}?`)) return; try { await gql(`mutation($id:ID!){ deleteBinderStandard(id:$id) }`, { id: s.id }); load(); } catch (e: any) { setError(e.message); } };
    if (!d) return <div className="p-6">{error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />}</div>;
    const current = subject ?? d.subjects[0] ?? null;
    const rows = d.standards.filter((s: any) => s.subject === current);
    const strands = [...new Set(rows.map((s: any) => s.strand))] as string[];
    return (
        <div className="p-6 max-w-6xl space-y-4">
            <PageHeader icon={<BookOpen className="w-5 h-5 text-primary" />} title="Curriculum & standards" subtitle={d.can_edit ? 'Domains, strands and the Casa → Grade 3 scaffold, with the crosswalk to DepEd codes' : 'Read-only for teachers. The curriculum lead keeps this list'} />
            <ErrorBanner message={error} />
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <div role="tablist" aria-label="Subject" className="flex gap-1 border-b border-border">{d.subjects.map((s: string) => <button key={s} role="tab" aria-selected={s === current} onClick={() => setSubject(s)} className={cn('px-3 py-2 text-sm -mb-px border-b-2', s === current ? 'border-primary text-foreground font-medium' : 'border-transparent text-muted-foreground')}>{s}</button>)}</div>
                {d.can_edit && !form && <button onClick={() => setForm({ ...BLANK_STD, subject: current ?? '' })} className={btnPrimary}><Plus className="w-3 h-3" /> Add statement</button>}
            </div>
            {form && <StandardForm s={form} onDone={() => { setForm(null); load(); }} onCancel={() => setForm(null)} />}
            {!current ? <p className="text-sm text-muted-foreground">No standards yet.</p> : strands.map((strand) => (
                <section key={strand} aria-label={strand} className={cn(cardCls, 'p-4 space-y-2')}>
                    <h2 className="text-sm font-semibold text-foreground">Strand · {strand}</h2>
                    {STAGES.map(([stage, stageLabel]) => rows.filter((s: any) => s.strand === strand && s.stage === stage).map((s: any) => (
                        <div key={s.id} className="border-t border-border first:border-t-0 pt-2 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                                <span className="text-sm text-foreground"><span className="text-xs text-muted-foreground w-20 inline-block">{stageLabel}</span> {s.statement} <span className="text-xs font-mono text-muted-foreground">· {s.code}</span> {s.status === 'draft' && <span className="text-[11px] px-2 py-0.5 rounded-full bg-warning/15 text-warning">Draft</span>}</span>
                                {d.can_edit && <span className="flex gap-1 shrink-0"><button onClick={() => setForm(s)} aria-label={`Edit ${s.code}`} className={btnGhost}><Pencil className="w-3 h-3" /></button>{s.status === 'draft' && <button onClick={() => remove(s)} aria-label={`Remove ${s.code}`} className={btnGhost}><Trash2 className="w-3 h-3" /></button>}</span>}
                            </div>
                            {(s.outcome || s.method || s.evidence) && (
                                <dl className="grid sm:grid-cols-4 gap-2 text-xs ml-20">
                                    <div><dt className="text-muted-foreground">Outcome</dt><dd className="text-foreground">{s.outcome ?? '—'}</dd></div>
                                    <div><dt className="text-muted-foreground">DepEd code</dt><dd className="text-foreground">{s.deped_code ?? <i className="text-muted-foreground">Pending list</i>}</dd></div>
                                    <div><dt className="text-muted-foreground">Method</dt><dd className="text-foreground">{s.method ?? '—'}</dd></div>
                                    <div><dt className="text-muted-foreground">Evidence</dt><dd className="text-foreground">{s.evidence ?? '—'}</dd></div>
                                </dl>
                            )}
                        </div>
                    )))}
                </section>
            ))}
            <p className="text-xs text-muted-foreground">Proposed statements are drafts until the curriculum lead approves them. The DepEd column stays empty until the school supplies the list.</p>
        </div>
    );
}
function StandardForm({ s, onDone, onCancel }: { s: any; onDone: () => void; onCancel: () => void }) {
    const [f, setF] = useState<any>(Object.fromEntries(Object.keys(BLANK_STD).map((k) => [k, s[k] ?? (BLANK_STD as any)[k]])));
    const [error, setError] = useState<string | null>(null);
    const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
    const save = async () => { try { await gql(`mutation($id:ID,$i:JSON!){ saveBinderStandard(id:$id, input:$i) }`, { id: s.id ?? null, i: f }); onDone(); } catch (e: any) { setError(e.message); } };
    return (
        <section aria-label={s.id ? 'Edit statement' : 'New statement'} className={cn(cardCls, 'p-4 space-y-3 border-primary/40')}>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Field label="Subject"><input value={f.subject} onChange={set('subject')} className={inputCls} /></Field>
                <Field label="Strand"><input value={f.strand} onChange={set('strand')} className={inputCls} /></Field>
                <Field label="Stage"><Select value={f.stage} onChange={(v) => setF({ ...f, stage: v })} options={STAGES} /></Field>
                <Field label="Code"><input value={f.code} onChange={set('code')} placeholder="SCI-2.LT.1" className={inputCls} /></Field>
            </div>
            <Field label="Statement"><input value={f.statement} onChange={set('statement')} className={inputCls} /></Field>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Field label="Outcome"><input value={f.outcome ?? ''} onChange={set('outcome')} className={inputCls} /></Field>
                <Field label="DepEd code"><input value={f.deped_code ?? ''} onChange={set('deped_code')} placeholder="When supplied" className={inputCls} /></Field>
                <Field label="Method"><input value={f.method ?? ''} onChange={set('method')} className={inputCls} /></Field>
                <Field label="Evidence"><input value={f.evidence ?? ''} onChange={set('evidence')} className={inputCls} /></Field>
            </div>
            <Field label="Status" className="w-40"><Select value={f.status} onChange={(v) => setF({ ...f, status: v })} options={[['draft', 'Draft'], ['approved', 'Approved']]} /></Field>
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={save} className={btnPrimary}><Check className="w-3 h-3" /> Save</button><button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button></div>
        </section>
    );
}

// ================= pacing (#16) and lessons (#87) =================
export function BinderPacing() {
    const [classes, setClasses] = useState<Option[] | null>(null);
    const [cls, setCls] = useState('');
    const [term, setTerm] = useState<string | null>(null);
    const [week, setWeek] = useState<number | null>(null);
    const [p, setP] = useState<any>(null);
    const [lesson, setLesson] = useState<string | null>(() => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('lesson')));
    const [editing, setEditing] = useState<any>(null);
    const [unitForm, setUnitForm] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`{ binderClasses }`).then((r) => { const o = r.binderClasses.filter((c: any) => c.is_active).map((c: any): Option => [c.id, c.name]); setClasses(o); if (o[0]) setCls(o[0][0]); }).catch((e) => setError(e.message)); }, []);
    const load = () => cls && gql(`query($c:ID!,$t:ID,$w:Int){ binderPacing(class_id:$c, term_id:$t, week:$w) }`, { c: cls, t: term, w: week }).then((r) => { setP(r.binderPacing); setError(null); }).catch((e) => { setP(null); setError(e.message); });
    useEffect(() => { load(); }, [cls, term, week]);
    const pickTerm = (id: string) => { setTerm(id); setWeek(null); };
    return (
        <div className="p-6 max-w-6xl space-y-4">
            <PageHeader icon={<CalendarDays className="w-5 h-5 text-primary" />} title="Pacing" subtitle="The quarter's theme, units by week and the approach that leads each day, with the model-group-alone scaffold" />
            {classes && classes.length > 1 && <Field label="Class" className="w-64"><Select value={cls} onChange={(v) => { setCls(v); setTerm(null); setWeek(null); }} options={classes} /></Field>}
            {classes?.length === 0 && <p className="text-sm text-muted-foreground">No classes yet.</p>}
            <ErrorBanner message={error} />
            {lesson && <LessonDetail id={lesson} onClose={() => { setLesson(null); window.history.replaceState(null, '', window.location.pathname); }} onEdit={(l) => { setLesson(null); setEditing(l); }} onDeleted={() => { setLesson(null); load(); }} />}
            {p && !p.term && <p className="text-sm text-muted-foreground">Add the school's quarters first (Quarters page).</p>}
            {p?.term && !lesson && <>
                <div role="tablist" aria-label="Quarter" className="flex gap-1 flex-wrap">{p.terms.map((t: any) => <button key={t.id} role="tab" aria-selected={t.id === p.term.id} onClick={() => pickTerm(t.id)} className={cn('px-3 py-1.5 rounded-lg text-sm border', t.id === p.term.id ? 'border-primary bg-primary/10 text-foreground font-medium' : 'border-border text-muted-foreground')}>Q{t.quarter}{t.theme && ` ${t.theme}`}</button>)}</div>
                <section aria-label="Weeks" className={cn(cardCls, 'p-4 space-y-3')}>
                    <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-foreground">{p.class_name} · {p.term.label}{p.term.theme && ` · ${p.term.theme}`}</h2><span className="text-xs text-muted-foreground">Week {p.week.n} / {p.term.weeks}</span></div>
                    <div className="flex gap-1 flex-wrap">{Array.from({ length: p.term.weeks }, (_, i) => i + 1).map((n) => <button key={n} onClick={() => setWeek(n)} aria-pressed={n === p.week.n} aria-label={`Week ${n}${n === p.term.current_week ? ' (this week)' : ''}`} className={cn('w-8 h-8 rounded-md text-xs border', n === p.week.n ? 'bg-primary text-primary-foreground border-primary' : n === p.term.current_week ? 'border-primary text-foreground' : 'border-border text-muted-foreground')}>{n}</button>)}</div>
                    <div className="space-y-1">
                        {p.units.map((u: any) => (
                            <div key={u.id} className="flex items-center gap-2 text-sm">
                                <span className={cn('h-2 rounded-full', u.now ? 'bg-primary' : 'bg-muted-foreground/40')} style={{ width: `${((u.week_to - u.week_from + 1) / p.term.weeks) * 100}%`, marginLeft: `${((u.week_from - 1) / p.term.weeks) * 100}%` }} />
                                <span className="shrink-0 text-foreground">{u.title} <span className="text-xs text-muted-foreground">(wk {u.week_from}–{u.week_to})</span></span>
                                {p.can_edit && <button onClick={() => setUnitForm(u)} aria-label={`Edit ${u.title}`} className={btnGhost}><Pencil className="w-3 h-3" /></button>}
                            </div>
                        ))}
                        {p.can_edit && !unitForm && <button onClick={() => setUnitForm({})} className={btnGhost}><Plus className="w-3 h-3" /> Add unit</button>}
                    </div>
                    {unitForm && <UnitForm classId={cls} termId={p.term.id} weeks={p.term.weeks} u={unitForm} onDone={() => { setUnitForm(null); load(); }} onCancel={() => setUnitForm(null)} />}
                </section>
                {editing && <LessonForm classId={cls} l={editing} onDone={() => { setEditing(null); load(); }} onCancel={() => setEditing(null)} />}
                <section aria-label={`Week ${p.week.n}`} className={cn(cardCls, 'divide-y divide-border')}>
                    {p.week.days.map((d: any) => (
                        <div key={d.date} className="p-3 flex gap-3 items-start">
                            <span className="text-xs font-semibold text-muted-foreground w-16 shrink-0 pt-0.5">{new Date(d.date).toLocaleDateString([], { weekday: 'short', timeZone: 'UTC' }).toUpperCase()}<span className="block font-normal">{fmtDay(d.date)}</span></span>
                            <div className="flex-1 space-y-1">
                                {d.lessons.length === 0 && <span className="text-sm text-muted-foreground">—</span>}
                                {d.lessons.map((l: any) => <button key={l.id} onClick={() => setLesson(l.id)} className="w-full text-left flex items-center justify-between gap-2 hover:bg-muted/40 rounded px-1"><span className="text-sm text-foreground">{l.kind === 'summative' && 'Summative: '}{l.title.replace(/^Summative: /, '')}</span><Approach a={l.approach} /></button>)}
                            </div>
                            {p.can_edit && <button onClick={() => setEditing({ on_date: String(d.date).slice(0, 10) })} aria-label={`Add a lesson on ${fmtDay(d.date)}`} className={btnGhost}><Plus className="w-3 h-3" /></button>}
                        </div>
                    ))}
                </section>
                <section aria-label="Scaffold this week" className={cn(cardCls, 'p-4 space-y-1')}>
                    <h2 className="text-sm font-semibold text-foreground">Scaffold this week</h2>
                    <p className="text-sm text-foreground">Model {p.week.scaffold.model} · Group {p.week.scaffold.group} · Alone {p.week.scaffold.alone}</p>
                    <p className="text-xs text-muted-foreground">Standards: {p.week.standards.join(', ') || 'none tagged'}</p>
                    {p.week.spiral.map((s: any) => <p key={s.unit} className="text-xs text-muted-foreground">↻ Spiral: {s.unit} · {s.note}</p>)}
                </section>
            </>}
        </div>
    );
}
function UnitForm({ classId, termId, weeks, u, onDone, onCancel }: { classId: string; termId: string; weeks: number; u: any; onDone: () => void; onCancel: () => void }) {
    const [f, setF] = useState({ title: u.title ?? '', week_from: String(u.week_from ?? 1), week_to: String(u.week_to ?? Math.min(weeks, 4)), spiral_note: u.spiral_note ?? '' });
    const [error, setError] = useState<string | null>(null);
    const save = async () => { try { await gql(`mutation($c:ID!,$id:ID,$i:JSON!){ saveBinderUnit(class_id:$c, id:$id, input:$i) }`, { c: classId, id: u.id ?? null, i: { ...f, term_id: termId, week_from: Number(f.week_from), week_to: Number(f.week_to) } }); onDone(); } catch (e: any) { setError(e.message); } };
    const remove = async () => { if (!confirm(`Remove the unit ${u.title}?`)) return; try { await gql(`mutation($id:ID!){ deleteBinderUnit(id:$id) }`, { id: u.id }); onDone(); } catch (e: any) { setError(e.message); } };
    return (
        <div className="rounded-lg border border-primary/40 p-3 space-y-3">
            <div className="grid sm:grid-cols-4 gap-3">
                <Field label="Unit"><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={inputCls} /></Field>
                <Field label="From week"><input type="number" min={1} max={weeks} value={f.week_from} onChange={(e) => setF({ ...f, week_from: e.target.value })} className={inputCls} /></Field>
                <Field label="To week"><input type="number" min={1} max={weeks} value={f.week_to} onChange={(e) => setF({ ...f, week_to: e.target.value })} className={inputCls} /></Field>
                <Field label="Spiral (returns next year as…)"><input value={f.spiral_note} onChange={(e) => setF({ ...f, spiral_note: e.target.value })} className={inputCls} /></Field>
            </div>
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={save} disabled={!f.title.trim()} className={btnPrimary}>Save</button><button onClick={onCancel} className={btnGhost}>Cancel</button>{u.id && <button onClick={remove} className={btnGhost}><Trash2 className="w-3 h-3" /> Remove</button>}</div>
        </div>
    );
}
function LessonDetail({ id, onClose, onEdit, onDeleted }: { id: string; onClose: () => void; onEdit: (l: any) => void; onDeleted: () => void }) {
    const [l, setL] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`query($id:ID!){ binderLesson(id:$id) }`, { id }).then((r) => setL(r.binderLesson)).catch((e) => setError(e.message)); }, [id]);
    const remove = async () => { if (!confirm(`Remove "${l.title}"?`)) return; try { await gql(`mutation($id:ID!){ deleteBinderLesson(id:$id) }`, { id }); onDeleted(); } catch (e: any) { setError(e.message); } };
    if (!l) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const steps: [string, string | null][] = [['Model', l.steps?.model], ['Group', l.steps?.group], ['Alone', l.steps?.alone]];
    return (
        <section aria-label={l.title} className={cn(cardCls, 'p-4 space-y-3')}>
            <button onClick={onClose} className="text-xs text-muted-foreground hover:text-foreground">← Pacing · {fmtDay(l.on_date)}</button>
            <div className="flex items-start justify-between gap-2 flex-wrap">
                <h2 className="text-base font-semibold text-foreground">{l.title}</h2>
                <span className="flex gap-1 items-center flex-wrap"><Approach a={l.approach} />{l.standard_details.map((s: any) => <span key={s.code} title={s.statement} className="text-[11px] font-mono rounded bg-muted px-1.5 py-0.5 text-muted-foreground">{s.code}</span>)}{l.minutes && <span className="text-xs text-muted-foreground">{l.minutes} min</span>}</span>
            </div>
            <ErrorBanner message={error} />
            <div><h3 className="text-xs font-medium text-muted-foreground">Steps</h3>
                <ol className="space-y-1 mt-1">{steps.filter(([, t]) => t).map(([k, t], i) => <li key={k} className="text-sm text-foreground"><b>{i + 1} · {k}</b> · {t}</li>)}</ol></div>
            {l.materials && <div><h3 className="text-xs font-medium text-muted-foreground">Materials</h3><p className="text-sm text-foreground">{l.materials}</p></div>}
            {(l.extension || l.support) && <div><h3 className="text-xs font-medium text-muted-foreground">Differentiation</h3>{l.extension && <p className="text-sm text-foreground"><b>Extension{l.extension_learners?.length ? ` · ${l.extension_learners.length} learner${l.extension_learners.length === 1 ? '' : 's'}` : ''}</b> · {l.extension}{l.extension_learners?.length ? <span className="block text-xs text-muted-foreground">{l.extension_learners.map((x: any) => x.name).join(', ')}</span> : null}</p>}{l.support && <p className="text-sm text-foreground"><b>Support</b> · {l.support}</p>}</div>}
            {l.standard_details.length > 0 && <ul className="text-xs text-muted-foreground">{l.standard_details.map((s: any) => <li key={s.code}>{s.code}: {s.statement}</li>)}</ul>}
            <div className="flex gap-2 flex-wrap">
                <a href={`/binder/observations?class=${l.class_id}`} className={btnPrimary}><ClipboardCheck className="w-3 h-3" /> Log during this lesson</a>
                {l.can_edit && <button onClick={() => onEdit(l)} className={btnGhost}><Pencil className="w-3 h-3" /> Edit</button>}
                {l.can_edit && <button onClick={remove} className={btnGhost}><Trash2 className="w-3 h-3" /> Remove</button>}
            </div>
        </section>
    );
}
function LessonForm({ classId, l, onDone, onCancel }: { classId: string; l: any; onDone: () => void; onCancel: () => void }) {
    const [f, setF] = useState({
        on_date: String(l.on_date ?? '').slice(0, 10), title: l.title ?? '', approach: l.approach ?? 'reggio', kind: l.kind ?? 'lesson', minutes: String(l.minutes ?? 45), standards: (l.standards ?? []).join(', '),
        model: l.steps?.model ?? '', group: l.steps?.group ?? '', alone: l.steps?.alone ?? '', materials: l.materials ?? '', extension: l.extension ?? '', support: l.support ?? '',
    });
    // #87 Which of the class's learners get the extension.
    const [ext, setExt] = useState<string[]>((l.extension_learners ?? []).map((x: any) => x.learner_id ?? x));
    const [roster, setRoster] = useState<{ learner_id: string; name: string }[]>([]);
    useEffect(() => { gql(`query($id:ID!){ binderClass(id:$id) }`, { id: classId }).then((d) => setRoster(d.binderClass?.learners ?? [])).catch(() => setRoster([])); }, [classId]);
    const [error, setError] = useState<string | null>(null);
    const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.value });
    const save = async () => {
        try {
            await gql(`mutation($c:ID!,$id:ID,$i:JSON!){ saveBinderLesson(class_id:$c, id:$id, input:$i) }`, { c: classId, id: l.id ?? null, i: {
                on_date: f.on_date, title: f.title, approach: f.approach, kind: f.kind, minutes: f.minutes ? Number(f.minutes) : null, standards: String(f.standards).split(',').map((x) => x.trim()).filter(Boolean),
                steps: { model: f.model, group: f.group, alone: f.alone }, materials: f.materials, extension: f.extension, support: f.support, extension_learners: ext,
            } });
            onDone();
        } catch (e: any) { setError(e.message); }
    };
    return (
        <section aria-label={l.id ? 'Edit lesson' : 'New lesson'} className={cn(cardCls, 'p-4 space-y-3 border-primary/40')}>
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <Field label="Day"><input type="date" value={f.on_date} onChange={set('on_date')} className={inputCls} /></Field>
                <Field label="Title" className="lg:col-span-2"><input value={f.title} onChange={set('title')} className={inputCls} /></Field>
                <Field label="Approach"><Select value={f.approach} onChange={(v) => setF({ ...f, approach: v })} options={APPROACHES} /></Field>
                <Field label="Kind"><Select value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={[['lesson', 'Lesson'], ['summative', 'Summative']]} /></Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Standards (codes, comma-separated)"><input value={f.standards} onChange={set('standards')} placeholder="SCI-2.LT.1, LIT-2.SP.3" className={inputCls} /></Field>
                <Field label="Minutes"><input type="number" value={f.minutes} onChange={set('minutes')} className={inputCls} /></Field>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
                <Field label="1 · Model"><input value={f.model} onChange={set('model')} className={inputCls} /></Field>
                <Field label="2 · Group"><input value={f.group} onChange={set('group')} className={inputCls} /></Field>
                <Field label="3 · Alone"><input value={f.alone} onChange={set('alone')} className={inputCls} /></Field>
            </div>
            <Field label="Materials"><input value={f.materials} onChange={set('materials')} className={inputCls} /></Field>
            <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Extension"><input value={f.extension} onChange={set('extension')} className={inputCls} /></Field>
                <Field label="Support"><input value={f.support} onChange={set('support')} className={inputCls} /></Field>
            </div>
            {roster.length > 0 && (
                <div role="group" aria-label="Learners on the extension">
                    <span className="text-xs text-muted-foreground mb-1 block">Learners on the extension ({ext.length})</span>
                    <div className="flex gap-1.5 flex-wrap">{roster.map((x) => <button key={x.learner_id} type="button" aria-pressed={ext.includes(x.learner_id)} onClick={() => setExt(ext.includes(x.learner_id) ? ext.filter((y) => y !== x.learner_id) : [...ext, x.learner_id])} className={cn('px-2 py-1 text-xs rounded-md border', ext.includes(x.learner_id) ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-foreground hover:bg-muted')}>{x.name}</button>)}</div>
                </div>
            )}
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={save} disabled={!f.title.trim() || !f.on_date} className={btnPrimary}><Check className="w-3 h-3" /> Save</button><button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button></div>
        </section>
    );
}
