// #87 Lesson detail: one lesson's standards, the model-group-alone steps, materials and differentiation, with a button to
// log evidence while it happens. Read-only on the phone (planning is on the web). Online only; the server lets only the
// class's staff open it. Same binderLesson query as the web's planner.
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { gql } from '../../lib/api';
import { Btn, LoadError, Loading, s } from '../../lib/ui';
import { C, fs } from '../../lib/theme';

type Lesson = {
    id: string; class_id: string; class_name: string; on_date: string; title: string; approach: string; kind: string; minutes: number | null;
    standards: string[]; standard_details: { code: string; statement: string }[]; steps: { model: string | null; group: string | null; alone: string | null } | null;
    materials: string | null; extension: string | null; support: string | null; extension_learners?: { learner_id: string; name: string }[];
};
const STEPS = [['model', 'Model', 'teacher shows'], ['group', 'Group', 'learners together'], ['alone', 'Alone', 'each learner']] as const;
const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
const pill = { fontSize: fs(11), fontWeight: '700' as const, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' as const };

export default function LessonDetail() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const [l, setL] = useState<Lesson | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(() => {
        setBusy(true);
        gql('query($id:ID!){ binderLesson(id:$id) }', { id }).then((d) => { setL(d.binderLesson); setError(null); }).catch((e) => setError(e.message)).finally(() => setBusy(false));
    }, [id]);
    useFocusEffect(load);
    if (!l) return error ? <View style={s.screen}><LoadError message={error} what="this lesson" onRetry={load} /></View> : <Loading />;
    const day = new Date(l.on_date.slice(0, 10) + 'T00:00:00').toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
    const steps = STEPS.filter(([k]) => l.steps?.[k]);
    return (
        <ScrollView contentContainerStyle={s.screen} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}>
            <Stack.Screen options={{ title: 'Lesson' }} />
            <View style={{ gap: 4 }}>
                <Text style={s.mute}>{l.class_name} · {day}</Text>
                <Text style={s.h1}>{l.title}</Text>
                <View style={s.wrap}>
                    <Text style={[pill, { color: C.brand, backgroundColor: C.brand2 }]}>{cap(l.approach)}</Text>
                    {l.kind === 'summative' && <Text style={[pill, { color: C.app, backgroundColor: C.appBg }]}>Summative</Text>}
                    {l.minutes ? <Text style={[pill, { color: C.mute, backgroundColor: C.line }]}>{l.minutes} min</Text> : null}
                    {l.standards.map((c) => <Text key={c} style={[pill, { color: C.ink, backgroundColor: C.line }]}>{c}</Text>)}
                </View>
            </View>
            <View style={s.card}>
                <Text style={s.h2}>Steps</Text>
                {steps.length === 0 ? <Text style={s.mute}>No steps written yet. Add them on the web.</Text> : steps.map(([k, label, who], i) => (
                    <View key={k} style={[s.row, { alignItems: 'flex-start', paddingVertical: 6 }, i > 0 && s.sep]}>
                        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.brand2, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.brand, fontWeight: '700' }}>{i + 1}</Text></View>
                        <Text style={[s.body, { flex: 1 }]}><Text style={{ fontWeight: '700' }}>{label}</Text> <Text style={s.mute}>· {who}</Text>{'\n'}{l.steps![k]}</Text>
                    </View>
                ))}
            </View>
            {l.materials ? <View style={s.card}><Text style={s.h2}>Materials</Text><Text style={s.body}>{l.materials}</Text></View> : null}
            {(l.extension || l.support) && (
                <View style={s.card}>
                    <Text style={s.h2}>Differentiation</Text>
                    {l.extension ? <Text style={s.body}><Text style={{ fontWeight: '700' }}>Extension{l.extension_learners?.length ? ` · ${l.extension_learners.length} learner${l.extension_learners.length === 1 ? '' : 's'}` : ''} · </Text>{l.extension}</Text> : null}
                    {l.extension_learners?.length ? <Text style={s.mute}>{l.extension_learners.map((x) => x.name).join(', ')}</Text> : null}
                    {l.support ? <Text style={[s.body, l.extension ? s.sep : null, l.extension ? { paddingTop: 6 } : null]}><Text style={{ fontWeight: '700' }}>Support · </Text>{l.support}</Text> : null}
                </View>
            )}
            {l.standard_details.length > 0 && (
                <View style={s.card}>
                    <Text style={s.h2}>Standards</Text>
                    {l.standard_details.map((x) => <Text key={x.code} style={s.body}><Text style={{ fontWeight: '700' }}>{x.code}</Text> <Text style={s.mute}>{x.statement}</Text></Text>)}
                </View>
            )}
            <Btn title="＋ Log during this lesson" onPress={() => router.push(`/log/${l.class_id}`)} />
            <Text style={[s.mute, { textAlign: 'center' }]}>Edit lessons on the web.</Text>
        </ScrollView>
    );
}
