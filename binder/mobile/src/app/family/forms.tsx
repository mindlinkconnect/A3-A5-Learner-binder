// #55 forms (To do · Done), #75 read the whole form first (Sign unlocks at the end), #76 sign or decline, #77 signed and locked.
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View, type NativeScrollEvent } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { gql, session } from '../../lib/api';
import { Btn, Chip, ErrorText, Field, Input, LoadError, Loading, s } from '../../lib/ui';
import { C } from '../../lib/theme';
import { Check, ChildPicker, FamilyShell, Gate, Pill, STATUS, day, useChildren, useLang, when, type Child, type Lang } from '../../components/family';

/** The form box's height: reaching its end unlocks Sign. */
const BOX_H = 320;

export default function FamilyForms() {
    const p = useLocalSearchParams<{ child?: string; form?: string }>();
    const c = useChildren(p.child);
    const [lang] = useLang();
    const [open, setOpen] = useState<string | null>(p.form ?? null);
    return (
        <FamilyShell at="forms" kicker="Family app" title="Forms">
            <Text style={s.mute}>Read each form in full before you sign. A signed form is locked; you can withdraw a consent in Privacy.</Text>
            <Gate c={c}>{(child) => (
                <>
                    <ChildPicker c={{ ...c, pick: (id: string) => { setOpen(null); c.pick(id); } }} />
                    {open ? <ReadForm id={open} lang={lang} onBack={() => setOpen(null)} /> : <FormList child={child} lang={lang} onOpen={setOpen} />}
                </>
            )}</Gate>
        </FamilyShell>
    );
}

function FormList({ child, lang, onOpen }: { child: Child; lang: Lang; onOpen: (id: string) => void }) {
    const [rows, setRows] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [tries, setTries] = useState(0);
    // #55 To do (waiting for a signature) and Done (signed, declined or withdrawn); To do first while anything waits.
    const [tab, setTab] = useState<'todo' | 'done' | null>(null);
    useEffect(() => { gql('query($l:ID!,$lang:String){ familyForms(learner_id:$l, lang:$lang) }', { l: child.learner_id, lang }).then((d) => setRows(d.familyForms)).catch((e) => setError(e.message)); }, [child.learner_id, lang, tries]);
    if (!rows) return error ? <LoadError message={error} what="the forms" onRetry={() => { setError(null); setTries((n) => n + 1); }} /> : <Loading />;
    if (!rows.length) return <Text style={s.mute}>No forms for {child.first_name} yet.</Text>;
    const todo = rows.filter((f) => f.status === 'sent'), done = rows.filter((f) => f.status !== 'sent');
    const on = tab ?? (todo.length ? 'todo' : 'done');
    const shown = on === 'todo' ? todo : done;
    return (
        <View style={{ gap: 12 }}>
        <View style={s.wrap} accessibilityRole="tablist">
            <Chip label={`To do · ${todo.length}`} a11y={`To do, ${todo.length}`} on={on === 'todo'} onPress={() => setTab('todo')} />
            <Chip label={`Done · ${done.length}`} a11y={`Done, ${done.length}`} on={on === 'done'} onPress={() => setTab('done')} />
        </View>
        <View style={s.card}>
            {shown.length === 0 && <Text style={s.mute}>{on === 'todo' ? `Nothing to sign for ${child.first_name} right now.` : 'Nothing signed yet.'}</Text>}
            {shown.map((f, i) => (
                <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={f.title} onPress={() => onOpen(f.id)} style={[s.row, { justifyContent: 'space-between', paddingVertical: 10, minHeight: 44 }, i > 0 && s.sep]}>
                    <View style={{ flex: 1 }}><Text style={s.body}>{f.title}</Text><Text style={s.mute}>{f.status === 'signed' ? `Signed by ${f.signed_by} · ${day(f.signed_at)}` : `Sent ${day(f.sent_at)}`}</Text></View>
                    <Pill st={f.status} />
                </Pressable>
            ))}
        </View>
        {on === 'done' && done.length > 0 && <Text style={[s.mute, { textAlign: 'center' }]}>Signed forms are locked. Open one to see what was signed and its fingerprint.</Text>}
        </View>
    );
}

function ReadForm({ id, lang, onBack }: { id: string; lang: Lang; onBack: () => void }) {
    const [d, setD] = useState<any>(null);
    const [f, setF] = useState({ name: '', consent: false, answer: '' });
    const [read, setRead] = useState(false);
    const [declining, setDeclining] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql('query($id:ID!,$lang:String){ familyForm(id:$id, lang:$lang) }', { id, lang }).then((r) => setD(r.familyForm)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [id, lang]);
    const atEnd = ({ layoutMeasurement, contentOffset, contentSize }: NativeScrollEvent) => { if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 8) setRead(true); };
    const send = async (decline: boolean) => {
        setBusy(true); setError(null);
        try { await gql('mutation($id:ID!,$i:JSON!){ answerFamilyForm(id:$id, input:$i) }', { id, i: decline ? { decline: true } : { name: f.name, consent: f.consent, lang, answers: d.form.question ? { [d.form.question.key]: f.answer } : {} } }); setDeclining(false); await load(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    };
    if (!d) return error ? <LoadError message={error} what="this form" onRetry={() => { setError(null); load(); }} /> : <Loading />;
    const q = d.form.question;
    return (
        <View style={s.card}>
            <Text accessibilityRole="button" onPress={onBack} style={[s.mute, { paddingVertical: 6 }]}>← All forms</Text>
            <View style={[s.row, { justifyContent: 'space-between' }]}><Text style={[s.h2, { flex: 1 }]}>{d.form.title}</Text><Pill st={d.status} /></View>
            {/* The whole form in a box: reaching its end unlocks Sign. A short form that fits counts as read. */}
            <ScrollView style={{ maxHeight: BOX_H, borderWidth: 1, borderColor: C.line, borderRadius: 10 }} contentContainerStyle={{ padding: 12, gap: 10 }} nestedScrollEnabled accessibilityLabel="Form text"
                onScroll={(e) => atEnd(e.nativeEvent)} scrollEventThrottle={100}
                onContentSizeChange={(_, h) => { if (h <= BOX_H + 8) setRead(true); }}>
                {d.form.sections.map((x: any) => <View key={x.heading}><Text style={[s.body, { fontWeight: '600' }]}>{x.heading}</Text><Text style={s.body}>{x.body}</Text></View>)}
                <Text style={[s.body, { fontStyle: 'italic' }]}>{d.form.consent}</Text>
            </ScrollView>
            {d.status === 'signed' ? (
                <View style={{ backgroundColor: C.proBg, borderRadius: 10, padding: 12, gap: 4 }}>
                    <Text style={s.body}>🔒 Signed by <Text style={{ fontWeight: '700' }}>{d.signed_by}</Text> on {when(d.signed_at)}. This form is locked.</Text>
                    <Text style={[s.mute, { fontFamily: 'monospace' }]}>Fingerprint {d.fingerprint}</Text>
                    {/* #77 A copy for the family: the form as signed, in the language it was signed in, with its fingerprint checked. */}
                    <Btn title="⤓ Save a copy (PDF)" kind="ghost" onPress={() => gql('mutation($id:ID!){ familyFormPdfLink(id:$id) }', { id: d.id })
                        .then((r) => Linking.openURL(`${session.server}${r.familyFormPdfLink.path}`)).catch((e) => setError(e.message))} />
                    <Text style={s.mute}>Changed your mind? Withdraw any time in Privacy & data.</Text>
                </View>
            ) : d.status !== 'sent' ? <Text style={s.mute}>This form is closed ({STATUS[d.status]?.[0] ?? d.status}).</Text> : (
                <View style={{ gap: 10 }}>
                    {!read && <Text style={s.mute}>Scroll to the end of the form to sign.</Text>}
                    {q && <Field label={q.label}><View style={{ gap: 4 }}>{q.options.map((o: string) => <Check key={o} on={f.answer === o} onPress={() => setF({ ...f, answer: o })} label={o} />)}</View></Field>}
                    <Field label="Type your full name to sign"><Input value={f.name} onChangeText={(v) => setF({ ...f, name: v })} autoComplete="name" accessibilityLabel="Full name to sign" /></Field>
                    <Check on={f.consent} onPress={() => setF({ ...f, consent: !f.consent })} label={d.form.consent} />
                    <ErrorText message={error} />
                    {declining ? (
                        <View style={{ gap: 8 }}><Text style={s.body}>Decline this form? The school will be told.</Text><View style={s.row}><Btn title="Back" kind="ghost" onPress={() => setDeclining(false)} /><Btn title="Decline" kind="danger" onPress={() => send(true)} busy={busy} /></View></View>
                    ) : (
                        <View style={s.row}>
                            <Btn title="Sign" onPress={() => send(false)} busy={busy} disabled={!read || !f.consent || !f.name.trim() || (q && !f.answer)} />
                            <Btn title="Decline" kind="ghost" onPress={() => setDeclining(true)} />
                        </View>
                    )}
                </View>
            )}
        </View>
    );
}
