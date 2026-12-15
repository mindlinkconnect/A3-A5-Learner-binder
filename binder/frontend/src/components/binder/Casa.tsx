// Casa's own workflow (mockup #29, #30; backend binder/casa.ts). The work cycle: what the child chose, how deep and how
// long they concentrated, repetitions and lesson stage. No rubric, no quiz, no 1-4 band. Progress is by Montessori area
// and lesson stage, with a concentration trend and the next lessons to present.
import { useEffect, useState } from 'react';
import { Loader2, Check, Trash2 } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, ErrorBanner } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, cardCls, fmtDay, type Option } from './shared';

export const AREAS: Option[] = [['practical_life', 'Practical life'], ['sensorial', 'Sensorial'], ['language', 'Language'], ['math', 'Math'], ['culture', 'Culture']];
const CONCENTRATION: Option[] = [['brief', 'Brief'], ['sustained', 'Sustained'], ['deep', 'Deep']];
const STAGES: Option[] = [['presented', 'Presented'], ['practicing', 'Practicing'], ['mastered', 'Mastered']];
/** #29 How the child worked: observed, never a score. */
const SOCIAL: Option[] = [['alone_calm', 'Worked alone, calm'], ['alone_help', 'Alone, needed help'], ['with_friend', 'With a friend'], ['small_group', 'In a small group'], ['watching', 'Watched others']];
const STAGE_BG: Record<string, string> = { presented: 'bg-muted-foreground/40', practicing: 'bg-warning', mastered: 'bg-success' };
const label = (list: Option[], k: string) => list.find(([v]) => v === k)?.[1] ?? k;
const today = () => { const d = new Date(); return new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const chip = (on: boolean) => cn('px-2.5 py-1.5 text-xs rounded-md border', on ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-foreground hover:bg-muted');

function Chips({ label: l, options, value, onChange }: { label: string; options: Option[]; value: string; onChange: (v: string) => void }) {
    return (
        <div role="group" aria-label={l}>
            <span className="text-xs text-muted-foreground mb-1 block">{l}</span>
            <div className="flex gap-2 flex-wrap">{options.map(([k, t]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={chip(value === k)}>{t}</button>)}</div>
        </div>
    );
}

/** One work cycle for a Casa learner (#29). The date and area stay for the next child; the rest clears after a save. */
export function WorkCycleForm({ learnerId, name, classId, saveLabel = 'Save work cycle', onSaved }: { learnerId: string; name: string; classId?: string; saveLabel?: string; onSaved: () => void }) {
    const blank = { work: '', chosen: 'yes', concentration: '', minutes: '', repetitions: '', stage: '', next: '', note: '', social: '' };
    const [date, setDate] = useState(today);
    const [area, setArea] = useState('');
    const [f, setF] = useState(blank);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [shown, setShown] = useState(learnerId);
    if (shown !== learnerId) { setShown(learnerId); setF(blank); setError(null); }
    const set = (k: keyof typeof blank) => (v: string) => setF((x) => ({ ...x, [k]: v }));
    const save = async () => {
        if (!area || !f.work.trim() || !f.concentration || !f.stage) return setError('Pick the area, name the work, and tap concentration and lesson stage.');
        setBusy(true); setError(null);
        try {
            await gql(`mutation($i:JSON!){ logBinderWorkCycle(input:$i) }`, { i: {
                learner_id: learnerId, class_id: classId ?? null, observed_on: date, area, work: f.work.trim(), chosen_freely: f.chosen === 'yes',
                concentration: f.concentration, minutes: f.minutes === '' ? null : Number(f.minutes), repetitions: f.repetitions === '' ? null : Number(f.repetitions),
                stage: f.stage, next_lesson: f.next.trim() || null, note: f.note.trim() || null, social: f.social || null,
            } });
            setF(blank);
            onSaved();
        } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    return (
        <section aria-label={`Work cycle for ${name}`} className={cn(cardCls, 'p-4 space-y-4')}>
            <h2 className="text-sm font-semibold text-foreground">{name} <span className="text-muted-foreground font-normal">· work cycle</span></h2>
            <ErrorBanner message={error} />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Field label="Date"><input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
                <Field label="Work or material" className="lg:col-span-3"><input value={f.work} onChange={(e) => set('work')(e.target.value)} placeholder="Pink tower, Sandpaper letters, Pouring water…" className={inputCls} /></Field>
            </div>
            <Chips label="Area" options={AREAS} value={area} onChange={setArea} />
            <div className="grid md:grid-cols-3 gap-4">
                <Chips label="Chose it freely?" options={[['yes', 'Yes'], ['no', 'No, it was offered']]} value={f.chosen} onChange={set('chosen')} />
                <Chips label="Concentration" options={CONCENTRATION} value={f.concentration} onChange={set('concentration')} />
                <Chips label="Lesson stage" options={STAGES} value={f.stage} onChange={set('stage')} />
                <Chips label="How they worked (optional)" options={SOCIAL} value={f.social} onChange={(v) => set('social')(f.social === v ? '' : v)} />
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Field label="Minutes"><input type="number" min="0" max="240" value={f.minutes} onChange={(e) => set('minutes')(e.target.value)} className={inputCls} /></Field>
                <Field label="Repetitions"><input type="number" min="0" max="50" value={f.repetitions} onChange={(e) => set('repetitions')(e.target.value)} className={inputCls} /></Field>
                <Field label="Next lesson to present" className="col-span-2"><input value={f.next} onChange={(e) => set('next')(e.target.value)} className={inputCls} /></Field>
            </div>
            <Field label="Note (optional)"><textarea rows={2} maxLength={1000} value={f.note} onChange={(e) => set('note')(e.target.value)} className={inputCls} /></Field>
            <button onClick={save} disabled={busy} className={btnPrimary}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} {saveLabel}</button>
        </section>
    );
}

type Progress = {
    areas: { area: string; stages: Record<string, number>; works: { work: string; stage: string; since: string }[]; next: string[] }[];
    trend: { week_of: string; cycles: number; deep: number; avg_minutes: number | null }[];
    recent: { id: string; social?: string | null; observed_on: string; area: string; work: string; chosen_freely: boolean; concentration: string; minutes: number | null; repetitions: number | null; stage: string; next_lesson: string | null; note: string | null; by: string; mine: boolean }[];
};

/** A Casa learner's progress (#30): by area and lesson stage, concentration over eight weeks, and what to present next. */
export function CasaProgress({ learnerId }: { learnerId: string }) {
    const [d, setD] = useState<Progress | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [closed, setClosed] = useState(false);
    const [adding, setAdding] = useState(false);
    const load = () => gql(`query($l:ID!){ binderCasaProgress(learner_id:$l) }`, { l: learnerId }).then((r) => setD(r.binderCasaProgress)).catch((e) => (e.message === 'Learner not found' ? setClosed(true) : setError(e.message)));
    useEffect(() => { load(); }, [learnerId]);
    const remove = async (id: string) => {
        if (!confirm('Remove this work cycle?')) return;
        try { await gql(`mutation($id:ID!){ deleteBinderWorkCycle(id:$id) }`, { id }); load(); } catch (e: any) { setError(e.message); }
    };
    if (closed) return <p className="text-sm text-muted-foreground">Open to this learner's guides and care team.</p>;
    if (!d) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const maxCycles = Math.max(1, ...d.trend.map((w) => w.cycles));
    const next = d.areas.flatMap((a) => a.next.map((n) => [a.area, n] as const));
    return (
        <div className="space-y-4">
            <ErrorBanner message={error} />
            <section aria-label="Progress by area" className={cn(cardCls, 'p-4 space-y-3')}>
                <div>
                    <h2 className="text-sm font-semibold text-foreground">Progress by area</h2>
                    <p className="text-xs text-muted-foreground">Each work at its latest lesson stage. Casa has no grade bands.</p>
                </div>
                {d.areas.map((a) => {
                    const total = Object.values(a.stages).reduce((x, y) => x + y, 0);
                    return (
                        <details key={a.area} className="border-t border-border first:border-t-0 py-1.5">
                            <summary className="flex items-center gap-3 text-sm cursor-pointer list-none">
                                <span className="w-32 text-foreground">{label(AREAS, a.area)}</span>
                                <span className="flex-1 flex h-2.5 rounded-full overflow-hidden bg-muted" role="img" aria-label={`${label(AREAS, a.area)}: ${STAGES.map(([k, t]) => `${a.stages[k]} ${t.toLowerCase()}`).join(', ')}`}>
                                    {total > 0 && STAGES.map(([k]) => a.stages[k] > 0 && <i key={k} className={STAGE_BG[k]} style={{ width: `${(a.stages[k] / total) * 100}%` }} />)}
                                </span>
                                <span className="w-36 text-right text-xs text-muted-foreground tabular-nums">{total ? STAGES.map(([k]) => a.stages[k]).join(' · ') : 'No works yet'}</span>
                            </summary>
                            <ul className="mt-2 text-xs text-muted-foreground space-y-0.5">{a.works.map((w) => <li key={w.work}>{w.work} · {label(STAGES, w.stage).toLowerCase()} since {fmtDay(w.since)}</li>)}</ul>
                        </details>
                    );
                })}
                <p className="flex gap-4 text-xs text-muted-foreground">{STAGES.map(([k, t]) => <span key={k} className="flex items-center gap-1.5"><i className={cn('w-2.5 h-2.5 rounded-full', STAGE_BG[k])} />{t}</span>)}</p>
            </section>
            <div className="grid md:grid-cols-2 gap-4">
                <section aria-label="Concentration" className={cn(cardCls, 'p-4 space-y-2')}>
                    <h2 className="text-sm font-semibold text-foreground">Concentration · 8 weeks</h2>
                    <div className="flex items-end gap-2 h-28">
                        {d.trend.map((w) => (
                            <div key={w.week_of} className="flex-1 h-full flex flex-col justify-end items-center gap-1" title={`Week of ${fmtDay(w.week_of)}: ${w.cycles} cycles, ${w.deep} deep${w.avg_minutes != null ? `, ${w.avg_minutes} min on average` : ''}`}>
                                <span className="text-[10px] text-muted-foreground tabular-nums">{w.avg_minutes != null ? `${w.avg_minutes}m` : ''}</span>
                                <div className="w-full flex flex-col justify-end rounded-t bg-muted" style={{ height: `${(w.cycles / maxCycles) * 100}%`, minHeight: 2 }}>
                                    <div className="w-full rounded-t bg-success" style={{ height: w.cycles ? `${(w.deep / w.cycles) * 100}%` : 0 }} />
                                </div>
                            </div>
                        ))}
                    </div>
                    <p className="text-xs text-muted-foreground">Bar: work cycles that week; green: deep concentration; label: average minutes.</p>
                </section>
                <section aria-label="Next lessons" className={cn(cardCls, 'p-4 space-y-2')}>
                    <h2 className="text-sm font-semibold text-foreground">Next lessons to present</h2>
                    {next.length === 0 ? <p className="text-sm text-muted-foreground">None noted yet.</p> : (
                        <ul className="text-sm text-foreground space-y-1">{next.map(([a, n]) => <li key={a + n}>{n} <span className="text-xs text-muted-foreground">· {label(AREAS, a)}</span></li>)}</ul>
                    )}
                </section>
            </div>
            {!adding && <button onClick={() => setAdding(true)} className="text-sm text-primary hover:underline">+ Log a work cycle</button>}
            {adding && <WorkCycleForm learnerId={learnerId} name="New work cycle" onSaved={() => { setAdding(false); load(); }} />}
            <section aria-label="Work cycles" className={cn(cardCls, 'p-4 space-y-2')}>
                <h2 className="text-sm font-semibold text-foreground">Work cycles</h2>
                {d.recent.length === 0 ? <p className="text-sm text-muted-foreground">Nothing logged yet.</p> : d.recent.map((r) => (
                    <article key={r.id} className="border-t border-border pt-2 text-sm">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-foreground">{fmtDay(r.observed_on)} · {r.work} <span className="text-muted-foreground">· {label(AREAS, r.area)} · {r.by}</span></span>
                            {r.mine && <button onClick={() => remove(r.id)} aria-label="Remove work cycle" className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>}
                        </div>
                        <p className="text-xs text-muted-foreground">{[r.chosen_freely ? 'Chose it' : 'Offered', `${label(CONCENTRATION, r.concentration).toLowerCase()} concentration`, r.minutes != null && `${r.minutes} min`, r.repetitions != null && `${r.repetitions}× repeated`, label(STAGES, r.stage).toLowerCase(), r.social && label(SOCIAL, r.social).toLowerCase(), r.next_lesson && `next: ${r.next_lesson}`].filter(Boolean).join(' · ')}</p>
                        {r.note && <p className="text-foreground whitespace-pre-wrap">{r.note}</p>}
                    </article>
                ))}
            </section>
        </div>
    );
}
