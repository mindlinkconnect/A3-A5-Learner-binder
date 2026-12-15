// A learner's Wellbeing tab (mockup #80, #115), the phone half of the web's Guidance.tsx; backend guidance.ts.
// Teachers see classroom strategies and the check-in timing, never results or notes. Sending strategies and planning
// check-ins (#84, #85) stay on the web.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { gql } from '../lib/api';
import { Btn, ErrorText, Input, LoadError, Loading, s } from '../lib/ui';
import { C, fs } from '../lib/theme';

type W = { counselor: boolean; strategies: { items: string[]; note: string | null; from: string; at: string } | null; plan: { frequency: string; weekday: number | null; time: string; ends_on: string; format?: string } | null };
type Msg = { id: string; body: string; by: string; mine: boolean; at: string; read_by?: string[] };
const DAYS = ['', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays'];
const FORMATS: Record<string, string> = { drawing: 'Drawing together', walk_talk: 'Walk & talk', lunch_bunch: 'Lunch bunch', feelings_cards: 'Feelings cards' };
const day = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' });
const planText = (p: NonNullable<W['plan']>) => `${p.frequency === 'daily' ? 'Daily' : `${p.frequency === 'weekly' ? 'Weekly' : 'Every 2 weeks'} · ${DAYS[p.weekday ?? 0]}`} at ${p.time}, until ${day(p.ends_on)}`;

export function WellbeingTab({ learnerId, name }: { learnerId: string; name: string }) {
    const [w, setW] = useState<W | null>(null);
    const [rows, setRows] = useState<Msg[]>([]);
    const [body, setBody] = useState('');
    const [warn, setWarn] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const loadThread = () => gql('query($l:ID!){ binderGuidanceThread(learner_id:$l) }', { l: learnerId }).then((d) => setRows(d.binderGuidanceThread ?? [])).catch((e) => setError(e.message));
    const [tries, setTries] = useState(0);
    useEffect(() => {
        gql('query($l:ID!){ binderWellbeing(learner_id:$l) }', { l: learnerId }).then((d) => setW(d.binderWellbeing)).catch((e) => setError(e.message));
        loadThread();
    }, [learnerId, tries]);
    const post = async (notAConcern = false) => {
        setBusy(true);
        try {
            const r = (await gql('mutation($l:ID!,$b:String!,$n:Boolean){ askBinderGuidance(learner_id:$l, body:$b, not_a_concern:$n) }', { l: learnerId, b: body, n: notAConcern })).askBinderGuidance;
            if (r.concern) setWarn(true);
            else { setBody(''); setWarn(false); setError(null); await loadThread(); }
        } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    if (!w) return error ? <LoadError message={error} what="wellbeing" onRetry={() => { setError(null); setTries((n) => n + 1); }} /> : <Loading />;
    return (
        <View style={{ gap: 12 }}>
            {!w.counselor && <Text style={s.mute}>🔒 You see classroom strategies only. Results and notes stay with Guidance.</Text>}
            <View style={s.card} accessibilityLabel="Classroom strategies">
                <Text style={s.h2}>Classroom strategies</Text>
                {w.strategies ? (
                    <>
                        <Text style={s.mute}>From {w.strategies.from} · {day(w.strategies.at)}</Text>
                        {w.strategies.items.map((x) => <Text key={x} style={s.body}>• {x}</Text>)}
                        {w.strategies.note && <Text style={s.mute}>{w.strategies.note}</Text>}
                    </>
                ) : <Text style={s.mute}>None yet.</Text>}
            </View>
            <View style={s.card} accessibilityLabel="Check-in plan">
                <Text style={s.h2}>Check-in plan</Text>
                {w.plan ? <Text style={s.body}>With Guidance · {planText(w.plan)}{w.plan.format ? ` · ${FORMATS[w.plan.format] ?? w.plan.format}` : ''}</Text> : <Text style={s.mute}>No check-ins planned.</Text>}
                {!w.counselor && w.plan && <Text style={s.mute}>So they aren't marked absent at that time.</Text>}
                {w.counselor && <Text style={s.mute}>Send strategies and plan check-ins on the web.</Text>}
            </View>
            <View style={s.card} accessibilityLabel="Ask Guidance">
                <Text style={s.h2}>💬 Ask Guidance</Text>
                <Text style={s.mute}>For planning questions. If a child tells you something or you're worried, use Log a concern instead.</Text>
                <ErrorText message={error} />
                {rows.map((m) => (
                    <View key={m.id} style={{ alignSelf: m.mine ? 'flex-end' : 'flex-start', maxWidth: '85%', backgroundColor: m.mine ? C.brand2 : C.bg, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                        <Text style={s.body}>{m.body}</Text>
                        <Text style={[s.mute, { fontSize: fs(11) }]}>{m.by} · {new Date(m.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{m.read_by?.length ? ` · read by ${m.read_by.join(', ')}` : ''}</Text>
                    </View>
                ))}
                {warn && (
                    <View style={{ backgroundColor: C.begBg, borderRadius: 10, padding: 10, gap: 8 }}>
                        <Text style={s.body}>This sounds like a concern. Concerns go through the concern form, so the counselor and the safeguarding lead get it at once.</Text>
                        <View style={[s.row, { flexWrap: 'wrap' }]}>
                            <Btn title="🚩 Log a concern" onPress={() => router.push({ pathname: '/concern', params: { learner: learnerId, name } })} />
                            <Btn title="It's only a planning question" kind="ghost" busy={busy} onPress={() => post(true)} />
                        </View>
                    </View>
                )}
                <Input accessibilityLabel="Write a question" placeholder="Write a question…" value={body} maxLength={2000} multiline onChangeText={(t) => { setBody(t); setWarn(false); }} />
                <Btn title="Send" busy={busy} disabled={!body.trim()} onPress={() => post()} />
            </View>
        </View>
    );
}
