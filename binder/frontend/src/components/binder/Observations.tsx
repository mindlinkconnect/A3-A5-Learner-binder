// /binder/observations (backend binder/progress.ts): a teacher picks a class, then logs each learner in turn from
// dropdowns and 1-N taps, with no typing needed (mockup #2, #26). The dropdowns, criteria and scale come from the
// school's scoring rules. The same form is on a learner's page, for teachers who aren't staff of one of their classes.
import { useEffect, useState } from 'react';
import { ClipboardCheck, Loader2, Check } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { WorkCycleForm } from './Casa';
import { ClassNotePanel } from './ClassNote';
import { DIMENSIONS, SUBJECTS, Field, Select, cardCls, keyLabel, useBinderRules, type BinderRules, type Option } from './shared';

const today = () => { const d = new Date(); return new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const KINDS: Option[] = [['formative', 'Formative'], ['summative', 'Summative']];
const chip = (on: boolean) => cn('px-2.5 py-1.5 text-xs rounded-md border', on ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-foreground hover:bg-muted');

/** One learner's entry. The date, subject and type stay for the next learner; the rest clears after a save. */
type Draft = { date: string; subject: string; kind: string; obs: Record<string, string>; ratings: Record<string, number[]>; points: string; total: string; note: string; at: string };
const DRAFT = (learnerId: string) => `binder-draft:${learnerId}`;
function readDraft(learnerId: string): Draft | null { try { return JSON.parse(localStorage.getItem(DRAFT(learnerId)) ?? 'null'); } catch { return null; } }
function writeDraft(learnerId: string, d: Draft | null) { try { if (d) localStorage.setItem(DRAFT(learnerId), JSON.stringify(d)); else localStorage.removeItem(DRAFT(learnerId)); } catch { /* private mode: no draft */ } }

export function ObservationForm({ learnerId, name, classId, rules, saveLabel = 'Save entry', onSaved }: { learnerId: string; name: string; classId?: string; rules: BinderRules; saveLabel?: string; onSaved: () => void }) {
    // A draft stays on this device until it is saved (#93): a session that ends, or a dropped connection, loses nothing.
    const [initial] = useState(() => readDraft(learnerId));
    const [date, setDate] = useState(() => initial?.date ?? today());
    const [subject, setSubject] = useState(initial?.subject ?? '');
    const [kind, setKind] = useState(initial?.kind ?? 'formative');
    const [obs, setObs] = useState<Record<string, string>>(initial?.obs ?? {});
    const [ratings, setRatings] = useState<Record<string, number[]>>(initial?.ratings ?? {});
    const [points, setPoints] = useState(initial?.points ?? '');
    const [total, setTotal] = useState(initial?.total ?? '');
    const [note, setNote] = useState(initial?.note ?? '');
    const [kept, setKept] = useState<string | null>(initial?.at ?? null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fil] = useState(() => { try { return localStorage.getItem('binder-lang') === 'fil'; } catch { return false; } });
    // Another learner: show their draft (or nothing), during render so nothing typed since is lost to a late effect.
    const [shown, setShown] = useState(learnerId);
    const load = (d: Draft | null) => { setObs(d?.obs ?? {}); setRatings(d?.ratings ?? {}); setPoints(d?.points ?? ''); setTotal(d?.total ?? ''); setNote(d?.note ?? ''); setKept(d?.at ?? null); setError(null); };
    const clear = () => { load(null); writeDraft(learnerId, null); };
    if (shown !== learnerId) { setShown(learnerId); load(readDraft(learnerId)); }
    useEffect(() => {
        const empty = !Object.keys(obs).length && !Object.values(ratings).some((r) => r.some(Boolean)) && !points && !total && !note.trim();
        writeDraft(shown, empty ? null : { date, subject, kind, obs, ratings, points, total, note, at: kept ?? new Date().toISOString() });
    }, [shown, date, subject, kind, obs, ratings, points, total, note]);

    const rate = (dim: string, i: number, n: number) => setRatings((r) => {
        const row = [...(r[dim] ?? rules.criteria[dim].map(() => 0))];
        row[i] = row[i] === n ? 0 : n;
        return { ...r, [dim]: row };
    });
    const save = async () => {
        // A dimension counts only when every one of its criteria is rated.
        const half = DIMENSIONS.find(([d]) => ratings[d]?.some(Boolean) && !ratings[d].every(Boolean));
        if (half) return setError(`Rate every ${half[1].toLowerCase()} criterion, or clear the ones you tapped.`);
        setBusy(true); setError(null);
        try {
            await gql(`mutation($i:JSON!){ logBinderObservation(input:$i) }`, { i: {
                learner_id: learnerId, class_id: classId ?? null, observed_on: date, subject: subject.trim() || null, kind, observations: obs,
                ratings: Object.fromEntries(Object.entries(ratings).filter(([, r]) => r.every(Boolean))),
                points: points === '' ? null : Number(points), total: total === '' ? null : Number(total), note: note.trim() || null,
            } });
            clear();
            onSaved();
        } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    const pct = Number(total) > 0 && points !== '' ? Math.round((Number(points) / Number(total)) * 100) : null;
    return (
        <section aria-label={`Observation for ${name}`} className={cn(cardCls, 'p-4 space-y-4')}>
            <h2 className="text-sm font-semibold text-foreground">{name}</h2>
            {kept && <p className="text-xs text-muted-foreground flex items-center gap-2">📝 Unsaved draft kept on this device since {new Date(kept).toLocaleString([], { hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric' })} <button type="button" onClick={clear} className="underline">Discard</button></p>}
            <ErrorBanner message={error} />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Field label="Date"><input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
                <Field label="Subject"><input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Or type another" className={inputCls} /></Field>
                <div className="col-span-2" role="group" aria-label="Subjects">
                    <span className="text-xs text-muted-foreground mb-1 block">Pick a subject</span>
                    <div className="flex gap-2 flex-wrap">{SUBJECTS.map((x) => <button key={x} type="button" aria-pressed={subject === x} onClick={() => setSubject(subject === x ? '' : x)} className={chip(subject === x)}>{x}</button>)}</div>
                </div>
                <div className="col-span-2" role="group" aria-label="Type">
                    <span className="text-xs text-muted-foreground mb-1 block">Type</span>
                    <div className="flex gap-2">{KINDS.map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>{l}</button>)}</div>
                </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                {Object.entries(rules.observation_options).map(([k, options]) => (
                    <Field key={k} label={keyLabel(k)}><Select value={obs[k] ?? ''} onChange={(v) => setObs({ ...obs, [k]: v })} options={options.map((o, i) => [o, fil && (rules as any).observation_options_fil?.[k]?.[i] ? `${o} · ${(rules as any).observation_options_fil[k][i]}` : o] as const)} empty="—" /></Field>
                ))}
            </div>
            <div className="grid lg:grid-cols-3 gap-4">
                {DIMENSIONS.map(([dim, label]) => (
                    <fieldset key={dim} className="space-y-2">
                        <legend className="text-xs font-medium text-foreground">{label} <span className="text-muted-foreground font-normal">(1–{rules.scale_max})</span></legend>
                        {rules.criteria[dim].map((c, i) => (
                            <div key={c} className="flex items-center justify-between gap-2">
                                <span className="text-xs text-muted-foreground">{c}{ratings[dim]?.[i] && (rules as any).level_hints?.[dim]?.[i]?.[ratings[dim]![i] - 1] && <span className="block italic">{(rules as any).level_hints[dim][i][ratings[dim]![i] - 1]}</span>}</span>
                                <span className="flex gap-1 shrink-0">
                                    {Array.from({ length: rules.scale_max }, (_, n) => n + 1).map((n) => (
                                        <button key={n} type="button" aria-label={`${c} ${n}`} aria-pressed={ratings[dim]?.[i] === n} title={(rules as any).level_hints?.[dim]?.[i]?.[n - 1] || undefined} onClick={() => rate(dim, i, n)} className={cn(chip(ratings[dim]?.[i] === n), 'w-8 px-0 text-center')}>{n}</button>
                                    ))}
                                </span>
                            </div>
                        ))}
                    </fieldset>
                ))}
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                <Field label="Quiz points"><input type="number" min="0" value={points} onChange={(e) => setPoints(e.target.value)} className={inputCls} /></Field>
                <Field label="Out of"><input type="number" min="1" value={total} onChange={(e) => setTotal(e.target.value)} className={inputCls} /></Field>
                <p className="text-xs text-muted-foreground pb-2">{pct != null && `${pct}%`}</p>
            </div>
            <Field label="Note (optional)"><textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} className={inputCls} /></Field>
            <button onClick={save} disabled={busy} className={btnPrimary}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} {saveLabel}</button>
        </section>
    );
}

type ClassRow = { id: string; name: string; is_active: boolean; level_code: string | null };
type Learner = { learner_id: string; name: string };

export function BinderObservations() {
    const { rules, error: rulesError } = useBinderRules();
    const [classes, setClasses] = useState<ClassRow[] | null>(null);
    // A lesson's "Log during this lesson" (#87) opens with its class picked.
    const [classId, setClassId] = useState(() => (typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('class') ?? ''));
    const [roster, setRoster] = useState<Learner[] | null>(null);
    const [open, setOpen] = useState<string | null>(null);
    const [done, setDone] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        gql(`{ binderClasses }`).then((d) => {
            const mine = (d.binderClasses as ClassRow[]).filter((c) => c.is_active);
            setClasses(mine);
            if (mine.length === 1) setClassId(mine[0].id);
        }).catch((e) => setError(e.message));
    }, []);
    useEffect(() => {
        setRoster(null); setOpen(null); setDone([]);
        if (classId) gql(`query($id:ID!){ binderClass(id:$id) }`, { id: classId }).then((d) => { setRoster(d.binderClass.learners); setOpen(d.binderClass.learners[0]?.learner_id ?? null); }).catch((e) => setError(e.message));
    }, [classId]);
    const learner = roster?.find((s) => s.learner_id === open);
    const casa = classes?.find((c) => c.id === classId)?.level_code === 'CASA';
    const next = roster?.find((s) => s.learner_id !== open && !done.includes(s.learner_id));
    const saved = () => { setDone((d) => [...new Set([...d, open!])]); if (next) setOpen(next.learner_id); };
    return (
        <div className="p-6 max-w-6xl space-y-4">
            <PageHeader icon={<ClipboardCheck className="w-5 h-5 text-primary" />} title="Observations" subtitle="Log what you saw today. Each entry feeds the learner's aptitude, attitude and academic scores for the quarter" />
            <ErrorBanner message={error ?? rulesError} />
            {!classes || !rules ? (!error && !rulesError && <Loader2 className="w-5 h-5 animate-spin text-primary" />) : classes.length === 0 ? (
                <p className="text-sm text-muted-foreground">You aren't on the staff of a class yet. A manager adds you under Classes. You can also log from a learner's page if you are their teacher.</p>
            ) : (
                <>
                    <Field label="Class" className="max-w-xs"><Select value={classId} onChange={setClassId} options={classes.map((c) => [c.id, c.name] as const)} empty="— Pick a class —" /></Field>
                    {classId && !roster && <Loader2 className="w-5 h-5 animate-spin text-primary" />}
                    {roster && roster.length === 0 && <p className="text-sm text-muted-foreground">This class has no learners yet.</p>}
                    {roster && roster.length > 0 && !casa && <ClassNotePanel classId={classId} roster={roster.map((s) => [s.learner_id, s.name] as const)} onSaved={() => {}} />}
                    {roster && roster.length > 0 && (
                        <div className="grid md:grid-cols-4 gap-4">
                            <ul aria-label="Learners" className="space-y-1">
                                {roster.map((s) => (
                                    <li key={s.learner_id}>
                                        <button onClick={() => setOpen(s.learner_id)} aria-pressed={open === s.learner_id} className={cn('w-full text-left px-3 py-2 text-sm rounded-md flex items-center justify-between gap-2', open === s.learner_id ? 'bg-muted text-foreground font-medium' : 'text-foreground hover:bg-muted/50')}>
                                            {s.name}{done.includes(s.learner_id) && <Check className="w-4 h-4 text-success shrink-0" aria-label="Logged" />}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <div className="md:col-span-3">
                                {learner && (casa
                                    ? <WorkCycleForm learnerId={learner.learner_id} name={learner.name} classId={classId} onSaved={saved} saveLabel={next ? `Save · next: ${next.name}` : 'Save work cycle'} />
                                    : <ObservationForm learnerId={learner.learner_id} name={learner.name} classId={classId} rules={rules} onSaved={saved} saveLabel={next ? `Save · next: ${next.name}` : 'Save entry'} />)}
                                {done.length === roster.length && <p className="mt-3 text-sm text-success">Everyone in this class is logged for this visit.</p>}
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
