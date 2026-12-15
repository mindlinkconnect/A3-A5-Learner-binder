// #30 A Casa learner's progress, the phone half of the web's CasaProgress (backend binder/casa.ts): each Montessori
// area by lesson stage (lessons mastered of those shown, not a grade), concentration over eight weeks, the next lessons
// to present, and the recent work cycles. Casa has no grade bands. Online only.
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { gql } from '../lib/api';
import { useAccess } from '../lib/access';
import { Btn, ErrorText, LoadError, Loading, s } from '../lib/ui';
import { C, fs } from '../lib/theme';
import { SOCIAL, WorkCycleForm } from './WorkCycleForm';

type Progress = {
    areas: { area: string; stages: Record<string, number>; works: { work: string; stage: string; since: string }[]; next: string[] }[];
    trend: { week_of: string; cycles: number; deep: number; avg_minutes: number | null }[];
    recent: { id: string; social?: string | null; observed_on: string; area: string; work: string; chosen_freely: boolean; concentration: string; minutes: number | null; repetitions: number | null; stage: string; next_lesson: string | null; note: string | null; by: string; mine: boolean }[];
};
const AREA: Record<string, string> = { practical_life: 'Practical life', sensorial: 'Sensorial', language: 'Language', math: 'Math', culture: 'Culture' };
const STAGE: Record<string, string> = { presented: 'Shown', practicing: 'Practice', mastered: 'Mastered' };
const DEPTH: Record<string, string> = { brief: 'brief', sustained: 'some', deep: 'deep' };
const day = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' });

export function CasaProgress({ learnerId, name }: { learnerId: string; name: string }) {
    const can = useAccess('binder');
    const [d, setD] = useState<Progress | null>(null);
    const [open, setOpen] = useState<string | null>(null);
    const [adding, setAdding] = useState(false);
    const [waiting, setWaiting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(() => { gql('query($l:ID!){ binderCasaProgress(learner_id:$l) }', { l: learnerId }).then((r) => { setD(r.binderCasaProgress); setError(null); }).catch((e) => setError(e.message)); }, [learnerId]);
    useFocusEffect(load);
    const remove = (id: string) => gql('mutation($id:ID!){ deleteBinderWorkCycle(id:$id) }', { id }).then(load).catch((e) => setError(e.message));
    if (!d) return error ? <LoadError message={error} what="Casa progress" onRetry={() => { setError(null); load(); }} /> : <Loading />;
    const max = Math.max(1, ...d.trend.map((w) => w.cycles));
    const next = d.areas.flatMap((a) => a.next.map((n) => [a.area, n] as const));
    return (
        <View style={{ gap: 12 }}>
            <ErrorText message={error} />
            <View style={s.card}>
                <Text style={s.h2}>Progress by area</Text>
                {d.areas.map((a, i) => {
                    const total = a.stages.presented + a.stages.practicing + a.stages.mastered;
                    return (
                        <View key={a.area} style={i > 0 && s.sep}>
                            <Pressable onPress={() => setOpen(open === a.area ? null : a.area)} accessibilityRole="button" accessibilityState={{ expanded: open === a.area }}
                                accessibilityLabel={`${AREA[a.area]}: ${a.stages.mastered} mastered of ${total} shown, ${a.stages.practicing} in practice`} style={{ paddingVertical: 8, gap: 5, minHeight: 44 }}>
                                <View style={[s.row, { justifyContent: 'space-between' }]}>
                                    <Text style={s.body}>{AREA[a.area]}</Text>
                                    <Text style={s.mute}>{total ? `${a.stages.mastered} / ${total}` : 'No works yet'} {open === a.area ? '▴' : '▾'}</Text>
                                </View>
                                <View style={{ height: 8, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden', flexDirection: 'row' }}>
                                    {total > 0 && <><View style={{ width: `${(a.stages.mastered / total) * 100}%`, backgroundColor: C.pro }} /><View style={{ width: `${(a.stages.practicing / total) * 100}%`, backgroundColor: C.app }} /></>}
                                </View>
                            </Pressable>
                            {open === a.area && (a.works.length === 0 ? <Text style={[s.mute, { paddingBottom: 8 }]}>No works yet.</Text>
                                : <View style={{ paddingBottom: 8, gap: 2 }}>{a.works.map((w) => <Text key={w.work} style={s.mute}>{w.work} · {STAGE[w.stage]?.toLowerCase()} since {day(w.since)}</Text>)}</View>)}
                        </View>
                    );
                })}
                <Text style={[s.mute, { fontSize: fs(12) }]}><Text style={{ color: C.pro }}>■</Text> mastered  <Text style={{ color: C.app }}>■</Text> in practice  <Text style={{ color: C.line }}>■</Text> shown · lessons mastered of those shown, not a grade</Text>
            </View>
            <View style={s.card} accessibilityLabel="Concentration, last 8 weeks">
                <Text style={s.h2}>Concentration · 8 weeks</Text>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 110 }}>
                    {d.trend.map((w) => (
                        <View key={w.week_of} style={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center', gap: 2 }}
                            accessible accessibilityLabel={`Week of ${day(w.week_of)}: ${w.cycles} work cycles, ${w.deep} deep${w.avg_minutes != null ? `, ${w.avg_minutes} minutes on average` : ''}`}>
                            <Text style={{ fontSize: fs(10), color: C.mute }}>{w.avg_minutes != null ? `${w.avg_minutes}m` : ''}</Text>
                            <View style={{ width: '100%', height: `${(w.cycles / max) * 80}%`, minHeight: 2, backgroundColor: C.line, borderTopLeftRadius: 4, borderTopRightRadius: 4, justifyContent: 'flex-end', overflow: 'hidden' }}>
                                <View style={{ height: w.cycles ? `${(w.deep / w.cycles) * 100}%` : 0, backgroundColor: C.pro }} />
                            </View>
                        </View>
                    ))}
                </View>
                <Text style={[s.mute, { fontSize: fs(12) }]}>Bar: work cycles that week · green: deep concentration · label: average minutes</Text>
            </View>
            <View style={s.card}>
                <Text style={s.h2}>Next lessons to present</Text>
                {next.length === 0 ? <Text style={s.mute}>None noted yet.</Text> : next.map(([a, n]) => <Text key={a + n} style={s.body}>• {n} <Text style={s.mute}>· {AREA[a]}</Text></Text>)}
            </View>
            {adding ? <WorkCycleForm learnerId={learnerId} name={name} saveLabel="Save work cycle" onSaved={(how) => { setAdding(false); setWaiting(how === 'waiting'); load(); }} />
                : can.save('observation') && <Btn title="＋ Log a work cycle" kind="ghost" onPress={() => { setAdding(true); setWaiting(false); }} />}
            {waiting && <Text style={[s.mute, { color: C.app }]}>⏳ Saved on this device. It shows here once it has been sent.</Text>}
            <View style={s.card}>
                <Text style={s.h2}>Work cycles</Text>
                {d.recent.length === 0 ? <Text style={s.mute}>Nothing logged yet.</Text> : d.recent.map((r, i) => (
                    <View key={r.id} style={[{ paddingVertical: 8, gap: 2 }, i > 0 && s.sep]}>
                        <View style={[s.row, { justifyContent: 'space-between' }]}>
                            <Text style={[s.body, { flex: 1 }]}>{day(r.observed_on)} · {r.work} <Text style={s.mute}>· {AREA[r.area]} · {r.by}</Text></Text>
                            {r.mine && can.save('observation') && <Text onPress={() => remove(r.id)} accessibilityRole="button" accessibilityLabel={`Remove ${r.work}`} style={{ color: C.beg, padding: 8 }}>Remove</Text>}
                        </View>
                        <Text style={s.mute}>{[r.chosen_freely ? 'chose it' : 'invited', `${DEPTH[r.concentration] ?? r.concentration} concentration`, r.minutes != null && `${r.minutes} min`, r.repetitions != null && `repeated ${r.repetitions}×`, STAGE[r.stage]?.toLowerCase(), r.social && SOCIAL.find(([k]) => k === r.social)?.[1].toLowerCase(), r.next_lesson && `next: ${r.next_lesson}`].filter(Boolean).join(' · ')}</Text>
                        {r.note ? <Text style={s.body}>{r.note}</Text> : null}
                    </View>
                ))}
            </View>
        </View>
    );
}
