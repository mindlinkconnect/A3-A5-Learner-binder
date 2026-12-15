// #48 My CE modules, read-only on the phone: each module's state, what the supervisor said, and the next classroom
// visit. Working on and submitting a module is on the web. Online only; the teacher's own record (binderCeTeacher).
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { gql } from '../lib/api';
import { LoadError, Loading, s } from '../lib/ui';
import { C, fs } from '../lib/theme';

type Mod = { number: number; title: string; unlocked: boolean; status: string | null; percent: number; decision_note: string | null; decided_by: string | null };
type Ce = { approved: number; total: number; modules: Mod[]; next_observation: { on: string; author: string | null } | null };
const STATE: Record<string, [string, keyof typeof C, keyof typeof C]> = {
    approved: ['Approved', 'pro', 'proBg'], submitted: ['Waiting for approval', 'app', 'appBg'], returned: ['Returned to you', 'beg', 'begBg'], in_progress: ['In progress', 'brand', 'brand2'],
};

export default function MyCe() {
    const [ce, setCe] = useState<Ce | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(() => { setBusy(true); gql('{ binderCeTeacher }').then((d) => { setCe(d.binderCeTeacher); setError(null); }).catch((e) => setError(e.message)).finally(() => setBusy(false)); }, []);
    useFocusEffect(load);
    if (!ce) return <ScrollView contentContainerStyle={s.screen}>{error ? <LoadError message={error} what="your CE modules" onRetry={load} /> : <Loading />}</ScrollView>;
    return (
        <ScrollView contentContainerStyle={s.screen} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}>
            <View style={s.card}>
                <Text style={s.h2}>{ce.approved} of {ce.total} complete</Text>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden' }}><View style={{ width: `${ce.total ? (ce.approved / ce.total) * 100 : 0}%`, height: '100%', backgroundColor: C.brand }} /></View>
                {ce.next_observation && <Text style={s.mute}>Next classroom visit {new Date(ce.next_observation.on).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}{ce.next_observation.author ? ` with ${ce.next_observation.author}` : ''}</Text>}
            </View>
            <View style={s.card}>
                {ce.modules.map((m, i) => {
                    const st = m.status ? STATE[m.status] : null;
                    return (
                        <View key={m.number} style={[{ paddingVertical: 8, gap: 2, opacity: m.unlocked || m.status ? 1 : 0.55 }, i > 0 && s.sep]} accessible
                            accessibilityLabel={`Module ${m.number}, ${m.title}, ${st?.[0] ?? (m.unlocked ? 'not started' : 'locked')}`}>
                            <View style={[s.row, { justifyContent: 'space-between' }]}>
                                <Text style={[s.body, { flex: 1 }]}><Text style={s.mute}>{m.number}. </Text>{m.title}</Text>
                                {st ? <Text style={{ fontSize: fs(11), fontWeight: '700', color: C[st[1]], backgroundColor: C[st[2]], paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' }}>{st[0]}{m.status === 'in_progress' && m.percent ? ` ${m.percent}%` : ''}</Text>
                                    : <Text style={s.mute}>{m.unlocked ? 'Not started' : '🔒'}</Text>}
                            </View>
                            {m.decision_note ? <Text style={s.mute}>“{m.decision_note}”{m.decided_by ? ` · ${m.decided_by}` : ''}</Text> : null}
                        </View>
                    );
                })}
            </View>
            <Text style={[s.mute, { textAlign: 'center' }]}>Work on and submit modules on the web.</Text>
        </ScrollView>
    );
}
