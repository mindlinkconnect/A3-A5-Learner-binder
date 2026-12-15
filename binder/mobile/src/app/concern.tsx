// #70 Log a concern and #71 sent (with "Add more information": appended, never an edit): the same mutations as the web. It always sends at once (never a draft, never
// queued): with no connection the teacher is told to call the guidance office.
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { gql, mine } from '../lib/api';
import { kv } from '../lib/storage';
import { Btn, Chip, ErrorText, Field, Input, s } from '../lib/ui';
import { C } from '../lib/theme';

const ROLE: Record<string, string> = { counselor: 'Guidance counselor', safeguarding_lead: 'Safeguarding lead', backup_lead: 'Backup safeguarding lead', administrator: 'Administrator' };
const PLACES = ['Classroom', 'Playground', 'Canteen', 'Hallway', 'Online', 'Arrival or pick-up', 'Other'];
type Sent = { id: string; reference: string; flag: string | null; sent_at: string; recipients: { name: string; role: string; seen_at: string | null }[] };

export default function Concern() {
    const p = useLocalSearchParams<{ learner?: string; name?: string }>();
    const [learners, setLearners] = useState<[string, string][]>(p.learner ? [[p.learner, p.name ?? '']] : []);
    const [who, setWho] = useState(p.learner ?? '');
    const [danger, setDanger] = useState<boolean | null>(null);
    const [what, setWhat] = useState('');
    const [words, setWords] = useState('');
    const [place, setPlace] = useState('Classroom');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState<Sent | null>(null);
    // #71 What the sender added after sending, this visit. The server keeps each addition sealed and tells the recipients.
    const [adding, setAdding] = useState(false);
    const [more, setMore] = useState('');
    const [added, setAdded] = useState<{ text: string; at: string }[]>([]);
    useEffect(() => {
        if (!p.learner) kv.get<{ classes: { learners: { learner_id: string; name: string }[] }[] }>(mine('home'))
            .then((h) => setLearners([...new Map(h?.classes.flatMap((c) => c.learners.map((l) => [l.learner_id, l.name] as [string, string])) ?? []).entries()]));
    }, [p.learner]);
    const send = async () => {
        if (!who || !what.trim() || danger === null) return setError('Answer the first question, pick the learner and say what you saw or heard.');
        setBusy(true); setError(null);
        try {
            setSent((await gql('mutation($i:JSON!){ logBinderConcern(input:$i) }', { i: { learner_id: who, in_danger: danger, what: what.trim(), child_words: words.trim() || null, happened_at: new Date().toISOString(), place } })).logBinderConcern);
        } catch (e) {
            const m = (e as Error).message;
            setError(m.startsWith("Can't reach") ? "This tablet is offline, so the concern wasn't sent. Call the guidance office now, then log it when you're back online." : m);
        } finally { setBusy(false); }
    };
    const addMore = async () => {
        if (!more.trim()) return;
        setBusy(true); setError(null);
        try {
            await gql('mutation($id:ID!,$t:String!){ addToBinderConcern(id:$id, text:$t) }', { id: sent!.id, t: more.trim() });
            setAdded((a) => [...a, { text: more.trim(), at: new Date().toISOString() }]); setMore(''); setAdding(false);
        } catch (e) {
            const m = (e as Error).message;
            setError(m.startsWith("Can't reach") ? "This tablet is offline, so it wasn't added. If it can't wait, call the guidance office now." : m);
        } finally { setBusy(false); }
    };
    if (sent) return (
        <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
            <View style={s.card}>
                <Text style={s.h2}>✓ Concern sent</Text>
                <Text style={s.mute}>Reference {sent.reference} · {new Date(sent.sent_at).toLocaleString()}{sent.flag ? ` · safety flag ${sent.flag} raised` : ''}</Text>
                {sent.recipients.map((r) => <View key={r.name + r.role} style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.body}>{r.name} <Text style={s.mute}>· {ROLE[r.role] ?? r.role}</Text></Text><Text style={{ color: r.seen_at ? C.pro : C.mute }}>{r.seen_at ? 'Seen' : 'Notified'}</Text></View>)}
                <Text style={[s.h2, { marginTop: 4 }]}>What happens next</Text>
                <Text style={s.mute}>The counselor reviews it today and may ask you a question. You won't see the full record, but you'll get any strategies for class.</Text>
            </View>
            {added.length > 0 && (
                <View style={s.card}>
                    <Text style={s.h2}>Added since</Text>
                    {added.map((a, i) => <Text key={i} style={[s.body, i > 0 && s.sep, { paddingTop: i > 0 ? 6 : 0 }]}>{a.text} <Text style={s.mute}>· {new Date(a.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text></Text>)}
                </View>
            )}
            <ErrorText message={error} />
            {adding ? (
                <View style={s.card}>
                    <Field label="More information"><Input value={more} onChangeText={setMore} multiline maxLength={3000} autoFocus placeholder="Something else you saw or heard, or that you remembered" /></Field>
                    <Text style={s.mute}>It's added to the concern and the people above are told. What you sent can't be edited or deleted.</Text>
                    <View style={s.row}><Btn title="Add to the concern" busy={busy} disabled={!more.trim()} onPress={addMore} /><Btn title="Cancel" kind="ghost" onPress={() => { setAdding(false); setMore(''); }} /></View>
                </View>
            ) : <Btn title="＋ Add more information" kind="ghost" onPress={() => setAdding(true)} />}
            <Btn title="Done" onPress={() => router.back()} />
        </ScrollView>
    );
    return (
        <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
            <Text style={s.mute}>Goes at once to Guidance and the safeguarding lead. It is never saved as a draft.</Text>
            <View style={[s.card, { backgroundColor: C.begBg, borderColor: C.beg }]}>
                <Text style={s.h2}>Is a child in danger right now?</Text>
                <View style={s.row}><Chip label="Yes" on={danger === true} onPress={() => setDanger(true)} /><Chip label="No" on={danger === false} onPress={() => setDanger(false)} /></View>
                {danger && <Text style={{ color: C.beg }}>📞 Call the guidance office first, then log it here. It raises a safety flag that must be answered within the hour.</Text>}
            </View>
            {!p.learner && <Field label="Learner *"><View style={s.wrap}>{learners.map(([k, l]) => <Chip key={k} label={l} on={who === k} onPress={() => setWho(k)} />)}</View></Field>}
            {p.learner && <Text style={s.h2}>{p.name}</Text>}
            <Field label="What did you see or hear? *"><Input multiline maxLength={5000} value={what} onChangeText={setWhat} accessibilityLabel="What did you see or hear?" /></Field>
            <Field label="If the child told you something, their exact words"><Input multiline maxLength={2000} value={words} onChangeText={setWords} placeholder="“…”" /></Field>
            <Field label="Where"><View style={s.wrap}>{PLACES.map((x) => <Chip key={x} label={x} on={place === x} onPress={() => setPlace(x)} />)}</View></Field>
            <Text style={s.mute}>Don't question the child further or promise to keep it secret. The counselor takes it from here.</Text>
            <ErrorText message={error} />
            <Btn title="Send now" kind="danger" onPress={send} busy={busy} />
        </ScrollView>
    );
}
