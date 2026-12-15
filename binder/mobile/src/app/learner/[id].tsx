// #3 Learner A³ profile with its tabs (#78 Approach, #79 Mastery, #80 Wellbeing; a Casa learner gets #30 Progress instead): this quarter's three scores with bands, and the observation log. Online only: a learner's
// scores aren't kept on the tablet. The server decides who may open it (their teachers and care team).
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { gql } from '../../lib/api';
import { DIMENSIONS, keyLabel, useRules } from '../../lib/binder';
import { ObservationForm } from '../../components/ObservationForm';
import { Capture } from '../../components/Capture';
import { Portfolio } from '../../components/Portfolio';
import { Btn, Empty, ErrorText, LoadError, Loading, s } from '../../lib/ui';
import { ApproachTab, MasteryTab, type Checkin, type Rules, type Term } from '../../components/LearnerTabs';
import { WellbeingTab } from '../../components/Wellbeing';
import { CasaProgress } from '../../components/CasaProgress';
import { LockedStates } from '../../components/Locked';
import { useAccess } from '../../lib/access';
import { BAND, C, fs } from '../../lib/theme';

type Score = { score_pct: number; band: string; entries: number; criteria_avg?: number[] };
type A3 = { version: number; rules: Rules & { bands: { proficient_min_pct: number; approaching_min_pct: number } }; terms: (Term & { scores: Record<string, Score | undefined> })[] };
type Entry = { id: string; observed_on: string; subject: string | null; kind: string; by: string; mine: boolean; observations: Record<string, string> | null; ratings: Record<string, number[]> | null; points: number | null; total: number | null; note: string | null };

export default function Learner() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { rules } = useRules();
    const can = useAccess('binder');
    const [learner, setLearner] = useState<{ first_name: string; last_name: string; preferred_name: string | null; level_code: string | null; date_of_birth: string | null; enrolled_on: string | null; created_at: string } | null>(null);
    const [a3, setA3] = useState<A3 | null>(null);
    const [log, setLog] = useState<Entry[]>([]);
    const [checkins, setCheckins] = useState<Checkin[]>([]);
    const [tab, setTab] = useState<'strengths' | 'approach' | 'mastery' | 'wellbeing' | 'progress' | 'portfolio'>('strengths');
    const [closed, setClosed] = useState(false);
    const [adding, setAdding] = useState(false);
    const [capturing, setCapturing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [tick, setTick] = useState(0);
    const load = useCallback(async () => {
        setBusy(true); setTick((t) => t + 1);
        try {
            const d = await gql('query($id:ID!){ binderLearner(id:$id) }', { id });
            setLearner(d.binderLearner);
            const r = await gql('query($s:ID!){ binderA3(learner_id:$s) binderObservations(learner_id:$s) }', { s: id }).catch((e) => { if (e.message === 'Learner not found') { setClosed(true); return null; } throw e; });
            if (r) { setA3(r.binderA3); setLog(r.binderObservations); }
            setError(null);
        } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    }, [id]);
    useFocusEffect(useCallback(() => { load(); }, [load]));
    // The learner's own Kid mode check-ins, only once Approach is opened: each read is audited as a wellbeing view.
    const [voiced, setVoiced] = useState(false);
    useEffect(() => {
        if (tab !== 'approach' || voiced) return;  // Casa has no Approach tab, so its check-ins aren't read here
        setVoiced(true);
        gql('query($s:ID!){ binderVoice(learner_id:$s) }', { s: id }).then((v) => setCheckins(v.binderVoice?.checkins ?? [])).catch(() => setCheckins([]));
    }, [tab, voiced, id]);
    const remove = async (entry: string) => { try { await gql('mutation($i:ID!){ deleteBinderObservation(id:$i) }', { i: entry }); load(); } catch (e) { setError((e as Error).message); } };

    if (!learner) return <ScrollView contentContainerStyle={s.screen}>{error ? <LoadError message={error} what="this learner" onRetry={load} /> : <Loading />}</ScrollView>;
    const name = `${learner.preferred_name || learner.first_name} ${learner.last_name}`;
    const current = a3 && ([...a3.terms].reverse().find((t) => t.entries > 0) ?? a3.terms[a3.terms.length - 1]);
    // Casa is kept out of grade bands (as on the web): Progress by Montessori area, Portfolio and Wellbeing instead.
    const casa = learner.level_code === 'CASA';
    const tabs = casa ? ([['progress', 'Progress'], ['portfolio', 'Portfolio'], ['wellbeing', '🔒 Wellbeing']] as const)
        : ([['strengths', 'Strengths'], ['approach', 'Approach'], ['mastery', 'Mastery'], ['wellbeing', '🔒 Wellbeing']] as const);
    const on = tabs.some(([k]) => k === tab) ? tab : tabs[0][0];
    return (
        <ScrollView contentContainerStyle={s.screen} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />} keyboardShouldPersistTaps="handled">
            <Stack.Screen options={{ title: name }} />
            <View style={[s.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
                <Text style={s.h1}>{name}</Text>
                <Btn title="🚩 Log a concern" kind="ghost" onPress={() => router.push({ pathname: '/concern', params: { learner: id, name } })} />
            </View>
            <ErrorText message={error} />
            {!closed && (casa || (a3 && current)) && (
                <View style={{ flexDirection: 'row', backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 3, gap: 3 }} accessibilityRole="tablist">
                    {tabs.map(([k, l]) => (
                        <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on === k }} accessibilityLabel={l}
                            style={{ flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: on === k ? C.brand : 'transparent' }}>
                            <Text style={{ fontSize: fs(13), fontWeight: on === k ? '700' : '500', color: on === k ? C.onBrand : C.mute }}>{l}</Text>
                        </Pressable>
                    ))}
                </View>
            )}
            {/* #23 What's locked for a younger or first-year learner, with the concern path, above Progress or Strengths. */}
            {!closed && (on === 'progress' || on === 'strengths') && <LockedStates learner={learner} learnerId={id} first={learner.preferred_name || learner.first_name} name={name} entries={casa ? null : `${log.length >= 100 ? '100+' : log.length} observation${log.length === 1 ? '' : 's'}`} />}
            {!closed && casa && on === 'progress' ? <CasaProgress learnerId={id} name={name} />
            : !closed && casa && on === 'portfolio' ? <>
                {!can.save('portfolio') ? null : capturing ? <Capture learnerId={id} onDone={() => { setCapturing(false); setTick((t) => t + 1); }} /> : <Btn title="📷 Add to portfolio" kind="ghost" onPress={() => setCapturing(true)} />}
                <Portfolio learnerId={id} reload={tick} />
            </>
            : !closed && (casa || (a3 && current)) && on === 'wellbeing' ? <WellbeingTab learnerId={id} name={name} />
            : !closed && a3 && current && on === 'approach' ? <ApproachTab term={current} rules={a3.rules} log={log} checkins={checkins} />
            : !closed && a3 && current && on === 'mastery' ? <MasteryTab term={current} rules={a3.rules} log={log} />
            : <>
            {closed ? <Text style={s.mute}>A³ scores and observations are open to this learner's teachers and care team.</Text> : !a3 ? <Loading /> : !current ? <Text style={s.mute}>No quarters are set up yet.</Text> : (
                <View style={s.card}>
                    <Text style={s.h2}>A³ · {current.label}{current.theme ? ` · ${current.theme}` : ''}{current.locked ? ' · closed' : ''}{a3.version ? <Text style={s.mute}> · Rules v{a3.version}</Text> : null}</Text>
                    <View style={[s.wrap, { gap: 10 }]}>
                        {DIMENSIONS.map(([dim, label]) => {
                            const sc = current.scores[dim];
                            const b = sc ? BAND[sc.band] : null;
                            return (
                                <View key={dim} style={{ flex: 1, minWidth: 150, borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 12, gap: 4 }}>
                                    <Text style={s.mute}>{label}</Text>
                                    <Text style={{ fontSize: fs(26), fontWeight: '700', color: b?.fg ?? C.mute }}>{sc ? `${Math.round(sc.score_pct)}%` : '—'}</Text>
                                    {sc && b ? <Text style={{ alignSelf: 'flex-start', backgroundColor: b.bg, color: b.fg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, fontSize: fs(12), fontWeight: '600' }}>{b.label}</Text> : <Text style={s.mute}>No entries yet</Text>}
                                    {/* The criteria total behind the %, as the mockup's "13/16" (the averages, rounded to a whole point). */}
                                    {sc?.criteria_avg && <Text style={s.mute}>{Math.round(sc.criteria_avg.reduce((x, y) => x + y, 0))}/{(a3.rules.criteria[dim]?.length ?? 0) * a3.rules.scale_max} on the criteria</Text>}
                                    {sc && <Text style={s.mute}>from {sc.entries} entr{sc.entries === 1 ? 'y' : 'ies'}</Text>}
                                </View>
                            );
                        })}
                    </View>
                    <AttitudeTrend terms={a3.terms} />
                    <Text style={s.mute}>Proficient from {a3.rules.bands.proficient_min_pct}%, Approaching from {a3.rules.bands.approaching_min_pct}%. Scores describe learning this quarter; they never assign a profile.</Text>
                </View>
            )}
            {!closed && learner.level_code !== 'CASA' && (adding && rules
                ? <ObservationForm learnerId={id} name="New observation" rules={rules} saveLabel="Save entry" onSaved={() => { setAdding(false); load(); }} />
                : can.save('observation') && <Btn title="＋ Log observation" kind="ghost" onPress={() => setAdding(true)} />)}
            {!closed && can.save('portfolio') && (capturing ? <Capture learnerId={id} onDone={() => { setCapturing(false); setTick((t) => t + 1); }} /> : <Btn title="📷 Add to portfolio" kind="ghost" onPress={() => setCapturing(true)} />)}
            {!closed && <Portfolio learnerId={id} reload={tick} />}
            {!closed && (
                <View style={s.card}>
                    <Text style={s.h2}>Observation log</Text>
                    {log.length === 0 ? <Empty icon="🌱" title="No observations yet" hint="Start with one observation. It takes about a minute.">
                        {!casa && <Btn title="＋ Log first observation" onPress={() => setAdding(true)} />}
                        <Btn title="▶ Watch the 1-minute guide" kind="ghost" onPress={() => router.push({ pathname: '/help', params: { guide: 'observe' } })} />
                    </Empty> : log.map((e, i) => (
                        <View key={e.id} style={[{ paddingVertical: 8, gap: 2 }, i > 0 && s.sep]}>
                            <View style={[s.row, { justifyContent: 'space-between' }]}>
                                <Text style={s.body}>{e.observed_on.slice(0, 10)}{e.subject ? ` · ${e.subject}` : ''} · {keyLabel(e.kind)} <Text style={s.mute}>· {e.by}</Text></Text>
                                {e.mine && <Text onPress={() => remove(e.id)} accessibilityRole="button" accessibilityLabel="Remove entry" style={{ color: C.beg, padding: 8 }}>Remove</Text>}
                            </View>
                            <Text style={s.mute}>{[...Object.entries(e.observations ?? {}).map(([k, v]) => `${keyLabel(k)}: ${v}`), ...Object.entries(e.ratings ?? {}).map(([d, r]) => `${keyLabel(d)} ${r.join(', ')}`), ...(e.total ? [`Quiz ${e.points} / ${e.total}`] : [])].join(' · ')}</Text>
                            {e.note ? <Text style={s.body}>{e.note}</Text> : null}
                        </View>
                    ))}
                </View>
            )}
            </>}
        </ScrollView>
    );
}

/**
 * #3 Attitude quarter by quarter (the mockup's "Q1 · 88 → Q2 · 69 → Q3 · 56"): how a learner approaches learning can fall
 * while marks stay high, so it gets its own line. A fall of 10 points or more is marked, as on Needs attention.
 */
function AttitudeTrend({ terms }: { terms: A3['terms'] }) {
    const pts = terms.filter((t) => t.scores.attitude).map((t) => ({ q: t.label.match(/Q\d/)?.[0] ?? t.label, pct: Math.round(t.scores.attitude!.score_pct), band: t.scores.attitude!.band }));
    if (pts.length < 2) return null;
    return (
        <View style={{ gap: 6, marginTop: 4 }} accessible accessibilityLabel={`Attitude trend: ${pts.map((p) => `${p.q} ${p.pct}`).join(', ')}`}>
            <Text style={s.h2}>Attitude trend</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: 90 }}>
                {pts.map((p, i) => {
                    const fell = i > 0 && pts[i - 1].pct - p.pct >= 10;
                    return (
                        <View key={p.q + i} style={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center', gap: 3 }}>
                            <Text style={{ fontSize: fs(12), fontWeight: '700', color: BAND[p.band]?.fg ?? C.ink }}>{p.pct}{fell ? ' ↓' : ''}</Text>
                            <View style={{ width: '70%', height: `${Math.max(4, p.pct) * 0.65}%`, borderRadius: 6, backgroundColor: BAND[p.band]?.bg ?? C.line, borderWidth: fell ? 1.5 : 0, borderColor: C.beg }} />
                            <Text style={s.mute}>{p.q}</Text>
                        </View>
                    );
                })}
            </View>
        </View>
    );
}
