// The family app's shared parts, ported from frontend/src/components/binder/Family.tsx: English/Filipino (#114), the
// guardian's children, a child picker, the report explainer (#116) and the password re-check for data requests (S1.4).
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FamilyTabs } from './TabBar';
import { router, useFocusEffect } from 'expo-router';
import { gql, session } from '../lib/api';
import { kv } from '../lib/storage';
import { Btn, ErrorText, Field, Input, LoadError, Loading, s } from '../lib/ui';
import { C, fs } from '../lib/theme';

export type Lang = 'en' | 'fil';
export type Child = { learner_id: string; first_name: string; grade: string | null; class_name: string | null; teacher: string | null; teacher_photo?: string | null; relationship: string; new_items: number; needs_privacy_notice: boolean };
export const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
export const FORM_NAMES: Record<string, string> = { mlcat: 'MLCAT wellbeing check-in', photos: 'Photos in the portfolio', class_updates: 'Photos in class updates', trips: 'Field trips', privacy: 'Privacy notice', profile: 'Learner profile' };

// The languages an administrator switched on and the default (Settings > General). The phone has English and Filipino;
// a default it doesn't have shows English.
type LangOptions = { enabled: string[]; default: string };
const PHONE: Lang[] = ['en', 'fil'];
let langOpts: LangOptions | null = null;
const loadLangOpts = (): Promise<LangOptions> => (langOpts ? Promise.resolve(langOpts)
    : gql('{ languageOptions }').then((d) => (langOpts = d.languageOptions as LangOptions)).catch(() => ({ enabled: ['en', 'fil'], default: 'en' })));
/** The phone's languages that are switched on, and the one to use when nobody chose. */
export function phoneLanguages(o: LangOptions): { choices: Lang[]; fallback: Lang } {
    const choices = PHONE.filter((l) => o.enabled.includes(l));
    return { choices: choices.length ? choices : ['en'], fallback: (choices as string[]).includes(o.default) ? (o.default as Lang) : choices[0] ?? 'en' };
}

/**
 * The chosen language. Kept on this device for screens before sign-in (the welcome page), and saved on the person's
 * account when signed in, so it's the same on the web and on another phone. Nobody chose (or a switched-off one): the
 * platform's default.
 */
export function useLang(): [Lang, (l: Lang) => void, Lang[]] {
    const [lang, set] = useState<Lang>('en');
    const [choices, setChoices] = useState<Lang[]>(PHONE);
    // Read again whenever a screen comes back into view, so a change shows at once.
    useFocusEffect(useCallback(() => {
        Promise.all([kv.get<Lang>('family.lang'), loadLangOpts()]).then(([kept, o]) => {
            const { choices: c, fallback } = phoneLanguages(o);
            setChoices(c); set(kept && c.includes(kept) ? kept : fallback);
        });
    }, []));
    return [lang, (l) => {
        set(l); kv.set('family.lang', l);
        if (session.token) gql('mutation($l:String){ updateProfile(language:$l) { id } }', { l }).catch(() => {});
    }, choices];
}
export function LangToggle({ lang, setLang, choices = PHONE }: { lang: Lang; setLang: (l: Lang) => void; choices?: Lang[] }) {
    // With only one language switched on there's nothing to choose.
    if (choices.length < 2) return null;
    return (
        // The mockup's small grey "EN | FIL" pill; the chosen one is filled.
        <View style={{ flexDirection: 'row', backgroundColor: C.line, borderRadius: 20, padding: 3, alignSelf: 'center' }} accessibilityRole="radiogroup" accessibilityLabel="Language">
            {([['en', 'EN', 'English'], ['fil', 'FIL', 'Filipino']] as const).filter(([k]) => choices.includes(k)).map(([k, short, l]) => (
                <Pressable key={k} accessibilityRole="radio" aria-checked={lang === k} accessibilityLabel={l} onPress={() => setLang(k)}
                    style={{ paddingHorizontal: 12, minHeight: 32, justifyContent: 'center', borderRadius: 17, backgroundColor: lang === k ? C.card : 'transparent' }}>
                    <Text style={{ color: lang === k ? C.ink : C.mute, fontSize: fs(12), fontWeight: '700' }}>{short}</Text>
                </Pressable>
            ))}
        </View>
    );
}

/** The guardian's children (familyHome) and which one is open. Reloads whenever the screen comes back into view. */
export function useChildren(initial?: string) {
    const [home, setHome] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [child, setChild] = useState<string | null>(initial ?? null);
    const reload = useCallback(() => gql('{ familyHome }').then((d) => { setHome(d.familyHome); setError(null); }).catch((e) => setError(e.message)), []);
    useFocusEffect(useCallback(() => { reload(); }, [reload]));
    const children: Child[] = home?.children ?? [];
    const current = children.find((c) => c.learner_id === child) ?? children[0] ?? null;
    return { home, error, children, current, pick: (id: string) => setChild(id), reload };
}
export function ChildPicker({ c }: { c: ReturnType<typeof useChildren> }) {
    if (c.children.length < 2) return null;
    return (
        <View style={s.wrap} accessibilityRole="tablist">
            {c.children.map((x) => {
                const on = c.current?.learner_id === x.learner_id;
                return <Pressable key={x.learner_id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => c.pick(x.learner_id)} style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, borderWidth: 1, borderColor: on ? C.brand : C.line, backgroundColor: on ? C.brand2 : C.card }}><Text style={{ color: C.ink, fontWeight: on ? '600' : '400' }}>{x.first_name}</Text></Pressable>;
            })}
        </View>
    );
}
/** Loading, errors, a paused link and no children look the same on every family screen. */
export function Gate({ c, children }: { c: ReturnType<typeof useChildren>; children: (child: Child) => ReactNode }) {
    if (!c.home) return c.error ? <LoadError message={c.error} what="your children" onRetry={c.reload} /> : <Loading />;
    if (!c.current) return (
        <View style={[s.card, { alignItems: 'center', paddingVertical: 32, gap: 10 }]}>
            <Text style={{ fontSize: fs(40) }} accessibilityElementsHidden importantForAccessibility="no">{c.home.paused ? '⏸️' : '👨‍👩‍👧'}</Text>
            <Text style={[s.h2, { textAlign: 'center' }]}>{c.home.paused ? 'Access paused' : 'No children linked yet'}</Text>
            <Text style={[s.mute, { textAlign: 'center', maxWidth: 300 }]}>{c.home.paused ? 'Your access to the family app is paused. Please contact the school office.' : "When the school links your child, you'll see their week, reports and forms here. The school sends you an invite."}</Text>
        </View>
    );
    return <>{children(c.current)}</>;
}

export function Explain({ ex, lang }: { ex: any; lang: Lang }) {
    const L = lang === 'fil' ? { short: 'Sa madaling salita', strong: 'Saan siya magaling', grow: 'Saan siya lumalago', home: 'Paano makakatulong sa bahay', ask: 'Mga tanong para sa guro' } : { short: 'In short', strong: 'Where they shine', grow: 'Where they are growing', home: 'How to help at home', ask: 'Questions for the teacher' };
    return (
        <View style={{ gap: 6 }}>
            <Text style={s.body}><Text style={{ fontWeight: '700' }}>{L.short}:</Text> {ex.in_short}</Text>
            {ex.strong && <Text style={s.body}>💪 <Text style={{ fontWeight: '700' }}>{L.strong}:</Text> {ex.strong}</Text>}
            {ex.growing && <Text style={s.body}>🌱 <Text style={{ fontWeight: '700' }}>{L.grow}:</Text> {ex.growing}</Text>}
            <Text style={s.body}>🏠 <Text style={{ fontWeight: '700' }}>{L.home}:</Text> {ex.home}</Text>
            <Text style={s.body}><Text style={{ fontWeight: '700' }}>{L.ask}:</Text> {ex.questions.join(' · ')}</Text>
            <Text style={s.mute}>{ex.note}</Text>
        </View>
    );
}

/** A sensitive action answers STEP_UP_REQUIRED until the password is re-entered (five minutes); run() asks and retries. */
export function useStepUp() {
    const [open, setOpen] = useState(false);
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const pending = useRef<{ fn: () => Promise<unknown>; resolve: (v: unknown) => void; reject: (e: unknown) => void } | null>(null);
    const run = <T,>(fn: () => Promise<T>): Promise<T> => fn().catch((e: any) => {
        if (!String(e?.message ?? '').startsWith('STEP_UP_REQUIRED')) throw e;
        return new Promise<T>((resolve, reject) => { pending.current = { fn, resolve: resolve as any, reject }; setPassword(''); setCode(''); setError(null); setOpen(true); });
    });
    const confirm = async () => {
        setBusy(true); setError(null);
        try {
            await gql('mutation($p:String!,$c:String){ stepUp(password:$p, code:$c) }', { p: password, c: code.trim() || null });
            setOpen(false);
            const p = pending.current!; pending.current = null;
            p.fn().then(p.resolve, p.reject);
        } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    };
    const cancel = () => { setOpen(false); pending.current?.reject(new Error('Cancelled')); pending.current = null; };
    const dialog = (
        <Modal visible={open} transparent animationType="fade" onRequestClose={cancel}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                <View style={[s.card, { width: '100%', maxWidth: 380 }]} accessibilityViewIsModal accessibilityLabel="Confirm it's you">
                    <Text style={s.h2}>🛡 Confirm it's you</Text>
                    <Text style={s.mute}>This is a sensitive action. Enter your password, and your authenticator code if you use one. It counts for five minutes.</Text>
                    <Field label="Password"><Input secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword} accessibilityLabel="Your password" /></Field>
                    <Field label="Authenticator or backup code (if you use one)"><Input keyboardType="number-pad" autoComplete="one-time-code" value={code} onChangeText={setCode} accessibilityLabel="Code" /></Field>
                    <ErrorText message={error} />
                    <View style={s.row}><Btn title="Confirm" onPress={confirm} busy={busy} disabled={!password} /><Btn title="Cancel" kind="ghost" onPress={cancel} /></View>
                </View>
            </View>
        </Modal>
    );
    return { run, dialog };
}

export function Check({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
    return (
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={label} onPress={onPress} style={[s.row, { alignItems: 'flex-start', minHeight: 44, paddingVertical: 6 }]}>
            <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: on ? C.brand : C.mute, backgroundColor: on ? C.brand : C.card, alignItems: 'center', justifyContent: 'center' }}>{on && <Text style={{ color: C.onBrand, fontWeight: '700' }}>✓</Text>}</View>
            <Text style={[s.body, { flex: 1 }]}>{label}</Text>
        </Pressable>
    );
}
// Colour names, not values: the palette changes with the dark theme.
export const STATUS: Record<string, [string, keyof typeof C, keyof typeof C]> = { sent: ['To sign', 'app', 'appBg'], signed: ['Signed', 'pro', 'proBg'], declined: ['Declined', 'mute', 'line'], withdrawn: ['Withdrawn', 'mute', 'line'], none: ['Not asked', 'mute', 'line'] };
export const Pill = ({ st }: { st: string }) => { const [l, fg, bg] = STATUS[st] ?? [st, 'mute', 'line']; return <Text style={{ color: C[fg], backgroundColor: C[bg], fontSize: fs(12), fontWeight: '600', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' }}>{l}</Text>; };

type Section = 'home' | 'calendar' | 'forms' | 'privacy';
/** The mockup's parent screen (binder-combined.html, "8 · Parent app"): a small line over a bold title, an optional
 *  control on the right, the page scrolling under it and the section tabs fixed at the bottom. */
export function FamilyShell({ at, kicker, title, right, children }: { at: Section; kicker: string; title: string; right?: ReactNode; children: ReactNode }) {
    const [unread, setUnread] = useState(0);
    useFocusEffect(useCallback(() => { gql('{ myNotificationsCount }').then((d) => setUnread(d.myNotificationsCount)).catch(() => {}); }, []));
    return (
        <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
            <ScrollView contentContainerStyle={[s.screen, { paddingTop: 8 }]} keyboardShouldPersistTaps="handled">
                <View style={[s.row, { justifyContent: 'space-between', marginBottom: 2 }]}>
                    {/* Notifications sit at the top left on every family screen, with the unread count. */}
                    <Pressable onPress={() => router.push('/notifications')} accessibilityRole="button" accessibilityLabel={`🔔 Notifications${unread ? `, ${unread} new` : ''}`}
                        style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                        <Text style={{ fontSize: fs(18) }}>🔔</Text>
                        {unread > 0 && <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: C.beg, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.card, fontSize: 10, fontWeight: '700' }}>{unread > 9 ? '9+' : unread}</Text></View>}
                    </Pressable>
                    <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: fs(12), color: C.mute }}>{kicker}</Text>
                        <Text style={{ fontSize: fs(22), fontWeight: '800', letterSpacing: -0.3, color: C.ink }} accessibilityRole="header">{title}</Text>
                    </View>
                    {right}
                </View>
                {children}
            </ScrollView>
            <FamilyTabs at={at} />
        </SafeAreaView>
    );
}

