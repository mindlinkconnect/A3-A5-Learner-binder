import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Image, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { errorCode, isNoAccess, slowListeners } from './api';
import { C, fs } from './theme';

const styles = () => StyleSheet.create({
    screen: { padding: 16, gap: 12, backgroundColor: C.bg, flexGrow: 1 },
    card: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 14, gap: 8 },
    h1: { fontSize: fs(22), fontWeight: '700', color: C.ink },
    h2: { fontSize: fs(15), fontWeight: '600', color: C.ink },
    body: { fontSize: fs(15), color: C.ink },
    mute: { fontSize: fs(13), color: C.mute },
    label: { fontSize: fs(12), color: C.mute, marginBottom: 4 },
    input: { borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: fs(15), color: C.ink, backgroundColor: C.card },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    sep: { borderTopWidth: 1, borderTopColor: C.line },
});
/** The shared styles at the current palette and text size; restyle() rebuilds them in place after applyPalette. */
export const s = styles();
export const restyle = () => { Object.assign(s, styles()); };

export function Btn({ title, onPress, kind = 'primary', busy, disabled, style }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; busy?: boolean; disabled?: boolean; style?: ViewStyle }) {
    const bg = kind === 'primary' ? C.brand : kind === 'danger' ? C.beg : C.card;
    const fg = kind === 'ghost' ? C.ink : C.onBrand;
    return (
        <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} disabled={busy || disabled}
            style={({ pressed }) => [{ backgroundColor: bg, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', borderWidth: kind === 'ghost' ? 1 : 0, borderColor: C.line, opacity: pressed || disabled ? 0.6 : 1, minHeight: 44 }, style]}>
            {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontWeight: '600', fontSize: fs(15) }}>{title}</Text>}
        </Pressable>
    );
}

/** A 44pt tap target that toggles (subject chips, 1–N ratings). */
export function Chip({ label, on, onPress, a11y, square }: { label: string; on: boolean; onPress: () => void; a11y?: string; square?: boolean }) {
    return (
        <Pressable accessibilityRole="button" accessibilityLabel={a11y ?? label} accessibilityState={{ selected: on }} onPress={onPress}
            style={{ minWidth: 44, minHeight: 44, paddingHorizontal: square ? 0 : 14, borderRadius: 10, borderWidth: 1, borderColor: on ? C.brand : C.line, backgroundColor: on ? C.brand : C.card, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: on ? C.onBrand : C.ink, fontSize: fs(15), fontWeight: on ? '600' : '400' }}>{label}</Text>
        </Pressable>
    );
}

// A Field's visible label is also its input's screen-reader label, unless the input names itself.
const FieldLabel = createContext<string | undefined>(undefined);
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <View><Text style={s.label}>{label}</Text><FieldLabel.Provider value={label}>{children}</FieldLabel.Provider></View>;
export const Input = (p: TextInputProps) => <TextInput placeholderTextColor={C.mute} accessibilityLabel={useContext(FieldLabel)} {...p} style={[s.input, p.multiline && { minHeight: 70, textAlignVertical: 'top' }, p.style]} />;
export const ErrorText = ({ message }: { message: string | null | undefined }) => (message ? <Text accessibilityRole="alert" style={{ color: C.beg, backgroundColor: C.begBg, padding: 10, borderRadius: 10, fontSize: fs(14) }}>{message}</Text> : null);
/** #92 Skeleton lines while loading: the shape of what's coming, softly pulsing, instead of a spinner. */
export function Loading() {
    const pulse = useRef(new Animated.Value(0.5)).current;
    useEffect(() => {
        const loop = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }), Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true })]));
        loop.start();
        return () => loop.stop();
    }, [pulse]);
    return (
        <Animated.View style={{ gap: 10, marginTop: 8, opacity: pulse }} accessible accessibilityRole="progressbar" accessibilityLabel="Loading">
            {['60%', '95%', '80%'].map((w, i) => <View key={i} style={{ height: i === 0 ? 18 : 12, width: w as any, borderRadius: 6, backgroundColor: C.line }} />)}
        </Animated.View>
    );
}

/** #91 An empty state that says what will appear and the first step, never a bare "nothing". */
export function Empty({ icon, title, hint, children }: { icon: string; title: string; hint: string; children?: ReactNode }) {
    return (
        <View style={{ alignItems: 'center', paddingVertical: 20, paddingHorizontal: 12, gap: 6 }}>
            <Text style={{ fontSize: 36 }} accessibilityElementsHidden importantForAccessibility="no">{icon}</Text>
            <Text style={[s.h2, { textAlign: 'center' }]}>{title}</Text>
            <Text style={[s.mute, { textAlign: 'center' }]}>{hint}</Text>
            {children ? <View style={{ gap: 8, marginTop: 6, alignSelf: 'stretch' }}>{children}</View> : null}
        </View>
    );
}

/**
 * #90 Not available for your role: calm, with a way to ask, and the same whether or not the record exists. Asking goes
 * to school IT as a problem report (they manage roles); nothing about the record is sent.
 */
export function NoAccess({ what }: { what?: string }) {
    return (
        <View style={s.card} accessibilityRole="alert">
            <Empty icon="🔒" title="Not available for your role" hint="This part of the Binder isn't open to your role. If you think you need it for your work, ask your administrator.">
                <Btn title="Ask for access" onPress={() => router.push({ pathname: '/help', params: { report: 'access', what: what ?? '' } })} />
                <Btn title="Go home" kind="ghost" onPress={() => router.replace('/')} />
            </Empty>
        </View>
    );
}

/** #92 A screen that couldn't load: what failed, its code, and a way to try again. A refusal for the role is #90 instead. */
export function LoadError({ message, what, onRetry }: { message: string; what?: string; onRetry?: () => void }) {
    if (isNoAccess(message)) return <NoAccess what={what} />;
    const code = errorCode(message);
    return (
        <View style={[s.card, { borderColor: C.beg }]} accessibilityRole="alert">
            <Text style={[s.h2, { color: C.beg }]}>⚠ Couldn't load {what ?? 'this'}</Text>
            <Text style={s.body}>{message}</Text>
            {code && <Text style={s.mute}>Error {code}{onRetry ? ' · tap to try again' : ''}</Text>}
            {onRetry && <Btn title="Try again" onPress={onRetry} />}
        </View>
    );
}

/** #92 Shown while a request has waited over 5 seconds. Entries are queued on the tablet, so nothing is lost. */
export function SlowBanner({ staff }: { staff: boolean }) {
    const [slow, setSlow] = useState(false);
    useEffect(() => { slowListeners.add(setSlow); return () => { slowListeners.delete(setSlow); }; }, []);
    if (!slow) return null;
    return (
        <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', top: 8, left: 12, right: 12, backgroundColor: C.appBg, borderColor: C.app, borderWidth: 1, borderRadius: 10, padding: 10 }}>
            <Text style={{ color: C.ink, fontSize: fs(13), textAlign: 'center' }}>Server is slow right now.{staff ? ' Your entries are saved on this device.' : ' Hang on…'}</Text>
        </View>
    );
}
export const initials = (name: string) => name.split(/\s+/).map((w) => w.charAt(0)).join('').slice(0, 2).toUpperCase();
/** Initials in a circle, or the person's photo (#56) when there is one. */
export const Avatar = ({ name, photo, size = 36 }: { name: string; photo?: string | null; size?: number }) => (
    photo ? <Image source={{ uri: photo }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.brand2 }} accessibilityLabel={`${name}'s photo`} />
        : <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.brand2, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.brand, fontWeight: '700', fontSize: fs(size * 0.36) }}>{initials(name)}</Text></View>
);
