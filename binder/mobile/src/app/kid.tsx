// Kid mode on the class tablet (#6 check-in, #41 lock, #112 my goal, #113 our group), ported from the web's /kid.
// Children pick their name, then check in, rate their weekly goal or tell how their group worked. Nothing shows a
// score. Leaving needs the teacher's PIN (checked by the server, which locks after five wrong tries). After a minute
// without a tap it returns to the names, so the next child never sees the last one's answers. Android's back button
// does nothing here; on iPad, Guided Access keeps children in the app.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useAuth } from '../lib/auth';
import { FEELINGS, KidError, LEARNING, MOODS, NEXT_STEPS, PRAISE, kidFetch } from '../lib/kid';
import { C, fs } from '../lib/theme';

type Kid = { id: string; name: string; checked_in: boolean; goal: { text: string; rated: boolean } | null };
type Info = { class_name: string; learners: Kid[] };
type Step = 'names' | 'menu' | 'feel' | 'learning' | 'talk' | 'goal' | 'next' | 'group' | 'star' | 'why' | 'thanks';
const IDLE_MS = 60_000;

export default function KidMode() {
    const { kid: token, endKid } = useAuth();
    const width = useWindowDimensions().width;
    const cols = width >= 900 ? 4 : width >= 600 ? 3 : 2;
    const [info, setInfo] = useState<Info | null>(null);
    const [step, setStep] = useState<Step>('names');
    const [kid, setKid] = useState<Kid | null>(null);
    const [answer, setAnswer] = useState<Record<string, string | boolean | null>>({});
    const [message, setMessage] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [lock, setLock] = useState(false);
    const idle = useRef<ReturnType<typeof setTimeout>>(undefined);

    const fail = useCallback((e: unknown) => {
        // The class's Kid mode was ended (from a teacher's account, or it expired): back to sign-in.
        if (e instanceof KidError && e.status === 401) endKid(e.message); else setError((e as Error).message);
    }, [endKid]);
    const load = useCallback(() => { kidFetch(token!, 'info').then(setInfo).catch(fail); }, [token, fail]);
    useEffect(load, [load]);
    useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => true); return () => sub.remove(); }, []);
    const home = useCallback(() => { setStep('names'); setKid(null); setAnswer({}); setError(null); setLock(false); load(); }, [load]);
    const touch = useCallback(() => { clearTimeout(idle.current); idle.current = setTimeout(home, IDLE_MS); }, [home]);
    useEffect(() => { touch(); return () => clearTimeout(idle.current); }, [touch]);
    useEffect(() => { if (step === 'thanks') { const t = setTimeout(home, 4000); return () => clearTimeout(t); } }, [step, home]);

    const send = async (path: string, body: Record<string, unknown>, thanks: string) => {
        try { await kidFetch(token!, path, { learner_id: kid!.id, ...body }); setMessage(thanks); setStep('thanks'); } catch (e) { fail(e); }
    };
    const first = kid?.name.split(' ')[0] ?? '';
    const grid = (items: ReactNode[], n = cols) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'center', width: '100%' }}>{items.map((x, i) => <View key={i} style={{ width: `${100 / n - 3}%` }}>{x}</View>)}</View>;

    return (
        // Any press anywhere (finger, pen or mouse) restarts the idle clock without taking the press.
        <View style={{ flex: 1, backgroundColor: C.bg }} onStartShouldSetResponderCapture={() => { touch(); return false; }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 }}>
                <Text style={{ color: C.mute, fontSize: fs(14) }}>{info?.class_name ?? ''}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Teacher" onPress={() => setLock(true)} style={{ borderWidth: 1, borderColor: C.line, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 }}><Text style={{ color: C.mute }}>🔒 Teacher</Text></Pressable>
            </View>
            <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 22, padding: 20 }}>
                {error && <Text accessibilityRole="alert" style={{ color: C.beg, fontSize: fs(18), textAlign: 'center' }}>{error}</Text>}
                {!info ? <Text style={{ fontSize: fs(20), color: C.mute }}>Loading…</Text> : <>
                    {step === 'names' && <>
                        <Title>Hi! Who are you?</Title>
                        {grid(info.learners.map((l) => <Name key={l.id} label={l.name} sub={l.checked_in ? '✓ checked in' : undefined} onPress={() => { setKid(l); setStep('menu'); setError(null); }} />))}
                    </>}
                    {step === 'menu' && kid && <>
                        <Title>Hi, {first}!</Title>
                        {grid([<Big key="f" emoji="😊" label="How I feel" onPress={() => setStep('feel')} />,
                            ...(kid.goal && !kid.goal.rated ? [<Big key="g" emoji="🎯" label="My goal this week" onPress={() => setStep('goal')} />] : []),
                            <Big key="o" emoji="👫" label="Our group" onPress={() => setStep('group')} />], 3)}
                        <Link label="That's not me" onPress={home} />
                    </>}
                    {step === 'feel' && <><Title>How do you feel today?</Title>{grid(MOODS.map(([k, e, l]) => <Big key={k} emoji={e} label={l} onPress={() => { setAnswer({ ...answer, mood: k }); setStep('learning'); }} />), 3)}</>}
                    {step === 'learning' && <>
                        <Title>My learning was…</Title>
                        {grid(LEARNING.map(([k, e, l]) => <Big key={k} emoji={e} label={l} onPress={() => { setAnswer({ ...answer, learning: k }); setStep('talk'); }} />), 3)}
                        <Link label="Skip" onPress={() => { setAnswer({ ...answer, learning: null }); setStep('talk'); }} />
                    </>}
                    {step === 'talk' && <>
                        <Title>Do you want to talk to a grown-up?</Title>
                        {grid([<Big key="y" emoji="🙋" label="Yes, please" onPress={() => send('checkin', { ...answer, wants_talk: true }, `Thank you, ${first}. A grown-up will come and find you.`)} />,
                            <Big key="n" emoji="👍" label="No, I'm okay" onPress={() => send('checkin', { ...answer, wants_talk: false }, `Thank you, ${first}!`)} />], 2)}
                        <Text style={{ color: C.mute, fontSize: fs(16) }}>Only the grown-up who helps you will know.</Text>
                    </>}
                    {step === 'goal' && kid?.goal && <>
                        <Title>My goal this week</Title>
                        <Text style={{ fontSize: fs(26), fontWeight: '600', color: C.ink, backgroundColor: C.brand2, borderRadius: 24, paddingHorizontal: 24, paddingVertical: 18, textAlign: 'center' }}>🎯 {kid.goal.text}</Text>
                        <Text style={{ fontSize: fs(20), color: C.ink }}>How did it go?</Text>
                        {grid(FEELINGS.map(([k, e, l]) => <Big key={k} emoji={e} label={l} onPress={() => { setAnswer({ feeling: k }); setStep('next'); }} />), 3)}
                    </>}
                    {step === 'next' && <><Title>What will I do next?</Title>{grid(NEXT_STEPS.map(([k, e, l]) => <Big key={k} emoji={e} label={l} onPress={() => send('goal', { ...answer, next_step: k }, `Great thinking, ${first}!`)} />), 3)}</>}
                    {step === 'group' && <><Title>How did our group work today?</Title>{grid(FEELINGS.map(([k, e, l]) => <Big key={k} emoji={e} label={l} onPress={() => { setAnswer({ group_feeling: k }); setStep('star'); }} />), 3)}</>}
                    {step === 'star' && <>
                        <Title>Give a star ⭐ to a friend?</Title>
                        {grid(info.learners.filter((l) => l.id !== kid?.id).map((l) => <Name key={l.id} label={`⭐ ${l.name}`} onPress={() => { setAnswer({ ...answer, star_to_id: l.id }); setStep('why'); }} />))}
                        <Link label="No star today" onPress={() => send('peer', answer, `Thank you, ${first}!`)} />
                    </>}
                    {step === 'why' && <><Title>Why do they get a star?</Title>{grid(PRAISE.map(([k, e, l]) => <Big key={k} emoji={e} label={l} onPress={() => send('peer', { ...answer, star_reason: k }, `That's kind, ${first}!`)} />), 2)}</>}
                    {step === 'thanks' && <Title>🌟 {message}</Title>}
                </>}
            </ScrollView>
            {lock && <PinPad token={token!} onCancel={() => setLock(false)} onDone={() => endKid()} />}
        </View>
    );
}

const Title = ({ children }: { children: ReactNode }) => <Text accessibilityRole="header" style={{ fontSize: fs(34), fontWeight: '700', color: C.ink, textAlign: 'center' }}>{children}</Text>;
const Link = ({ label, onPress }: { label: string; onPress: () => void }) => <Text accessibilityRole="button" onPress={onPress} style={{ fontSize: fs(18), color: C.mute, textDecorationLine: 'underline', padding: 10 }}>{label}</Text>;
const Big = ({ emoji, label, onPress }: { emoji: string; label: string; onPress: () => void }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 26, borderWidth: 2, borderColor: pressed ? C.brand : C.line, backgroundColor: C.card, padding: 18, minHeight: 140, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
        <Text style={{ fontSize: fs(54) }}>{emoji}</Text><Text style={{ fontSize: fs(18), fontWeight: '600', color: C.ink, textAlign: 'center' }}>{label}</Text>
    </Pressable>
);
const Name = ({ label, sub, onPress }: { label: string; sub?: string; onPress: () => void }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ borderRadius: 26, borderWidth: 2, borderColor: pressed ? C.brand : C.line, backgroundColor: C.card, padding: 18, minHeight: 80, justifyContent: 'center', transform: [{ scale: pressed ? 0.96 : 1 }] })}>
        <Text style={{ fontSize: fs(22), fontWeight: '600', color: C.ink, textAlign: 'center' }}>{label}</Text>
        {sub && <Text style={{ fontSize: fs(14), color: C.pro, textAlign: 'center', marginTop: 4 }}>{sub}</Text>}
    </Pressable>
);

/** The teacher's PIN to leave Kid mode (#41). The server counts wrong tries and locks after five. */
function PinPad({ token, onCancel, onDone }: { token: string; onCancel: () => void; onDone: () => void }) {
    const [pin, setPin] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const submit = async () => {
        setBusy(true); setError(null);
        try { await kidFetch(token, 'end', { pin }); onDone(); } catch (e) { setError((e as Error).message); setPin(''); } finally { setBusy(false); }
    };
    return (
        <View accessibilityViewIsModal style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
            <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 22, width: '100%', maxWidth: 320, gap: 14 }}>
                <Text style={{ fontSize: fs(18), fontWeight: '600', color: C.ink, textAlign: 'center' }}>Teacher PIN</Text>
                <Text accessibilityLiveRegion="polite" style={{ fontSize: fs(30), letterSpacing: 12, textAlign: 'center', height: 40, color: C.ink }}>{'•'.repeat(pin.length)}</Text>
                {error && <Text accessibilityRole="alert" style={{ color: C.beg, textAlign: 'center' }}>{error}</Text>}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].map((k) => {
                        const off = busy || (k === 'OK' && pin.length < 4);
                        return (
                            <Pressable key={k} accessibilityRole="button" accessibilityLabel={k === '⌫' ? 'Delete' : k} disabled={off}
                                onPress={() => (k === '⌫' ? setPin(pin.slice(0, -1)) : k === 'OK' ? submit() : pin.length < 6 && setPin(pin + k))}
                                style={{ width: '31%', borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingVertical: 14, alignItems: 'center', opacity: off ? 0.4 : 1 }}>
                                <Text style={{ fontSize: fs(22), fontWeight: '600', color: C.ink }}>{k}</Text>
                            </Pressable>
                        );
                    })}
                </View>
                <Text accessibilityRole="button" onPress={onCancel} style={{ textAlign: 'center', color: C.mute, padding: 8 }}>Cancel</Text>
            </View>
        </View>
    );
}
