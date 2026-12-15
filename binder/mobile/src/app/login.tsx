// Welcome (#31), sign in (#32) and 2-step (#33) with the platform's own mutations. The server address is built in
// (EXPO_PUBLIC_API_URL). "Forgot password?" asks the server to email a reset link.
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Switch, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuth } from '../lib/auth';
import { gql } from '../lib/api';
import { Btn, ErrorText, Field, Input, s } from '../lib/ui';
import { C, fs } from '../lib/theme';
import { kv } from '../lib/storage';
import { LangToggle, useLang } from '../components/family';
import { JoinInvite } from '../components/JoinInvite';

type Door = 'staff' | 'family';
// The welcome card in English and Filipino; the choice is the same one the family app reads.
const W = {
    en: { welcome: 'Welcome', hint: 'Sign in with the account your school gave you', staff: 'I work at the school', family: "I'm a parent or guardian", staffIn: 'School staff', familyIn: 'Parent or guardian', other: 'Not you? Go back', invite: 'Have an invite link?', join: 'Join with invite' },
    fil: { welcome: 'Maligayang pagdating', hint: 'Mag-sign in gamit ang account na ibinigay ng paaralan', staff: 'Nagtatrabaho ako sa paaralan', family: 'Magulang o tagapag-alaga ako', staffIn: 'Kawani ng paaralan', familyIn: 'Magulang o tagapag-alaga', other: 'Hindi ikaw? Bumalik', invite: 'May invite link ka?', join: 'Sumali gamit ang invite' },
};

export default function Login() {
    const { finish, notice, signedIn, kind, kid } = useAuth();
    const [who, setWho] = useState('');
    const [pass, setPass] = useState('');
    const [challenge, setChallenge] = useState<{ token: string; method: string } | null>(null);
    const [code, setCode] = useState('');
    // Off by default: the server trusts the network address, and a school's tablets often share one.
    const [trust, setTrust] = useState(false);
    const [forgot, setForgot] = useState<'ask' | 'sent' | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [joining, setJoining] = useState(false);
    // #31 Two doors on the first visit; both open the same sign-in (the account decides which app opens), and the
    // device remembers the choice so the welcome isn't asked again. undefined: still reading it.
    const [door, setDoorState] = useState<Door | null | undefined>(undefined);
    const [lang, setLang, choices] = useLang();
    useEffect(() => { kv.get<Door>('binder.door').then((d) => setDoorState(d ?? null)); }, []);
    const setDoor = (d: Door | null) => { setDoorState(d); kv.set('binder.door', d); };
    const w = W[lang];
    const run = async (f: () => Promise<void>) => { setBusy(true); setError(null); try { await f(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
    const signIn = (u = who, pw = pass) => run(async () => {
        if (!u.trim() || !pw) throw new Error('Enter your email or username and your password.');
        const { login } = await gql('mutation($u:String!,$p:String!){ login(identifier:$u, password:$p){ token requires2fa twoFaMethod challengeToken } }', { u: u.trim(), p: pw });
        if (login.requires2fa) return setChallenge({ token: login.challengeToken, method: login.twoFaMethod });
        await finish(login.token);
    });
    const verify = () => run(async () => {
        const { verifyTwoFaChallenge: r } = await gql('mutation($c:String!,$k:String!,$t:Boolean){ verifyTwoFaChallenge(challengeToken:$c, code:$k, trustDevice:$t){ token } }', { c: challenge!.token, k: code.trim(), t: trust });
        await finish(r.token);
    });
    const [emailed, setEmailed] = useState(false);
    // Settings > Auth Policy can turn "Send a code by email" off; asked when the code screen opens.
    const [fallback, setFallback] = useState(false);
    useEffect(() => { if (challenge?.method === 'totp') gql('{ twoFaOptions }').then((d) => setFallback(d.twoFaOptions?.allow_email_fallback === true)).catch(() => {}); }, [challenge]);
    const sendEmail = () => run(async () => { await gql('mutation($c:String!){ sendTwoFaEmailCode(challengeToken:$c) }', { c: challenge!.token }); setEmailed(true); });
    // The server answers the same whether or not the email has an account, so the app can't tell either.
    const sendReset = () => run(async () => {
        if (!who.includes('@')) throw new Error('Enter the email address of your account.');
        await gql('mutation($e:String!){ requestPasswordReset(email:$e) }', { e: who.trim() });
        setForgot('sent');
    });
    if (kid) return <Redirect href="/kid" />;
    if (signedIn) return <Redirect href={kind === 'family' ? '/family' : '/'} />;
    if (door === undefined) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
    // #34 After accepting, a new account signs straight in; an existing one signs in with its usual password.
    if (joining) return <JoinInvite onCancel={() => setJoining(false)} onJoined={(k, email, pw) => {
        setJoining(false); setDoor(k); setWho(email); setPass(pw ?? '');
        if (pw) signIn(email, pw);
    }} />;
    if (door === null && !notice) return (
        <View style={{ flex: 1, backgroundColor: C.bg, backgroundImage: 'linear-gradient(170deg, #2f5d50 0%, #3f7a69 55%, transparent 55.1%)' } as any}>
            <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 20, paddingTop: 48, maxWidth: 440, width: '100%', alignSelf: 'center' }}>
                <View style={{ alignSelf: 'flex-end' }}><LangToggle lang={lang} setLang={setLang} choices={choices} /></View>
                <View style={{ alignItems: 'center', marginTop: 40, gap: 6 }}>
                    <View style={{ width: 76, height: 76, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}><Text style={{ fontSize: 34 }}>📒</Text></View>
                    <Text style={{ color: '#fff', fontSize: fs(26), fontWeight: '800' }} accessibilityRole="header">Education Binder</Text>
                    <Text style={{ color: '#fff', opacity: 0.85, fontSize: fs(13) }}>Profile · Program · Progress · Portfolio</Text>
                </View>
                <View style={[s.card, { marginTop: 'auto', marginBottom: 24, alignItems: 'stretch' }]}>
                    <Text style={[s.h2, { textAlign: 'center' }]}>{w.welcome}</Text>
                    <Text style={[s.mute, { textAlign: 'center' }]}>{w.hint}</Text>
                    <Btn title={w.staff} onPress={() => setDoor('staff')} />
                    <Btn title={w.family} kind="ghost" onPress={() => setDoor('family')} />
                    <Text style={[s.mute, { textAlign: 'center' }]}>{w.invite} <Text accessibilityRole="link" onPress={() => setJoining(true)} style={{ color: C.brand, fontWeight: '700' }}>{w.join}</Text></Text>
                </View>
            </ScrollView>
        </View>
    );
    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
            <ScrollView contentContainerStyle={[s.screen, { justifyContent: 'center', maxWidth: 440, width: '100%', alignSelf: 'center' }]} keyboardShouldPersistTaps="handled">
                <View style={{ alignItems: 'center', gap: 6, marginBottom: 8 }}>
                    <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: C.brand, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.onBrand, fontSize: fs(26) }}>📒</Text></View>
                    <Text style={s.h1}>Education Binder</Text>
                    <Text style={s.mute}>{door ? (door === 'staff' ? w.staffIn : w.familyIn) : 'For school staff and families'}</Text>
                </View>
                {notice && <Text style={[s.mute, { backgroundColor: C.appBg, color: C.ink, padding: 10, borderRadius: 10 }]}>{notice}</Text>}
                <ErrorText message={error} />
                {challenge ? (
                    <View style={s.card}>
                        <Text style={s.h2}>2-step check</Text>
                        <Text style={s.mute}>{challenge.method === 'email' || emailed ? 'Enter the code we emailed you.' : 'Enter the code from your authenticator app, or a backup code.'}</Text>
                        {/* Not a number pad: backup codes have letters (a-f). */}
                        <Input value={code} onChangeText={setCode} autoFocus autoCapitalize="none" autoCorrect={false} autoComplete="one-time-code" accessibilityLabel="Code" />
                        <View style={[s.row, { justifyContent: 'space-between' }]}>
                            <Text style={[s.body, { flex: 1 }]}>Trust this device for 30 days</Text>
                            <Switch value={trust} onValueChange={setTrust} accessibilityLabel="Trust this device for 30 days" trackColor={{ true: C.brand }} />
                        </View>
                        <Text style={s.mute}>Only on your own device: for 30 days, signing in from this network won't ask for a code.</Text>
                        <Btn title="Verify" onPress={verify} busy={busy} />
                        {/* #33 Can't use the app: a code by email for this sign-in, or a backup code in the same box. */}
                        {challenge.method === 'totp' && (
                            <View style={{ gap: 4 }}>
                                <Text style={s.mute}>Can't use your app?</Text>
                                <View style={[s.row, { flexWrap: 'wrap' }]}>
                                    {fallback && <Text accessibilityRole="button" onPress={sendEmail} style={{ color: C.brand, fontWeight: '600', padding: 6 }}>Send a code by email</Text>}
                                    <Text accessibilityRole="button" onPress={() => setError('Type one of your backup codes in the box above. Each works once.')} style={{ color: C.brand, fontWeight: '600', padding: 6 }}>Use a backup code</Text>
                                </View>
                                {emailed && <Text style={{ color: C.pro }}>✓ We emailed a code to your address. It works for 10 minutes.</Text>}
                            </View>
                        )}
                        <Btn title="Back" kind="ghost" onPress={() => { setChallenge(null); setCode(''); setEmailed(false); }} />
                    </View>
                ) : forgot ? (
                    <View style={s.card}>
                        <Text style={s.h2}>Reset your password</Text>
                        {forgot === 'sent' ? (
                            <Text accessibilityRole="alert" style={s.body}>If that email has an account, a reset link is on its way. It works once, for 30 minutes. After a reset, your other devices are signed out.</Text>
                        ) : (
                            <>
                                <Text style={s.mute}>We'll email you a link to set a new password.</Text>
                                <Field label="Email"><Input value={who} onChangeText={setWho} autoCapitalize="none" autoComplete="email" keyboardType="email-address" /></Field>
                                <Btn title="Send reset link" onPress={sendReset} busy={busy} />
                            </>
                        )}
                        <Btn title="Back to sign in" kind="ghost" onPress={() => { setForgot(null); setError(null); }} />
                    </View>
                ) : (
                    <View style={s.card}>
                        <Field label="Email or username"><Input value={who} onChangeText={setWho} autoCapitalize="none" autoComplete="username" keyboardType="email-address" accessibilityLabel="Email or username" /></Field>
                        <Field label="Password"><Input value={pass} onChangeText={setPass} secureTextEntry autoComplete="current-password" onSubmitEditing={() => signIn()} accessibilityLabel="Password" /></Field>
                        <Btn title="Sign in" onPress={() => signIn()} busy={busy} />
                        <Btn title="Forgot password?" kind="ghost" onPress={() => { setForgot('ask'); setError(null); }} />
                        {door && <Btn title={w.other} kind="ghost" onPress={() => setDoor(null)} />}
                    </View>
                )}
            </ScrollView>
        </KeyboardAvoidingView>
    );
}
