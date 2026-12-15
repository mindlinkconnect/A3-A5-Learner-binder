// #42 privacy & my data, #65 withdraw a consent, #66-69 data requests to the school's DPO (password re-check first).
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { gql } from '../../lib/api';
import { useAccess } from '../../lib/access';
import { Btn, Chip, ErrorText, Field, Input, LoadError, Loading, s } from '../../lib/ui';
import { C } from '../../lib/theme';
import { ChildPicker, FamilyShell, Gate, Pill, day, useChildren, useLang, useStepUp, type Child, type Lang } from '../../components/family';

const KINDS = [['copy', 'A copy of the records'], ['correction', 'Correct something'], ['deletion', 'Delete something']] as const;
const INCLUDE = [['learning', 'Learning records'], ['portfolio', 'Portfolio'], ['forms', 'Signed forms'], ['access_log', 'Who has opened the records']] as const;
const REQ_STATUS: Record<string, string> = { received: 'Received', preparing: 'Being prepared', ready: 'Ready', done: 'Done', refused: 'Refused', cancelled: 'Cancelled' };

export default function FamilyPrivacy() {
    const c = useChildren();
    const [lang] = useLang();
    return (
        <FamilyShell at="privacy" kicker="Family app" title="Privacy & data">
            <Text style={s.mute}>Your choices for each child, and requests to the school's data protection officer (Data Privacy Act of 2012).</Text>
            <Gate c={c}>{(child) => <><ChildPicker c={c} /><Privacy child={child} lang={lang} /></>}</Gate>
        </FamilyShell>
    );
}

function Privacy({ child, lang }: { child: Child; lang: Lang }) {
    const can = useAccess('family');
    const [d, setD] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [asking, setAsking] = useState(false);
    const [withdrawing, setWithdrawing] = useState<any>(null);
    const load = () => gql('query($l:ID!,$lang:String){ familyPrivacy(learner_id:$l, lang:$lang) }', { l: child.learner_id, lang }).then((r) => setD(r.familyPrivacy)).catch((e) => setError(e.message));
    useEffect(() => { setD(null); load(); }, [child.learner_id, lang]);
    const withdraw = async (x: any) => { try { await gql('mutation($id:ID!){ withdrawFamilyConsent(id:$id) }', { id: x.consent_id }); setWithdrawing(null); load(); } catch (e) { setError((e as Error).message); } };
    const message = async (id: string, cancel: boolean, body = '') => { try { await gql('mutation($id:ID!,$b:String,$c:Boolean){ messageFamilyRequest(id:$id, body:$b, cancel:$c) }', { id, b: body || null, c: cancel }); load(); } catch (e) { setError((e as Error).message); } };
    if (!d) return error ? <LoadError message={error} what="privacy & data" onRetry={() => { setError(null); load(); }} /> : <Loading />;
    const ask = (x: any) => x.type === 'mlcat' ? `Withdraw MLCAT consent for ${child.first_name}? Any check-in still to come is cancelled. Support continues in other ways.` : x.type === 'photos' ? `Withdraw photo consent? Photos already shared with you are taken out of ${child.first_name}'s stories.` : 'Withdraw this consent?';
    return (
        <View style={{ gap: 12 }}>
            <ErrorText message={error} />
            <View style={s.card}>
                <Text style={s.h2}>Your choices for {d.first_name}</Text>
                {d.choices.map((x: any, i: number) => (
                    <View key={x.type} style={[{ paddingVertical: 8, gap: 6 }, i > 0 && s.sep]}>
                        <View style={[s.row, { justifyContent: 'space-between' }]}><Text style={[s.body, { flex: 1 }]}>{x.title}{x.signed_at ? <Text style={s.mute}> · {day(x.signed_at)}</Text> : null}</Text><Pill st={x.status} /></View>
                        {withdrawing?.type === x.type ? (
                            <View style={{ gap: 6 }}><Text style={s.body}>{ask(x)}</Text><View style={s.row}><Btn title="Keep it" kind="ghost" onPress={() => setWithdrawing(null)} /><Btn title="Withdraw" kind="danger" onPress={() => withdraw(x)} /></View></View>
                        ) : x.status === 'signed' ? <Btn title="Withdraw" kind="ghost" onPress={() => setWithdrawing(x)} />
                            : x.status === 'sent' ? <Btn title="Sign →" kind="ghost" onPress={() => router.push({ pathname: '/family/forms', params: { child: child.learner_id, form: x.consent_id } })} /> : null}
                    </View>
                ))}
            </View>
            <View style={s.card}>
                <View style={[s.row, { justifyContent: 'space-between' }]}><Text style={s.h2}>Your requests</Text>{!asking && can.save('family') && <Btn title="Make a request" onPress={() => setAsking(true)} />}</View>
                {asking && <NewRequest child={child} onDone={() => { setAsking(false); load(); }} onCancel={() => setAsking(false)} />}
                {d.requests.length === 0 ? <Text style={s.mute}>No requests yet. The school answers within 15 working days.</Text> : d.requests.map((r: any) => <RequestRow key={r.id} r={r} onMessage={message} />)}
            </View>
        </View>
    );
}

function RequestRow({ r, onMessage }: { r: any; onMessage: (id: string, cancel: boolean, body?: string) => void }) {
    const [reply, setReply] = useState('');
    const [cancelling, setCancelling] = useState(false);
    const closed = ['done', 'refused', 'cancelled'].includes(r.status);
    return (
        <View style={[s.sep, { paddingTop: 8, gap: 6 }]}>
            <Text style={s.body}>{KINDS.find(([k]) => k === r.kind)?.[1]} · <Text style={{ fontWeight: '700' }}>{REQ_STATUS[r.status] ?? r.status}</Text></Text>
            <Text style={s.mute}>Sent {day(r.created_at)} · answer due {day(r.due_on)}</Text>
            {(r.messages ?? []).map((m: any, i: number) => <Text key={i} style={[s.body, { backgroundColor: m.from === 'dpo' ? C.brand2 : C.bg, borderRadius: 8, padding: 8 }]}><Text style={s.mute}>{m.from === 'dpo' ? 'School' : 'You'}: </Text>{m.text}</Text>)}
            {!closed && (cancelling
                ? <View style={s.row}><Btn title="Keep it" kind="ghost" onPress={() => setCancelling(false)} /><Btn title="Cancel request" kind="danger" onPress={() => onMessage(r.id, true)} /></View>
                : <View style={{ gap: 6 }}>
                    <Input value={reply} onChangeText={setReply} placeholder="Write to the school" accessibilityLabel="Reply" />
                    <View style={s.row}><Btn title="Send" kind="ghost" disabled={!reply.trim()} onPress={() => { onMessage(r.id, false, reply); setReply(''); }} /><Btn title="Cancel request" kind="ghost" onPress={() => setCancelling(true)} /></View>
                </View>)}
        </View>
    );
}

function NewRequest({ child, onDone, onCancel }: { child: Child; onDone: () => void; onCancel: () => void }) {
    const { run, dialog } = useStepUp();
    const [f, setF] = useState<any>({ kind: 'copy', include: ['learning'], format: 'pdf', record: '', wrong: '', correct: '', items: [], note: '' });
    const [error, setError] = useState<string | null>(null);
    const [due, setDue] = useState<string | null>(null);
    const toggle = (key: 'include' | 'items', v: string) => setF({ ...f, [key]: f[key].includes(v) ? f[key].filter((x: string) => x !== v) : [...f[key], v] });
    const send = async () => {
        setError(null);
        const input = f.kind === 'copy' ? { kind: 'copy', include: f.include, format: f.format } : f.kind === 'correction' ? { kind: 'correction', record: f.record, wrong: f.wrong, correct: f.correct } : { kind: 'deletion', items: f.items, note: f.note };
        try { const r: any = await run(() => gql('mutation($l:ID!,$i:JSON!){ requestFamilyData(learner_id:$l, input:$i) }', { l: child.learner_id, i: input })); setDue(r.requestFamilyData.due_on); }
        catch (e) { if ((e as Error).message !== 'Cancelled') setError((e as Error).message); }
    };
    if (due) return <View style={{ backgroundColor: C.proBg, borderRadius: 10, padding: 12, gap: 8 }}><Text style={s.body}>✓ Sent. The school will answer by {day(due)}.</Text><Btn title="Close" kind="ghost" onPress={onDone} /></View>;
    return (
        <View style={{ borderWidth: 1, borderColor: C.brand, borderRadius: 12, padding: 12, gap: 10 }}>
            {dialog}
            <Field label="What do you need?"><View style={s.wrap}>{KINDS.map(([k, l]) => <Chip key={k} label={l} on={f.kind === k} onPress={() => setF({ ...f, kind: k })} />)}</View></Field>
            {f.kind === 'copy' && <>
                <Field label="Include"><View style={s.wrap}>{INCLUDE.map(([k, l]) => <Chip key={k} label={l} on={f.include.includes(k)} onPress={() => toggle('include', k)} />)}</View></Field>
                <Field label="Format"><View style={s.wrap}>{[['pdf', 'PDF'], ['zip', 'Files (ZIP)']].map(([k, l]) => <Chip key={k} label={l} on={f.format === k} onPress={() => setF({ ...f, format: k })} />)}</View></Field>
            </>}
            {f.kind === 'correction' && <>
                <Field label="Which record"><Input value={f.record} onChangeText={(v) => setF({ ...f, record: v })} placeholder="e.g. date of birth, a portfolio caption" accessibilityLabel="Which record" /></Field>
                <Field label="What is wrong"><Input multiline value={f.wrong} onChangeText={(v) => setF({ ...f, wrong: v })} accessibilityLabel="What is wrong" /></Field>
                <Field label="What it should say (optional)"><Input value={f.correct} onChangeText={(v) => setF({ ...f, correct: v })} accessibilityLabel="What it should say" /></Field>
            </>}
            {f.kind === 'deletion' && <>
                <Field label="What to delete"><View style={s.wrap}>{[['photos', 'Photos and voice notes'], ['portfolio', 'Portfolio pieces'], ['other', 'Something else']].map(([k, l]) => <Chip key={k} label={l} on={f.items.includes(k)} onPress={() => toggle('items', k)} />)}</View></Field>
                <Field label="Anything to add (optional)"><Input multiline value={f.note} onChangeText={(v) => setF({ ...f, note: v })} accessibilityLabel="Anything to add" /></Field>
                <Text style={s.mute}>Some records must be kept by law (for example enrollment and grades). The school will explain what it can delete.</Text>
            </>}
            <ErrorText message={error} />
            <View style={s.row}><Btn title="Send request" onPress={send} /><Btn title="Cancel" kind="ghost" onPress={onCancel} /></View>
        </View>
    );
}
