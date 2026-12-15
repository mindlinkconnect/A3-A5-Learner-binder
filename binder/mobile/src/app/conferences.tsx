// #110 Conference slots (teacher) and #117 prep notes: the same queries as the web's Conferences page. Open times once;
// families book them in their app. Online only.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { gql } from '../lib/api';
import { keyLabel, today } from '../lib/binder';
import { Btn, Chip, ErrorText, Field, Input, LoadError, Loading, s } from '../lib/ui';
import { C } from '../lib/theme';

const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const mode = (m: string | null) => (m ?? '').replace('_', ' ');

export default function Conferences() {
    const [classes, setClasses] = useState<[string, string][] | null>(null);
    const [cls, setCls] = useState('');
    const [d, setD] = useState<any>(null);
    const [prep, setPrep] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [tries, setTries] = useState(0);
    useEffect(() => { gql('{ binderClasses }').then((r) => { const o = r.binderClasses.filter((c: any) => c.is_active).map((c: any): [string, string] => [c.id, c.name]); setClasses(o); if (o[0]) setCls(o[0][0]); }).catch((e) => setError(e.message)); }, [tries]);
    const load = useCallback(() => { if (cls) gql('query($c:ID!){ binderConferences(class_id:$c) }', { c: cls }).then((r) => { setD(r.binderConferences); setError(null); }).catch((e) => { setD(null); setError(e.message); }); }, [cls]);
    useFocusEffect(useCallback(() => { setPrep(null); load(); }, [load]));
    const remind = async () => { try { const n = (await gql('mutation($c:ID!){ remindBinderConferenceFamilies(class_id:$c) }', { c: cls })).remindBinderConferenceFamilies; setNote(`Reminded ${n} famil${n === 1 ? 'y' : 'ies'} in the family app`); } catch (e) { setError((e as Error).message); } };
    if (!classes) return <ScrollView contentContainerStyle={s.screen}>{error ? <LoadError message={error} what="your classes" onRetry={() => { setError(null); setTries((n) => n + 1); }} /> : <Loading />}</ScrollView>;
    return (
        <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
            {classes.length === 0 && <Text style={s.mute}>You don't teach a class yet.</Text>}
            {classes.length > 1 && <View style={s.wrap}>{classes.map(([id, name]) => <Chip key={id} label={name} on={cls === id} onPress={() => { setD(null); setCls(id); }} />)}</View>}
            <ErrorText message={error} />
            {note && <Text accessibilityRole="alert" style={{ color: C.pro }}>✓ {note}</Text>}
            {cls && !d && !error && <Loading />}
            {d && (
                <>
                    <View style={s.card}>
                        <Text style={s.h2}>{d.booked} of {d.learners} families booked</Text>
                        {d.not_booked.length > 0 && <><Text style={s.mute}>Not booked: {d.not_booked.map((x: any) => x.name).join(', ')}</Text><Btn title="🔔 Remind the rest" kind="ghost" onPress={remind} /></>}
                    </View>
                    <OpenTimes classId={cls} onDone={(n) => { setNote(`${n} time${n === 1 ? '' : 's'} opened`); load(); }} />
                    <View style={s.card}>
                        <Text style={s.h2}>Times · {d.class_name}</Text>
                        {d.slots.length === 0 ? <Text style={s.mute}>No times open yet.</Text> : d.slots.map((x: any, i: number) => (
                            <View key={x.id} style={[{ paddingVertical: 8, gap: 4 }, i > 0 && s.sep]}>
                                <Text style={s.body}>{when(x.starts_at)} · {x.minutes} min{x.room ? ` · ${x.room}` : ''} · {x.learner_name ? <Text style={{ fontWeight: '700' }}>{x.learner_name}</Text> : <Text style={s.mute}>free</Text>}</Text>
                                {x.family && <Text style={s.mute}>{x.family} · {mode(x.mode)} · {x.language === 'fil' ? 'Filipino' : 'English'}{x.topic ? ` · "${x.topic}"` : ''}</Text>}
                                {x.learner_id && <Pressable onPress={() => setPrep(prep === x.id ? null : x.id)} accessibilityRole="button" accessibilityState={{ expanded: prep === x.id }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: C.brand, fontWeight: '600' }}>{prep === x.id ? 'Hide prep notes' : 'Prep notes'}</Text></Pressable>}
                                {prep === x.id && <PrepNotes id={x.id} />}
                            </View>
                        ))}
                    </View>
                </>
            )}
        </ScrollView>
    );
}

function OpenTimes({ classId, onDone }: { classId: string; onDone: (n: number) => void }) {
    const [f, setF] = useState({ day: today(), from: '15:00', count: '6', minutes: '15', room: '' });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const open = async () => {
        const first = new Date(`${f.day}T${f.from}`);
        const count = Number(f.count);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(f.day) || !/^\d{1,2}:\d{2}$/.test(f.from) || isNaN(+first)) return setError('Write the day as YYYY-MM-DD and the time as HH:MM.');
        if (!Number.isInteger(count) || count < 1 || count > 30) return setError('Open between 1 and 30 times.');
        const starts = Array.from({ length: count }, (_, i) => new Date(+first + i * Number(f.minutes) * 60_000).toISOString());
        setBusy(true); setError(null);
        try { onDone((await gql('mutation($c:ID!,$i:JSON!){ openBinderConferenceSlots(class_id:$c, input:$i) }', { c: classId, i: { starts, minutes: Number(f.minutes), room: f.room.trim() || null } })).openBinderConferenceSlots); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    };
    return (
        <View style={s.card}>
            <Text style={s.h2}>Open times</Text>
            <View style={s.row}>
                <View style={{ flex: 1 }}><Field label="Day (YYYY-MM-DD)"><Input value={f.day} onChangeText={(v) => setF({ ...f, day: v })} accessibilityLabel="Day" /></Field></View>
                <View style={{ flex: 1 }}><Field label="From (HH:MM)"><Input value={f.from} onChangeText={(v) => setF({ ...f, from: v })} accessibilityLabel="From" /></Field></View>
                <View style={{ width: 80 }}><Field label="How many"><Input value={f.count} onChangeText={(v) => setF({ ...f, count: v })} keyboardType="number-pad" accessibilityLabel="How many" /></Field></View>
            </View>
            <Field label="Minutes each"><View style={s.wrap}>{['10', '15', '20', '30'].map((m) => <Chip key={m} label={m} on={f.minutes === m} onPress={() => setF({ ...f, minutes: m })} a11y={`${m} minutes`} />)}</View></Field>
            <Field label="Room (optional)"><Input value={f.room} onChangeText={(v) => setF({ ...f, room: v })} accessibilityLabel="Room" /></Field>
            <ErrorText message={error} />
            <Btn title={`Open ${f.count} times`} onPress={open} busy={busy} disabled={!f.day || !f.from} />
        </View>
    );
}

/** #117: built from what the family has already seen; nothing restricted, and what not to discuss. */
function PrepNotes({ id }: { id: string }) {
    const [p, setP] = useState<any>(null);
    const [notes, setNotes] = useState('');
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [tries, setTries] = useState(0);
    useEffect(() => { gql('query($id:ID!){ binderConferencePrep(id:$id) }', { id }).then((r) => { setP(r.binderConferencePrep); setNotes(r.binderConferencePrep.notes ?? ''); }).catch((e) => setError(e.message)); }, [id, tries]);
    const save = async () => { try { await gql('mutation($id:ID!,$n:String!){ saveBinderConferenceNotes(id:$id, notes:$n) }', { id, n: notes }); setSaved(true); } catch (e) { setError((e as Error).message); } };
    if (!p) return error ? <LoadError message={error} what="the prep notes" onRetry={() => { setError(null); setTries((n) => n + 1); }} /> : <Loading />;
    return (
        <View style={{ backgroundColor: C.bg, borderRadius: 10, padding: 12, gap: 6 }}>
            <Text style={s.body}><Text style={{ fontWeight: '700' }}>{p.learner_name}</Text> with {p.family} · {p.language === 'fil' ? 'Filipino' : 'English'} · {mode(p.mode)}{p.topic ? ` · they'd like to talk about: "${p.topic}"` : ''}</Text>
            {p.quarter && <Text style={s.body}>{p.quarter}: strongest in <Text style={{ fontWeight: '700' }}>{keyLabel(p.strength ?? '—')}</Text>{p.growing ? <>, growing in <Text style={{ fontWeight: '700' }}>{keyLabel(p.growing)}</Text></> : null}.</Text>}
            {p.portfolio.length > 0 && <Text style={s.body}>Shared portfolio: {p.portfolio.map((x: any) => x.title).join(', ')}</Text>}
            {p.shared.map((x: any) => <Text key={x.what} style={{ color: x.yes ? C.pro : C.mute }}>{x.yes ? '✓' : '✕'} {x.what}</Text>)}
            <Text style={s.mute}>Ask: {p.ask.join(' · ')}</Text>
            <Field label="Your notes"><Input value={notes} onChangeText={(v) => { setNotes(v); setSaved(false); }} multiline accessibilityLabel="Your notes" /></Field>
            <ErrorText message={error} />
            <Btn title={saved ? '✓ Saved' : 'Save notes'} kind="ghost" onPress={save} />
        </View>
    );
}
