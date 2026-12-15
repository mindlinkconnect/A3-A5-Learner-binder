// #112 this week's goals and #41 start Kid mode on this tablet, ported from the web's /binder/kid.
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { gql } from '../lib/api';
import { useAuth } from '../lib/auth';
import { FEELINGS, NEXT_STEPS } from '../lib/kid';
import { Btn, ErrorText, Field, Input, LoadError, Loading, s } from '../lib/ui';
import { C } from '../lib/theme';

type GoalRow = { learner_id: string; name: string; goal: string | null; feeling: string | null; next_step: string | null };
const label = (list: [string, string, string][], k: string | null) => { const x = list.find(([v]) => v === k); return x ? `${x[1]} ${x[2]}` : null; };

export default function KidStart() {
    const { classId, name } = useLocalSearchParams<{ classId: string; name: string }>();
    const { startKid } = useAuth();
    const [rows, setRows] = useState<GoalRow[] | null>(null);
    const [draft, setDraft] = useState<Record<string, string>>({});
    const [pin, setPin] = useState('');
    const [again, setAgain] = useState('');
    const [sure, setSure] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const load = () => gql('query($c:ID!){ binderWeekGoals(class_id:$c) }', { c: classId }).then((d) => setRows(d.binderWeekGoals)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [classId]);
    const saveGoal = async (r: GoalRow) => {
        try { await gql('mutation($l:ID!,$g:String!){ setBinderGoal(learner_id:$l, goal:$g) }', { l: r.learner_id, g: draft[r.learner_id] }); setDraft(({ [r.learner_id]: _, ...rest }) => rest); load(); } catch (e) { setError((e as Error).message); }
    };
    const start = async () => {
        if (!/^\d{4,6}$/.test(pin)) return setError('The PIN must be 4 to 6 digits');
        if (pin !== again) return setError("The two PINs don't match");
        if (!sure) return setSure(true);
        setBusy(true); setError(null);
        try {
            const d = await gql('mutation($c:ID!,$p:String!){ startBinderKidMode(class_id:$c, pin:$p) }', { c: classId, p: pin });
            await startKid(d.startBinderKidMode.token);
        } catch (e) { setError((e as Error).message); setBusy(false); }
    };
    const endAll = async () => {
        try { const d = await gql('mutation($c:ID!){ endBinderKidModes(class_id:$c) }', { c: classId }); setNote(`Ended on ${d.endBinderKidModes} tablet${d.endBinderKidModes === 1 ? '' : 's'}.`); } catch (e) { setError((e as Error).message); }
    };
    return (
        <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
            <Text style={s.h1}>Kid mode · {name}</Text>
            <ErrorText message={rows ? error : null} />
            <View style={s.card}>
                <Text style={s.h2}>Goals this week</Text>
                <Text style={s.mute}>Set each goal with the learner, in their words ("I will read one page by myself"). They rate it in Kid mode; it counts as their own voice, not a score.</Text>
                {!rows ? (error ? <LoadError message={error} what="this week's goals" onRetry={() => { setError(null); load(); }} /> : <Loading />) : rows.length === 0 ? <Text style={s.mute}>This class has no learners yet.</Text> : rows.map((r, i) => (
                    <View key={r.learner_id} style={[{ paddingVertical: 8, gap: 6 }, i > 0 && s.sep]}>
                        <Text style={s.body}>{r.name}</Text>
                        <View style={s.row}>
                            <Input style={{ flex: 1 }} value={draft[r.learner_id] ?? r.goal ?? ''} maxLength={200} placeholder="No goal yet" accessibilityLabel={`Goal for ${r.name}`} onChangeText={(v) => setDraft({ ...draft, [r.learner_id]: v })} />
                            {draft[r.learner_id]?.trim() ? <Btn title="Save" kind="ghost" onPress={() => saveGoal(r)} /> : null}
                        </View>
                        {r.feeling && <Text style={s.mute}>They said: {label(FEELINGS, r.feeling)} · next: {label(NEXT_STEPS, r.next_step)}</Text>}
                    </View>
                ))}
            </View>
            <View style={s.card}>
                <Text style={s.h2}>Start Kid mode on this tablet</Text>
                <Text style={s.mute}>Learners see only first names and last initials. Nothing they enter is shown back as a score. A "talk to a grown-up" goes privately to their counselor, or to you. The tablet returns to the names after a minute idle.</Text>
                <View style={s.row}>
                    <View style={{ flex: 1 }}><Field label="PIN to leave (4–6 digits)"><Input secureTextEntry keyboardType="number-pad" maxLength={6} value={pin} onChangeText={(v) => { setPin(v.replace(/\D/g, '')); setSure(false); }} accessibilityLabel="PIN" /></Field></View>
                    <View style={{ flex: 1 }}><Field label="PIN again"><Input secureTextEntry keyboardType="number-pad" maxLength={6} value={again} onChangeText={(v) => { setAgain(v.replace(/\D/g, '')); setSure(false); }} accessibilityLabel="PIN again" /></Field></View>
                </View>
                {sure && <Text style={[s.body, { backgroundColor: C.appBg, padding: 10, borderRadius: 10 }]}>You'll be signed out of this tablet. Anything waiting to send stays and sends after you sign in again. Tap again to start.</Text>}
                <Btn title={sure ? 'Yes, start Kid mode' : 'Start Kid mode'} onPress={start} busy={busy} />
                <Btn title="End Kid mode on all of this class's tablets" kind="ghost" onPress={endAll} />
                {note && <Text style={{ color: C.pro }}>{note}</Text>}
            </View>
        </ScrollView>
    );
}
