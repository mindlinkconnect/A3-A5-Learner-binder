// #42 Privacy & my data, for staff: ask for a copy, a correction or a deletion of your own data, and follow each request
// to the end (the school's data protection officer answers within 15 working days). Sending asks for your password
// again. The same requests as the family app's, about yourself rather than a child. Online only.
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { gql } from '../lib/api';
import { useStepUp } from '../components/family';
import { Btn, Chip, Empty, ErrorText, Field, Input, LoadError, Loading, s } from '../lib/ui';
import { C, fs } from '../lib/theme';

type Kind = 'copy' | 'correction' | 'deletion';
type Req = { id: string; kind: Kind; status: string; created_at: string; due_on: string; messages: { from: string; text: string; at: string }[] };
const KIND: Record<Kind, [string, string]> = { copy: ['📥', 'A copy of my data'], correction: ['✏️', 'A correction'], deletion: ['🗑', 'A deletion'] };
const STATUS: Record<string, [string, keyof typeof C]> = { received: ['Received', 'mute'], preparing: ['Being prepared', 'app'], ready: ['Ready', 'pro'], done: ['Done', 'pro'], refused: ['Refused', 'beg'], cancelled: ['Cancelled', 'mute'] };
const COPY_PARTS = ['Profile and account', 'Sign-in history', 'Observations and notes I wrote', 'CE modules and coaching notes'];
const DELETE_PARTS = ['Profile photo and display name', 'Sign-in history', 'Notification history'];
const day = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

export default function MyPrivacy() {
    const step = useStepUp();
    const [rows, setRows] = useState<Req[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [kind, setKind] = useState<Kind | null>(null);
    const [parts, setParts] = useState<string[]>([]);
    const [format, setFormat] = useState<'pdf' | 'zip'>('pdf');
    const [f, setF] = useState({ record: '', wrong: '', correct: '', note: '' });
    const [sent, setSent] = useState<string | null>(null);
    const load = useCallback(() => { gql('{ binderMyDataRequests }').then((d) => { setRows(d.binderMyDataRequests); setError(null); }).catch((e) => setError(e.message)); }, []);
    useFocusEffect(load);
    const toggle = (p: string) => setParts((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]));
    const open = (k: Kind) => { setKind(k); setParts(k === 'copy' ? [...COPY_PARTS] : []); setF({ record: '', wrong: '', correct: '', note: '' }); setSent(null); setError(null); };
    const send = async () => {
        if (!kind) return;
        setBusy(true); setError(null);
        const input = kind === 'copy' ? { kind, include: parts, format } : kind === 'correction' ? { kind, record: f.record, wrong: f.wrong, correct: f.correct || null } : { kind, items: parts, note: f.note || null };
        try {
            const r = (await step.run(() => gql('mutation($i:JSON!){ requestMyData(input:$i) }', { i: input }))).requestMyData;
            setSent(`Sent. The data protection officer answers by ${day(r.due_on)}.`); setKind(null); load();
        } catch (e) { if ((e as Error).message !== 'Cancelled') setError((e as Error).message); } finally { setBusy(false); }
    };
    if (!rows) return <ScrollView contentContainerStyle={s.screen}>{error ? <LoadError message={error} what="your privacy requests" onRetry={load} /> : <Loading />}</ScrollView>;
    return (
        <ScrollView contentContainerStyle={s.screen} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />} keyboardShouldPersistTaps="handled">
            {step.dialog}
            <Text style={s.mute}>Your own data at this school: ask for a copy, a correction or a deletion. The data protection officer answers within 15 working days; some records must be kept by law.</Text>
            {sent && <Text style={{ color: C.pro }}>✓ {sent}</Text>}
            <ErrorText message={error} />
            {!kind ? (
                <View style={s.card}>
                    <Text style={s.h2}>Your rights</Text>
                    {(Object.keys(KIND) as Kind[]).map((k, i) => (
                        <Text key={k} accessibilityRole="button" onPress={() => open(k)} style={[s.body, { paddingVertical: 10, color: C.brand, fontWeight: '600' }, i > 0 && s.sep]}>{KIND[k][0]} Ask for {KIND[k][1].toLowerCase()} ›</Text>
                    ))}
                </View>
            ) : (
                <View style={s.card} accessibilityLabel={`Ask for ${KIND[kind][1].toLowerCase()}`}>
                    <Text style={s.h2}>{KIND[kind][0]} {KIND[kind][1]}</Text>
                    {kind === 'copy' && <>
                        <Field label="Include"><View style={s.wrap}>{COPY_PARTS.map((p) => <Chip key={p} label={p} on={parts.includes(p)} onPress={() => toggle(p)} />)}</View></Field>
                        <Field label="Format"><View style={s.wrap}><Chip label="PDF summary" on={format === 'pdf'} onPress={() => setFormat('pdf')} /><Chip label="Full files (ZIP)" on={format === 'zip'} onPress={() => setFormat('zip')} /></View></Field>
                    </>}
                    {kind === 'correction' && <>
                        <Field label="Which record?"><Input value={f.record} onChangeText={(v) => setF({ ...f, record: v })} maxLength={100} placeholder="Profile, a class list, a CE record…" /></Field>
                        <Field label="What is wrong?"><Input value={f.wrong} onChangeText={(v) => setF({ ...f, wrong: v })} maxLength={1000} multiline /></Field>
                        <Field label="Correct value (optional)"><Input value={f.correct} onChangeText={(v) => setF({ ...f, correct: v })} maxLength={500} /></Field>
                        <Text style={s.mute}>Facts like names and dates are corrected. A colleague's professional note isn't rewritten, but your view is added beside it.</Text>
                    </>}
                    {kind === 'deletion' && <>
                        <Field label="Delete"><View style={s.wrap}>{DELETE_PARTS.map((p) => <Chip key={p} label={p} on={parts.includes(p)} onPress={() => toggle(p)} />)}</View></Field>
                        <Field label="Anything else? (optional)"><Input value={f.note} onChangeText={(v) => setF({ ...f, note: v })} maxLength={1000} multiline /></Field>
                        <Text style={s.mute}>Kept by law or school policy: employment records, observations of learners and reports you signed, and the audit log. Nothing is deleted until the data protection officer approves.</Text>
                    </>}
                    <Text style={s.mute}>🔒 Sending asks for your password again.</Text>
                    <View style={s.row}>
                        <Btn title="Send request" busy={busy} onPress={send} disabled={kind === 'correction' ? !f.record.trim() || !f.wrong.trim() : kind !== 'deletion' ? parts.length === 0 : parts.length === 0 && !f.note.trim()} />
                        <Btn title="Cancel" kind="ghost" onPress={() => setKind(null)} />
                    </View>
                </View>
            )}
            <Text style={s.label}>Your requests</Text>
            {rows.length === 0 ? <View style={s.card}><Empty icon="🛡" title="No requests yet" hint="Requests you send appear here, with each step until they're done." /></View>
                : rows.map((r) => <RequestRow key={r.id} r={r} onChanged={load} />)}
        </ScrollView>
    );
}

/** One request: where it is, the messages with the DPO, a reply, and cancelling while it's open. */
function RequestRow({ r, onChanged }: { r: Req; onChanged: () => void }) {
    const [body, setBody] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const closed = ['done', 'refused', 'cancelled'].includes(r.status);
    const [label, color] = STATUS[r.status] ?? [r.status, 'mute'];
    const act = async (cancel: boolean) => {
        setBusy(true); setError(null);
        try { await gql('mutation($id:ID!,$b:String,$c:Boolean){ messageMyDataRequest(id:$id, body:$b, cancel:$c) }', { id: r.id, b: cancel ? null : body.trim(), c: cancel }); setBody(''); onChanged(); }
        catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    };
    return (
        <View style={s.card}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={[s.body, { fontWeight: '700', flex: 1 }]}>{KIND[r.kind]?.[0]} {KIND[r.kind]?.[1] ?? r.kind}</Text>
                <Text style={{ fontSize: fs(12), fontWeight: '700', color: C[color] }}>{label}</Text>
            </View>
            <Text style={s.mute}>Requested {day(r.created_at)}{closed ? '' : ` · answer due ${day(r.due_on)}`}</Text>
            {r.messages.map((m, i) => (
                <View key={i} style={{ alignSelf: m.from === 'dpo' ? 'flex-start' : 'flex-end', maxWidth: '88%', backgroundColor: m.from === 'dpo' ? C.bg : C.brand2, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                    <Text style={s.body}>{m.text}</Text>
                    <Text style={[s.mute, { fontSize: fs(11) }]}>{m.from === 'dpo' ? 'Data protection officer' : 'You'} · {day(m.at)}</Text>
                </View>
            ))}
            <ErrorText message={error} />
            {!closed && <>
                <Input value={body} onChangeText={setBody} placeholder="Reply to the data protection officer…" maxLength={2000} multiline accessibilityLabel="Reply to the data protection officer" />
                <View style={s.row}>
                    <Btn title="Send" kind="ghost" busy={busy} disabled={!body.trim()} onPress={() => act(false)} />
                    <Btn title="Cancel request" kind="ghost" onPress={() => act(true)} />
                </View>
            </>}
        </View>
    );
}
