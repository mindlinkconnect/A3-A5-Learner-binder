// A learner's Approach and Mastery tabs (mockup #78, #79; backend binder/progress.ts a3). Approach: attitude's criteria,
// the entries behind each, and the learner's own check-ins, as evidence, not a label. Mastery: formative and summative
// apart with the weighting worked out, then each subject; every figure opens the entries behind it.
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, ErrorBanner } from '@tracker/ui/components/erp/_shared.tsx';
import { BAND_BG, BandPill, ScoreRing, cardCls, fmtDay, keyLabel, type BinderRules } from './shared';
import { MOODS, LEARNING } from './KidMode';

type Score = { score_pct: number; band: string; entries: number; criteria_avg: number[] | null } | null;
type Term = {
    id: string; label: string; theme: string | null; locked: boolean; entries: number; scores: Record<string, Score>; starts_on: string; ends_on: string;
    academic: { formative: number | null; summative: number | null; by_subject: { subject: string; pct: number | null; entries: number }[] };
};
type A3 = { rules: Pick<BinderRules, 'criteria' | 'bands' | 'scale_max' | 'academic_weights'>; version: number; terms: Term[] };
type Entry = { id: string; observed_on: string; subject: string | null; kind: string; observations: Record<string, string> | null; ratings: Record<string, number[]> | null; points: number | null; total: number | null; note: string | null; by: string };
type Checkin = { id: string; mood: string; learning: string | null; created_at: string };

/** The latest quarter with entries, else the latest, and the log entries dated inside it. */
function useLearnerData(learnerId: string, withVoice = false) {
    const [d, setD] = useState<{ a3: A3; log: Entry[]; checkins: Checkin[] } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [closed, setClosed] = useState(false);
    useEffect(() => {
        gql(`query($s:ID!){ binderA3(learner_id:$s) binderObservations(learner_id:$s) ${withVoice ? 'binderVoice(learner_id:$s)' : ''} }`, { s: learnerId })
            .then((r) => setD({ a3: r.binderA3, log: r.binderObservations, checkins: r.binderVoice?.checkins ?? [] }))
            .catch((e) => (e.message === 'Learner not found' ? setClosed(true) : setError(e.message)));
    }, [learnerId, withVoice]);
    const term = d ? [...d.a3.terms].reverse().find((t) => t.entries > 0) ?? d.a3.terms[d.a3.terms.length - 1] : undefined;
    // Only the entries of the quarter on screen, so the figures and the entries behind them agree.
    const log = d && term ? d.log.filter((e) => e.observed_on.slice(0, 10) >= term.starts_on.slice(0, 10) && e.observed_on.slice(0, 10) <= term.ends_on.slice(0, 10)) : [];
    return { d, term, log, error, closed };
}
const Closed = () => <p className="text-sm text-muted-foreground">Open to this learner's teachers and care team.</p>;
const pct = (n: number | null | undefined) => (n == null ? '—' : `${Math.round(n * 100) / 100}%`);

export function ApproachTab({ learnerId }: { learnerId: string }) {
    const { d, term, log, error, closed } = useLearnerData(learnerId, true);
    if (closed) return <Closed />;
    if (!d) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const s = term?.scores.attitude;
    const criteria = d.a3.rules.criteria.attitude;
    const rated = log.filter((e) => Array.isArray(e.ratings?.attitude));
    const notes = log.filter((e) => e.observations && Object.keys(e.observations).length);
    return (
        <div className="space-y-4">
            <section aria-label="Attitude" className={cn(cardCls, 'p-4 space-y-3')}>
                <div className="flex items-center gap-3">
                    <ScoreRing pct={s?.score_pct ?? null} band={s?.band} label="Attitude" />
                    <div className="flex-1">
                        <b className="block text-sm text-foreground">Attitude · {term?.label ?? 'no quarter yet'}</b>
                        <span className="block text-xs text-muted-foreground">How they approach learning: the four criteria, rated 1–{d.a3.rules.scale_max}</span>
                    </div>
                    {s ? <BandPill band={s.band} /> : <span className="text-xs text-muted-foreground">No entries yet</span>}
                </div>
                <ul className="space-y-1.5">
                    {criteria.map((c, i) => {
                        const avg = s?.criteria_avg?.[i] ?? null;
                        return (
                            <li key={c} className="flex items-center gap-3 text-sm">
                                <span className="w-44 text-foreground">{c}</span>
                                <span className="flex-1 h-2 rounded-full bg-muted overflow-hidden"><i className={cn('block h-full', s ? BAND_BG[s.band] : '')} style={{ width: `${avg ? (avg / d.a3.rules.scale_max) * 100 : 0}%` }} /></span>
                                <span className="w-14 text-right text-xs text-muted-foreground tabular-nums">{avg ?? '—'} / {d.a3.rules.scale_max}</span>
                            </li>
                        );
                    })}
                </ul>
            </section>
            <section aria-label="Entries behind attitude" className={cn(cardCls, 'p-4 space-y-2')}>
                <h2 className="text-sm font-semibold text-foreground">The entries behind it · {term?.label}</h2>
                {rated.length === 0 ? <p className="text-sm text-muted-foreground">No attitude ratings yet.</p> : (
                    <table className="w-full text-xs">
                        <thead><tr className="text-left text-muted-foreground"><th className="font-normal py-1">Date</th>{criteria.map((c) => <th key={c} className="font-normal py-1">{c}</th>)}<th className="font-normal py-1">By</th></tr></thead>
                        <tbody>{rated.map((e) => (
                            <tr key={e.id} className="border-t border-border text-foreground">
                                <td className="py-1">{fmtDay(e.observed_on)}{e.subject && ` · ${e.subject}`}</td>
                                {e.ratings!.attitude.map((r, i) => <td key={i} className="py-1 tabular-nums">{r}</td>)}
                                <td className="py-1 text-muted-foreground">{e.by}</td>
                            </tr>
                        ))}</tbody>
                    </table>
                )}
                {notes.length > 0 && (
                    <ul className="text-xs text-muted-foreground space-y-0.5 pt-1">
                        {notes.slice(0, 6).map((e) => <li key={e.id}>{fmtDay(e.observed_on)}: {Object.entries(e.observations!).map(([k, v]) => `${keyLabel(k)} ${v.toLowerCase()}`).join(' · ')}</li>)}
                    </ul>
                )}
            </section>
            <section aria-label="Their check-ins" className={cn(cardCls, 'p-4 space-y-2')}>
                <h2 className="text-sm font-semibold text-foreground">In their own words</h2>
                <p className="text-xs text-muted-foreground">Kid mode check-ins, last 8 weeks. Evidence for attitude, never a score.</p>
                {d.checkins.length === 0 ? <p className="text-sm text-muted-foreground">No check-ins yet.</p> : (
                    <ul className="flex flex-wrap gap-2">
                        {[...d.checkins].reverse().map((c) => {
                            const m = MOODS.find(([k]) => k === c.mood), l = LEARNING.find(([k]) => k === c.learning);
                            return <li key={c.id} className="rounded-lg border border-border px-2 py-1 text-xs text-foreground" title={new Date(c.created_at).toLocaleString()}>{m?.[1]} {m?.[2]}{l && ` · ${l[1]} ${l[2].toLowerCase()}`} <span className="text-muted-foreground">{new Date(c.created_at).toLocaleDateString()}</span></li>;
                        })}
                    </ul>
                )}
            </section>
        </div>
    );
}

export function MasteryTab({ learnerId }: { learnerId: string }) {
    const { d, term, log, error, closed } = useLearnerData(learnerId);
    if (closed) return <Closed />;
    if (!d) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    if (!term) return <p className="text-sm text-muted-foreground">No quarters are set up yet.</p>;
    const w = d.a3.rules.academic_weights, a = term.academic, s = term.scores.academic;
    const academic = log.filter((e) => Array.isArray(e.ratings?.academic) || e.total);
    const working = a.formative != null && a.summative != null
        ? `${Math.round(w.formative * 100)}% × ${pct(a.formative)} + ${Math.round(w.summative * 100)}% × ${pct(a.summative)} = ${pct(s?.score_pct)}`
        : a.formative != null || a.summative != null ? `Only ${a.formative != null ? 'formative' : 'summative'} entries so far, so academic is ${pct(a.formative ?? a.summative)}` : 'No academic entries yet';
    const rows = (subject?: string) => academic.filter((e) => !subject || (e.subject ?? 'Other') === subject);
    return (
        <div className="space-y-4">
            <section aria-label="Academic" className={cn(cardCls, 'p-4 space-y-3')}>
                <div className="flex items-center gap-3">
                    <ScoreRing pct={s?.score_pct ?? null} band={s?.band} label="Academic" />
                    <div className="flex-1"><b className="block text-sm text-foreground">Academic · {term.label}</b><span className="block text-xs text-muted-foreground">{working}</span></div>
                    {s && <BandPill band={s.band} />}
                </div>
                <div className="grid grid-cols-2 gap-3">
                    {(['formative', 'summative'] as const).map((k) => (
                        <details key={k} className="rounded-lg border border-border p-3">
                            <summary className="cursor-pointer list-none"><b className="block text-2xl font-bold text-foreground">{pct(a[k])}</b><span className="text-xs text-muted-foreground">{keyLabel(k)} · weighs {Math.round(w[k] * 100)}%</span></summary>
                            <EntryList entries={rows().filter((e) => e.kind === k)} />
                        </details>
                    ))}
                </div>
            </section>
            <section aria-label="By subject" className={cn(cardCls, 'p-4 space-y-2')}>
                <h2 className="text-sm font-semibold text-foreground">By subject</h2>
                {a.by_subject.length === 0 ? <p className="text-sm text-muted-foreground">No academic entries yet.</p> : a.by_subject.map((x) => (
                    <details key={x.subject} className="border-t border-border first:border-t-0 py-1.5">
                        <summary className="flex items-center gap-3 text-sm cursor-pointer list-none">
                            <span className="w-32 text-foreground">{x.subject}</span>
                            <span className="flex-1 h-2 rounded-full bg-muted overflow-hidden"><i className="block h-full bg-primary" style={{ width: `${x.pct ?? 0}%` }} /></span>
                            <span className="w-28 text-right text-xs text-muted-foreground tabular-nums">{pct(x.pct)} · {x.entries} entr{x.entries === 1 ? 'y' : 'ies'}</span>
                        </summary>
                        <EntryList entries={rows(x.subject)} />
                    </details>
                ))}
            </section>
        </div>
    );
}

function EntryList({ entries }: { entries: Entry[] }) {
    if (!entries.length) return <p className="text-xs text-muted-foreground mt-2">No entries.</p>;
    return (
        <ul className="mt-2 text-xs text-muted-foreground space-y-0.5">
            {entries.map((e) => <li key={e.id}>{fmtDay(e.observed_on)}{e.subject && ` · ${e.subject}`} · {keyLabel(e.kind)}{e.ratings?.academic && ` · rubric ${e.ratings.academic.join(', ')}`}{e.total ? ` · quiz ${e.points}/${e.total}` : ''} · {e.by}</li>)}
        </ul>
    );
}
