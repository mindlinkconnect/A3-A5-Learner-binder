// #39 Account & security: #56 edit profile, #57 change password, #58 2-step sign-in, #59 backup codes. The same
// mutations as the web's profile page; the server checks every rule (password history, company 2-step policy).
import { useCallback, useEffect, useState } from 'react';
import { Image, Platform, ScrollView, Share, Switch, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { router, useFocusEffect } from 'expo-router';
import { gql, session } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Avatar, Btn, Chip, ErrorText, Field, Input, LoadError, Loading, s } from '../lib/ui';
import { TEXT_SIZES, useDisplay } from '../lib/display';
import { LangToggle, useLang, useStepUp } from '../components/family';
import { C } from '../lib/theme';

type Me = { email: string; first_name: string | null; last_name: string | null; display_name?: string | null; mobileNumber: string | null; two_fa_enabled: boolean; two_fa_method: string | null };
type Sec = { two_fa_required: boolean; backup_codes_left: number };

const Done = ({ text }: { text: string | null }) => (text ? <Text accessibilityRole="alert" style={{ color: C.pro }}>✓ {text}</Text> : null);

export default function Account() {
    const { kind } = useAuth();
    const [me, setMe] = useState<Me | null>(null);
    const [sec, setSec] = useState<Sec | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(() => gql('{ me { email first_name last_name display_name mobileNumber two_fa_enabled two_fa_method } myAccountSecurity { two_fa_required backup_codes_left } }')
        .then((d) => { setMe(d.me); setSec(d.myAccountSecurity); }).catch((e) => setError(e.message)), []);
    useFocusEffect(useCallback(() => { load(); }, [load]));
    if (!me || !sec) return <ScrollView contentContainerStyle={s.screen}>{error ? <LoadError message={error} what="your account" onRetry={() => { setError(null); load(); }} /> : <Loading />}</ScrollView>;
    return (
        <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
            <Profile me={me} onSaved={load} staff={kind === 'staff'} />
            <Password />
            <TwoStep me={me} sec={sec} onChange={load} />
            <SignOutOthers />
            {kind === 'staff' && <Reminder />}
            <Language staff={kind === 'staff'} />
            <DisplayCard />
        </ScrollView>
    );
}

/**
 * #56 Your photo: chosen from the phone (or taken), cropped square, sent through the private file store; it shows on
 * your profile and in More. Nothing is kept on the phone after it's sent.
 */
function Photo({ name, staff }: { name: string; staff: boolean }) {
    const [url, setUrl] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(() => { gql('{ myPhotoUrl }').then((d) => setUrl(d.myPhotoUrl ? (d.myPhotoUrl.startsWith('/') ? `${session.server}${d.myPhotoUrl}` : d.myPhotoUrl) : null)).catch(() => {}); }, []);
    useEffect(() => { load(); }, [load]);
    const pick = async (camera: boolean) => {
        setError(null);
        if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return setError('Allow the camera in Settings to take a photo.');
        const r = await (camera ? ImagePicker.launchCameraAsync({ quality: 0.8, allowsEditing: true, aspect: [1, 1] }) : ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: true, aspect: [1, 1] }));
        if (r.canceled) return;
        const a = r.assets[0];
        setBusy(true);
        try {
            const body: Blob = Platform.OS === 'web' ? a.file! : new File(a.uri);
            const mime = a.mimeType ?? 'image/jpeg';
            const t = (await gql('mutation($i:JSON!){ startProfilePhotoUpload(input:$i) }', { i: { file_name: a.fileName ?? 'photo.jpg', mime_type: mime, size: body.size } })).startProfilePhotoUpload;
            const res = await fetch(`${session.server}${t.url}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body });
            if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `Upload failed (${res.status})`);
            if (Platform.OS !== 'web') { try { new File(a.uri).delete(); } catch { /* already gone */ } }
            load();
        } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    };
    const remove = async () => { try { await gql('mutation{ removeProfilePhoto }'); setUrl(null); } catch (e) { setError((e as Error).message); } };
    return (
        <View style={{ gap: 6 }}>
            <View style={s.row}>
                <Avatar name={name} photo={url} size={64} />
                <View style={{ gap: 4, flex: 1 }}>
                    <View style={s.wrap}>
                        <Btn title="📷 Change photo" kind="ghost" busy={busy} onPress={() => pick(false)} />
                        {Platform.OS !== 'web' && <Btn title="Take one" kind="ghost" onPress={() => pick(true)} />}
                    </View>
                    {url && <Text accessibilityRole="button" onPress={remove} style={{ color: C.beg, fontWeight: '600', paddingVertical: 4 }}>Remove photo</Text>}
                    {staff && <Text style={s.mute}>Families of your classes see it beside your name.</Text>}
                </View>
            </View>
            <ErrorText message={error} />
        </View>
    );
}

function Profile({ me, onSaved, staff }: { me: Me; onSaved: () => void; staff: boolean }) {
    const [f, setF] = useState({ first_name: me.first_name ?? '', last_name: me.last_name ?? '', mobile_number: me.mobileNumber ?? '', display_name: me.display_name ?? '' });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const save = async () => {
        setBusy(true); setError(null); setDone(null);
        try {
            await gql(staff ? 'mutation($f:String,$l:String,$m:String,$d:String){ updateProfile(first_name:$f, last_name:$l, mobile_number:$m, display_name:$d) { id } }' : 'mutation($f:String,$l:String,$m:String){ updateProfile(first_name:$f, last_name:$l, mobile_number:$m) { id } }',
                { f: f.first_name.trim(), l: f.last_name.trim(), m: f.mobile_number.trim() || null, ...(staff ? { d: f.display_name.trim() } : {}) }); setDone('Saved'); onSaved(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    };
    return (
        <View style={s.card}>
            <Text style={s.h2}>Profile</Text>
            <Photo name={`${me.first_name ?? ''} ${me.last_name ?? ''}`.trim() || me.email} staff={staff} />
            <Text style={s.mute}>{me.email}</Text>
            <Field label="First name"><Input value={f.first_name} onChangeText={(v) => setF({ ...f, first_name: v })} autoComplete="given-name" accessibilityLabel="First name" /></Field>
            <Field label="Last name"><Input value={f.last_name} onChangeText={(v) => setF({ ...f, last_name: v })} autoComplete="family-name" accessibilityLabel="Last name" /></Field>
            {/* #56 Staff choose how families see them ("Teacher Ana"); empty = first and last name. */}
            {staff && <Field label="Name learners and families see"><Input value={f.display_name} onChangeText={(v) => setF({ ...f, display_name: v })} maxLength={60} placeholder={`Teacher ${f.first_name || 'Ana'}`} accessibilityLabel="Name learners and families see" /></Field>}
            {staff && <Text style={[s.mute, { marginTop: -6 }]}>Shown in the family app: your child's teacher, conferences and the calendar. Leave it empty to show {`${f.first_name} ${f.last_name}`.trim() || 'your full name'}.</Text>}
            <Field label="Mobile number"><Input value={f.mobile_number} onChangeText={(v) => setF({ ...f, mobile_number: v })} keyboardType="phone-pad" autoComplete="tel" accessibilityLabel="Mobile number" /></Field>
            <ErrorText message={error} /><Done text={done} />
            <Btn title="Save profile" onPress={save} busy={busy} disabled={!f.first_name.trim() || !f.last_name.trim()} />
        </View>
    );
}

type PwCheck = { min_length: number; history_kept: number; length_ok: boolean; current_ok: boolean; history_ok: boolean | null; leak_ok: boolean | null };
/** One rule of the live checklist: ✓ met, ✕ not met, · not known yet (with why). */
const Rule = ({ ok, text, wait }: { ok: boolean | null; text: string; wait?: string }) => (
    <Text style={{ fontSize: 13, color: ok === true ? C.pro : ok === false ? C.beg : C.mute }} accessibilityLabel={`${text}: ${ok === true ? 'yes' : ok === false ? 'no' : wait ?? 'not checked yet'}`}>
        {ok === true ? '✓' : ok === false ? '✕' : '·'} {text}{ok === null && wait ? ` (${wait})` : ''}
    </Text>
);

function Password() {
    const [f, setF] = useState({ current: '', next: '', again: '' });
    // #57 The rules, checked as the person types: length here, the rest on the server after a short pause.
    const [check, setCheck] = useState<PwCheck | null>(null);
    useEffect(() => {
        if (!f.next) { setCheck(null); return; }
        const t = setTimeout(() => { gql('query($c:String!,$n:String!){ checkNewPassword(current_password:$c, new_password:$n) }', { c: f.current, n: f.next }).then((d) => setCheck(d.checkNewPassword)).catch(() => setCheck(null)); }, 600);
        return () => clearTimeout(t);
    }, [f.current, f.next]);
    const min = check?.min_length ?? 10;
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const save = async () => {
        if (f.next !== f.again) return setError("The new passwords don't match.");
        setBusy(true); setError(null); setDone(null);
        try { await gql('mutation($c:String!,$n:String!){ changePassword(current_password:$c, new_password:$n) }', { c: f.current, n: f.next }); setF({ current: '', next: '', again: '' }); setDone('Password changed. Your other devices were signed out.'); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    };
    return (
        <View style={s.card}>
            <Text style={s.h2}>Change password</Text>
            <Field label="Current password"><Input value={f.current} onChangeText={(v) => setF({ ...f, current: v })} secureTextEntry autoComplete="current-password" accessibilityLabel="Current password" /></Field>
            <Field label="New password"><Input value={f.next} onChangeText={(v) => setF({ ...f, next: v })} secureTextEntry autoComplete="new-password" accessibilityLabel="New password" /></Field>
            {f.next.length > 0 && (
                <View style={{ gap: 2 }} accessibilityLiveRegion="polite">
                    <Rule ok={f.next.length >= min} text={`At least ${min} characters`} />
                    <Rule ok={check?.history_ok ?? null} text={`Not one of your last ${check?.history_kept ?? 5} passwords`} wait={!f.current ? 'enter your current password to check' : check && !check.current_ok ? 'the current password above is not right' : undefined} />
                    <Rule ok={check?.leak_ok ?? null} text="Not found in known leaked passwords" wait={f.next.length < min ? 'checked once it is long enough' : undefined} />
                </View>
            )}
            <Field label="New password again"><Input value={f.again} onChangeText={(v) => setF({ ...f, again: v })} secureTextEntry autoComplete="new-password" accessibilityLabel="New password again" /></Field>
            {f.again.length > 0 && <Rule ok={f.again === f.next} text={f.again === f.next ? 'Matches' : "Doesn't match yet"} />}
            {/* #57 The mockup's "Sign out other devices · Recommended". The server always does it on a password change, so it's
                shown as on and locked rather than as a switch that could be turned off. */}
            <View style={[s.row, { justifyContent: 'space-between' }]} accessible accessibilityLabel="Sign out other devices: always on. This device stays signed in.">
                <View style={{ flex: 1 }}><Text style={s.body}>Sign out other devices</Text><Text style={s.mute}>Always done when the password changes. This device stays signed in.</Text></View>
                <Switch value disabled trackColor={{ true: C.brand }} accessibilityLabel="Sign out other devices (always on)" />
            </View>
            <ErrorText message={error} /><Done text={done} />
            <Btn title="Change password" onPress={save} busy={busy} disabled={!f.current || !f.next || !f.again} />
        </View>
    );
}

/** The phone's share sheet (copy, save to notes or files, print); a browser without one copies to the clipboard. */
async function keepCodes(codes: string[]): Promise<string | null> {
    const text = ['Education Binder backup codes. Each works once.', '', ...codes].join('\n');
    try { await Share.share({ message: text, title: 'Backup codes' }); return null; } catch { /* no share sheet here */ }
    try { await (globalThis as any).navigator?.clipboard?.writeText(text); return 'Copied to the clipboard.'; } catch { return null; }
}

function TwoStep({ me, sec, onChange }: { me: Me; sec: Sec; onChange: () => void }) {
    const [setup, setSetup] = useState<{ secret: string; qrCodeDataUrl: string } | null>(null);
    const [code, setCode] = useState('');
    const [codes, setCodes] = useState<string[] | null>(null);
    const [saved, setSaved] = useState<string | null>(null);
    // #58 Moving to a new phone: the new key, held by the server as pending until the new app's code is confirmed.
    const [move, setMove] = useState<{ secret: string; qrCodeDataUrl: string; pending: string } | null>(null);
    const [moveCode, setMoveCode] = useState('');
    const [moved, setMoved] = useState(false);
    const step = useStepUp();
    // Which methods the administrator allows (Settings > Auth Policy).
    const [opts, setOpts] = useState<{ allow_totp: boolean; allow_email_2fa: boolean; backup_code_count: number } | null>(null);
    useEffect(() => { gql('{ twoFaOptions }').then((d) => setOpts(d.twoFaOptions)).catch(() => {}); }, []);
    const totpOk = !opts || opts.allow_totp, emailOk = !opts || opts.allow_email_2fa;
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const run = async (fn: () => Promise<unknown>) => { setBusy(true); setError(null); try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
    const start = () => run(async () => { setSetup((await gql('mutation{ generateTotpSecret { secret qrCodeDataUrl } }')).generateTotpSecret); });
    const confirm = () => run(async () => { await gql('mutation($c:String!){ confirmTotp(code:$c) }', { c: code.trim() }); setSetup(null); setCode(''); setCodes((await gql('mutation{ generateBackupCodes }')).generateBackupCodes); onChange(); });
    const email = () => run(async () => { await gql('mutation{ setTwoFa(enabled:true, method:"email") }'); onChange(); });
    const off = () => run(async () => { await gql(me.two_fa_method === 'totp' ? 'mutation{ disableTotp }' : 'mutation{ setTwoFa(enabled:false) }'); setCodes(null); onChange(); });
    const startMove = () => run(async () => { setMoved(false); setMove(await step.run(async () => (await gql('mutation{ startAuthenticatorMove }')).startAuthenticatorMove)); });
    const finishMove = () => run(async () => { await step.run(() => gql('mutation($p:String!,$c:String!){ finishAuthenticatorMove(pending:$p, code:$c) }', { p: move!.pending, c: moveCode.trim() })); setMove(null); setMoveCode(''); setMoved(true); });
    const fresh = () => run(async () => { setCodes((await gql('mutation{ generateBackupCodes }')).generateBackupCodes); onChange(); });
    return (
        <View style={s.card}>
            <Text style={s.h2}>2-step sign-in</Text>
            {me.two_fa_enabled ? (
                <>
                    <Text style={s.body}>On · {me.two_fa_method === 'totp' ? 'authenticator app' : 'code by email'}. Backup codes left: {sec.backup_codes_left}.</Text>
                    {codes && (
                        <View style={{ backgroundColor: C.brand2, borderRadius: 10, padding: 12, gap: 4 }}>
                            <Text style={s.body}>Your backup codes. Write them down or save them somewhere safe: they are shown only this once, and each works once.</Text>
                            <Text selectable style={[s.body, { fontFamily: 'monospace' }]} accessibilityLabel="Backup codes">{codes.join('   ')}</Text>
                            {/* #59 Copy or save them outside the app (a password manager, a note, a printout), never in it. */}
                            <Btn title="⎘ Copy or save the codes" kind="ghost" onPress={() => keepCodes(codes).then((m) => m && setSaved(m))} />
                            {saved && <Text style={{ color: C.pro }}>✓ {saved}</Text>}
                        </View>
                    )}
                    {me.two_fa_method === 'totp' && totpOk && (move ? (
                        <View style={{ gap: 8, borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12 }} accessibilityLabel="Move to a new authenticator">
                            <Text style={s.h2}>New phone?</Text>
                            <Text style={s.body}>On the new phone, scan this with the authenticator app (or type the key). Then enter the code it shows. Your old app keeps working until you finish.</Text>
                            <Image source={{ uri: move.qrCodeDataUrl }} style={{ width: 180, height: 180, alignSelf: 'center' }} accessibilityLabel="QR code for the new authenticator app" />
                            <Text selectable style={[s.mute, { fontFamily: 'monospace', textAlign: 'center' }]}>{move.secret}</Text>
                            <Field label="Code from the new app"><Input value={moveCode} onChangeText={setMoveCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} accessibilityLabel="Code from the new app" /></Field>
                            <View style={s.row}><Btn title="Finish the move" onPress={finishMove} busy={busy} disabled={moveCode.trim().length !== 6} /><Btn title="Cancel" kind="ghost" onPress={() => { setMove(null); setMoveCode(''); }} /></View>
                        </View>
                    ) : <Btn title="📱 Move to a new authenticator" kind="ghost" onPress={startMove} busy={busy} />)}
                    {moved && <Text style={{ color: C.pro }}>✓ Moved. Sign-in codes now come from the new phone; the old app no longer works.</Text>}
                    {step.dialog}
                    <ErrorText message={error} />
                    <View style={s.wrap}>
                        <Btn title="Make new backup codes" kind="ghost" onPress={fresh} busy={busy} />
                        {!sec.two_fa_required && <Btn title="Turn off" kind="ghost" onPress={off} busy={busy} />}
                    </View>
                    {sec.two_fa_required && <Text style={s.mute}>Your school requires 2-step sign-in for your role, so it stays on.</Text>}
                </>
            ) : setup ? (
                <>
                    <Text style={s.body}>Scan this with an authenticator app, or type the key into it. Then enter the 6-digit code it shows.</Text>
                    <Image source={{ uri: setup.qrCodeDataUrl }} style={{ width: 180, height: 180, alignSelf: 'center' }} accessibilityLabel="QR code for the authenticator app" />
                    <Text selectable style={[s.mute, { fontFamily: 'monospace', textAlign: 'center' }]}>{setup.secret}</Text>
                    <Field label="Code from the app"><Input value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} accessibilityLabel="Code from the app" /></Field>
                    <ErrorText message={error} />
                    <View style={s.row}><Btn title="Turn on" onPress={confirm} busy={busy} disabled={code.trim().length !== 6} /><Btn title="Cancel" kind="ghost" onPress={() => setSetup(null)} /></View>
                </>
            ) : (
                <>
                    <Text style={s.body}>Off. With it on, signing in also needs a code, so a stolen password isn't enough.</Text>
                    <ErrorText message={error} />
                    <View style={s.wrap}>
                        {totpOk && <Btn title="Use an authenticator app" onPress={start} busy={busy} />}
                        {emailOk && <Btn title="Use codes by email" kind={totpOk ? 'ghost' : 'primary'} onPress={email} busy={busy} />}
                    </View>
                </>
            )}
        </View>
    );
}

type Prefs = { reminder_on: boolean; reminder_time: string; safety_flags_locked: boolean };

/** #25 the daily logging reminder (sent by the server on school days, only if nothing is logged yet), as on the web's Settings. */
/**
 * #39 Sign out of all devices except this one: their sessions end on the server at once. Unsent entries and drafts stay
 * on those devices and send after the next sign-in there. A lost tablet should be wiped instead (Devices).
 */
function SignOutOthers() {
    const [asking, setAsking] = useState(false);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const go = async () => {
        setBusy(true); setError(null);
        try {
            const n = (await gql('mutation { revokeOtherLoginSessions }')).revokeOtherLoginSessions as number;
            setDone(n ? `Signed out of ${n} other device${n === 1 ? '' : 's'}.` : 'No other device was signed in.'); setAsking(false);
        } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    };
    return (
        <View style={s.card}>
            <Text style={s.h2}>Signed-in devices</Text>
            <Text style={s.mute}>This device stays signed in. On the others, anything not yet sent stays on the device and sends after signing in there again.</Text>
            <ErrorText message={error} /><Done text={done} />
            {asking ? (
                <View style={s.row}><Btn title="Sign out the others" kind="danger" busy={busy} onPress={go} /><Btn title="Cancel" kind="ghost" onPress={() => setAsking(false)} /></View>
            ) : <Btn title="Sign out of all other devices" kind="ghost" onPress={() => { setAsking(true); setDone(null); }} />}
            <Text accessibilityRole="link" onPress={() => router.push('/devices')} style={{ color: C.brand, fontWeight: '600', paddingVertical: 4 }}>Lost a tablet? Wipe it in Devices ›</Text>
        </View>
    );
}

function Reminder() {
    const [p, setP] = useState<Prefs | null>(null);
    const [time, setTime] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const [tries, setTries] = useState(0);
    useFocusEffect(useCallback(() => { gql('{ binderPrefs }').then((d) => { setP(d.binderPrefs); setTime(d.binderPrefs.reminder_time); }).catch((e) => setError(e.message)); }, [tries]));
    const save = async (patch: Partial<Prefs>) => {
        setError(null); setDone(null);
        try {
            const next = (await gql('mutation($i:JSON!){ saveBinderPrefs(input:$i) }', { i: { reminder_on: p!.reminder_on, reminder_time: time.trim(), ...patch, tz_offset: -new Date().getTimezoneOffset() } })).saveBinderPrefs;
            setP(next); setTime(next.reminder_time); setDone('Saved');
        } catch (e) { setError((e as Error).message); }
    };
    if (!p) return error ? <LoadError message={error} what="reminder settings" onRetry={() => { setError(null); setTries((n) => n + 1); }} /> : null;
    return (
        <View style={s.card}>
            <Text style={s.h2}>Notifications</Text>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={[s.body, { flex: 1 }]}>Daily logging reminder</Text>
                <Switch value={p.reminder_on} onValueChange={(v) => save({ reminder_on: v })} accessibilityLabel="Daily logging reminder" trackColor={{ true: C.brand }} />
            </View>
            <Text style={s.mute}>School days, only if you have nothing logged yet that day.</Text>
            <Field label="Reminder time (24-hour, like 14:45)"><Input value={time} onChangeText={setTime} onBlur={() => time !== p.reminder_time && save({})} keyboardType="numbers-and-punctuation" maxLength={5} /></Field>
            {p.safety_flags_locked && <Text style={s.body}>Safety flags: always on for your role 🔒</Text>}
            <ErrorText message={error} />
            <Done text={done} />
        </View>
    );
}

/** #25 Display, on this device only. */
function DisplayCard() {
    const { display, setDisplay } = useDisplay();
    const themes = [['phone', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']] as const;
    return (
        <View style={s.card}>
            <Text style={s.h2}>Display</Text>
            <Text style={s.label}>Theme</Text>
            <View style={s.wrap}>{themes.map(([k, l]) => <Chip key={k} label={l} a11y={`Theme: ${l}`} on={display.theme === k} onPress={() => setDisplay({ ...display, theme: k })} />)}</View>
            <Text style={s.label}>Text size (your phone's text size applies too)</Text>
            <View style={s.wrap}>{TEXT_SIZES.map((t) => <Chip key={t} label={`${Math.round(t * 100)}%`} a11y={`Text size ${Math.round(t * 100)}%`} on={display.text === t} onPress={() => setDisplay({ ...display, text: t })} />)}</View>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={[s.body, { flex: 1 }]}>Reduce motion</Text>
                <Switch value={display.reduceMotion} onValueChange={(v) => setDisplay({ ...display, reduceMotion: v })} accessibilityLabel="Reduce motion" trackColor={{ true: C.brand }} />
            </View>
            <Text style={s.mute}>No sliding between screens. On by itself when your phone's reduce-motion setting is on.</Text>
        </View>
    );
}

/** #25 Language · Wika, on this device; the same choice as the family app's toggle. */
function Language({ staff }: { staff: boolean }) {
    const [lang, setLang, choices] = useLang();
    return (
        <View style={s.card}>
            <Text style={s.h2}>Language · Wika</Text>
            <LangToggle lang={lang} setLang={setLang} choices={choices} />
            {choices.length < 2 && <Text style={s.mute}>Your school uses {lang === 'fil' ? 'Filipino' : 'English'} for the app.</Text>}
            <Text style={s.mute}>{staff ? 'Filipino shows in the greeting on Today, beside English in the observation choices, and in the family app. The rest of the staff screens are in English for now.' : "For your children's pages, forms and report guides."}</Text>
        </View>
    );
}
