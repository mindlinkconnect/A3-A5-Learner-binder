// A learner's Approach and Mastery tabs (mockup #78, #79), ported from the web's LearnerTabs.tsx with the same data.
// Approach: attitude's four criteria, the entries behind them and the learner's own check-ins, evidence, not a label.
// Mastery: formative and summative apart with the weighting worked out, then each subject; tapping a figure opens the
// entries behind it.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { keyLabel } from '../lib/binder';
import { LEARNING, MOODS } from '../lib/kid';
import { s } from '../lib/ui';
import { BAND, C, fs } from '../lib/theme';

export type Score = { score_pct: number; band: string; entries: number; criteria_avg?: number[] | null };
export type Term = {
    label: string; theme: string | null; locked: boolean; entries: number; starts_on: string; ends_on: string; scores: Record<string, Score | undefined>;
    academic?: { formative: number | null; summative: number | null; by_subject: { subject: string; pct: number | null; entries: number }[] };
};
export type Rules = { criteria: Record<string, string[]>; scale_max: number; academic_weights?: { formative: number; summative: number } };
export type Entry = { id: string; observed_on: string; subject: string | null; kind: string; by: string; observations: Record<string, string> | null; ratings: Record<string, number[]> | null; points: number | null; total: number | null; note: string | null };
export type Checkin = { id: string; mood: string; learning: string | null; created_at: string };

const pct = (n: number | null | undefined) => (n == null ? '—' : `${Math.round(n * 10) / 10}%`);
const day = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' });
/** Only the entries dated inside the quarter on screen, so the figures and the entries behind them agree. */
export const inTerm = (log: Entry[], t: Term) => log.filter((e) => e.observed_on.slice(0, 10) >= t.starts_on.slice(0, 10) && e.observed_on.slice(0, 10) <= t.ends_on.slice(0, 10));

/** The score and band at the top of each tab (the mockup's "Attitude 56%"). */
function Head({ label, sc, sub }: { label: string; sc: Score | undefined; sub: string }) {
    const b = sc ? BAND[sc.band] : null;
    return (
        <View style={[s.row, { alignItems: 'flex-start' }]}>
            <View style={{ flex: 1, gap: 2 }}><Text style={s.h2}>{label}</Text><Text style={s.mute}>{sub}</Text></View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Text style={{ fontSize: fs(24), fontWeight: '800', color: b?.fg ?? C.mute }}>{sc ? `${Math.round(sc.score_pct)}%` : '—'}</Text>
                {b && <Text style={{ fontSize: fs(11), fontWeight: '700', color: b.fg, backgroundColor: b.bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' }}>{b.label}</Text>}
            </View>
        </View>
    );
}

export function ApproachTab({ term, rules, log, checkins }: { term: Term; rules: Rules; log: Entry[]; checkins: Checkin[] }) {
    const sc = term.scores.attitude, max = rules.scale_max, criteria = rules.criteria.attitude ?? [];
    const entries = inTerm(log, term);
    const rated = entries.filter((e) => Array.isArray(e.ratings?.attitude));
    const notes = entries.filter((e) => e.note || (e.observations && Object.keys(e.observations).length));
    const total = sc?.criteria_avg ? Math.round(sc.criteria_avg.reduce((a, b) => a + b, 0) * 10) / 10 : null;
    return (
        <View style={{ gap: 12 }}>
            <View style={s.card}>
                <Head label={`Attitude · ${term.label}`} sc={sc} sub={`How they approach learning: four criteria, rated 1–${max}`} />
                {/* Each criterion as the mockup's 1–4 boxes: the average, rounded, is filled. */}
                {criteria.map((c, i) => {
                    const avg = sc?.criteria_avg?.[i] ?? null, on = avg == null ? 0 : Math.round(avg);
                    return (
                        <View key={c} style={[s.row, { justifyContent: 'space-between', paddingVertical: 4 }]} accessible accessibilityLabel={`${c}: ${avg ?? 'no rating'} of ${max}`}>
                            <Text style={[s.body, { flex: 1 }]}>{c}</Text>
                            <View style={[s.row, { gap: 4 }]}>
                                {Array.from({ length: max }, (_, k) => k + 1).map((n) => (
                                    <View key={n} style={{ width: 26, height: 26, borderRadius: 7, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: n === on ? C.brand : C.line, backgroundColor: n === on ? C.brand : C.card }}>
                                        <Text style={{ fontSize: fs(11), fontWeight: '600', color: n === on ? C.onBrand : C.mute }}>{n}</Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    );
                })}
                <Text style={s.mute}>{sc ? `${total ?? '—'} of ${criteria.length * max} · from ${sc.entries} entr${sc.entries === 1 ? 'y' : 'ies'} this quarter` : 'No attitude ratings yet this quarter.'}</Text>
            </View>
            <View style={s.card}>
                <Text style={s.h2}>Evidence</Text>
                {rated.length === 0 && notes.length === 0 ? <Text style={s.mute}>No entries yet this quarter.</Text> : (
                    <>
                        {rated.map((e, i) => (
                            <View key={e.id} style={[{ paddingVertical: 6, gap: 2 }, i > 0 && s.sep]}>
                                <Text style={s.body}>{day(e.observed_on)}{e.subject ? ` · ${e.subject}` : ''} <Text style={s.mute}>· {e.by}</Text></Text>
                                <Text style={s.mute}>{criteria.map((c, k) => `${c} ${e.ratings!.attitude[k] ?? '—'}`).join(' · ')}</Text>
                            </View>
                        ))}
                        {notes.slice(0, 6).map((e) => (
                            <Text key={`n${e.id}`} style={s.body}>📝 {e.note ? `"${e.note}"` : Object.entries(e.observations!).map(([k, v]) => `${keyLabel(k)}: ${v.toLowerCase()}`).join(' · ')} <Text style={s.mute}>· {day(e.observed_on)}</Text></Text>
                        ))}
                    </>
                )}
            </View>
            <View style={s.card}>
                <Text style={s.h2}>In their own words</Text>
                <Text style={s.mute}>Kid mode check-ins, last 8 weeks. Evidence for attitude, never a score.</Text>
                {checkins.length === 0 ? <Text style={s.mute}>No check-ins yet.</Text> : (
                    <View style={s.wrap}>
                        {[...checkins].reverse().map((c) => {
                            const m = MOODS.find(([k]) => k === c.mood), l = LEARNING.find(([k]) => k === c.learning);
                            return (
                                <View key={c.id} style={{ alignItems: 'center', borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 }} accessible accessibilityLabel={`${m?.[2] ?? c.mood}${l ? `, ${l[2]}` : ''}, ${new Date(c.created_at).toLocaleDateString()}`}>
                                    <Text style={{ fontSize: fs(20) }}>{m?.[1] ?? '🙂'}{l ? ` ${l[1]}` : ''}</Text>
                                    <Text style={[s.mute, { fontSize: fs(11) }]}>{new Date(c.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</Text>
                                </View>
                            );
                        })}
                    </View>
                )}
            </View>
        </View>
    );
}

export function MasteryTab({ term, rules, log }: { term: Term; rules: Rules; log: Entry[] }) {
    const [open, setOpen] = useState<string | null>(null);
    const w = rules.academic_weights ?? { formative: 0.4, summative: 0.6 }, a = term.academic, sc = term.scores.academic;
    const academic = inTerm(log, term).filter((e) => Array.isArray(e.ratings?.academic) || e.total);
    if (!a) return <View style={s.card}><Text style={s.mute}>Update the server to see mastery.</Text></View>;
    const working = a.formative != null && a.summative != null
        ? `${w.formative} × ${pct(a.formative)} + ${w.summative} × ${pct(a.summative)} = ${pct(sc?.score_pct)}`
        : a.formative != null || a.summative != null ? `Only ${a.formative != null ? 'formative' : 'summative'} entries so far, so academic is ${pct(a.formative ?? a.summative)}` : 'No academic entries yet';
    const toggle = (k: string) => setOpen(open === k ? null : k);
    return (
        <View style={{ gap: 12 }}>
            <View style={s.card}>
                <Head label={`Academic · ${term.label}`} sc={sc} sub="Formative and summative, weighted" />
                {(['formative', 'summative'] as const).map((k) => (
                    <View key={k}>
                        <Pressable onPress={() => toggle(k)} accessibilityRole="button" accessibilityState={{ expanded: open === k }} accessibilityLabel={`${keyLabel(k)}, weighs ${Math.round(w[k] * 100)}%, ${pct(a[k])}`}
                            style={[s.row, { justifyContent: 'space-between', paddingVertical: 8, minHeight: 44 }, k === 'summative' && s.sep]}>
                            <Text style={s.body}>{keyLabel(k)} <Text style={s.mute}>· {Math.round(w[k] * 100)}%</Text></Text>
                            <Text style={[s.h2, { fontSize: fs(18) }]}>{pct(a[k])} <Text style={s.mute}>{open === k ? '▴' : '▾'}</Text></Text>
                        </Pressable>
                        {open === k && <EntryList entries={academic.filter((e) => e.kind === k)} />}
                    </View>
                ))}
                <Text style={{ fontSize: fs(13), color: C.ink, backgroundColor: C.brand2, padding: 10, borderRadius: 10, overflow: 'hidden' }}>{working}{sc ? ` · ${BAND[sc.band]?.label ?? sc.band}` : ''}</Text>
            </View>
            <View style={s.card}>
                <Text style={s.h2}>By subject</Text>
                {a.by_subject.length === 0 ? <Text style={s.mute}>No academic entries yet.</Text> : a.by_subject.map((x, i) => (
                    <View key={x.subject}>
                        <Pressable onPress={() => toggle(`s:${x.subject}`)} accessibilityRole="button" accessibilityState={{ expanded: open === `s:${x.subject}` }} accessibilityLabel={`${x.subject}, ${pct(x.pct)}, ${x.entries} entries`}
                            style={[{ paddingVertical: 8, gap: 4, minHeight: 44 }, i > 0 && s.sep]}>
                            <View style={[s.row, { justifyContent: 'space-between' }]}>
                                <Text style={s.body}>{x.subject}</Text>
                                <Text style={s.mute}>{pct(x.pct)} · {x.entries} entr{x.entries === 1 ? 'y' : 'ies'} {open === `s:${x.subject}` ? '▴' : '▾'}</Text>
                            </View>
                            <View style={{ height: 6, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden' }}><View style={{ width: `${x.pct ?? 0}%`, height: '100%', backgroundColor: C.brand }} /></View>
                        </Pressable>
                        {open === `s:${x.subject}` && <EntryList entries={academic.filter((e) => (e.subject ?? 'Other') === x.subject)} />}
                    </View>
                ))}
            </View>
        </View>
    );
}

function EntryList({ entries }: { entries: Entry[] }) {
    if (!entries.length) return <Text style={[s.mute, { paddingBottom: 8 }]}>No entries.</Text>;
    return (
        <View style={{ gap: 2, paddingBottom: 8 }}>
            {entries.map((e) => <Text key={e.id} style={s.mute}>{day(e.observed_on)}{e.subject ? ` · ${e.subject}` : ''} · {keyLabel(e.kind)}{e.ratings?.academic ? ` · rubric ${e.ratings.academic.join('·')}` : ''}{e.total ? ` · quiz ${e.points}/${e.total}` : ''} · {e.by}</Text>)}
        </View>
    );
}
