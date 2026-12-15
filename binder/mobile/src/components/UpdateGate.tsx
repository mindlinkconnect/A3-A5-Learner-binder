// #93 Update required: the server names the oldest app version it still supports (BINDER_APP_MIN_VERSION). An older
// install shows "Update required by <date>" above every screen, then stops after the date until it's updated.
// Asked on start, on return to the foreground and every 5 minutes; offline or an older server: no banner, never a block.
import { useEffect, useState, type ReactNode } from 'react';
import { AppState, Linking, Platform, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { useAuth } from '../lib/auth';
import { updateState, type UpdateState, type VersionInfo } from '../lib/version';
import { Btn, s } from '../lib/ui';
import { C } from '../lib/theme';

const CHECK_MS = 5 * 60_000;
const CURRENT = Constants.expoConfig?.version ?? '0.0.0';

export function UpdateGate({ children }: { children: ReactNode }) {
    const { server } = useAuth();
    const [info, setInfo] = useState<VersionInfo | null>(null);
    const [state, setState] = useState<UpdateState>({ kind: 'ok' });
    useEffect(() => {
        if (!server) return;
        const check = () => fetch(`${server}/binder-app/version`).then((r) => (r.ok ? r.json() : null)).then((i: VersionInfo | null) => { setInfo(i); setState(updateState(i, CURRENT)); }).catch(() => {});
        check();
        const timer = setInterval(check, CHECK_MS);
        const sub = AppState.addEventListener('change', (st) => { if (st === 'active') check(); });
        return () => { clearInterval(timer); sub.remove(); };
    }, [server]);
    const store = Platform.OS === 'ios' ? info?.store.ios : Platform.OS === 'android' ? info?.store.android : null;
    const update = store ? <Btn title="Update" onPress={() => Linking.openURL(store)} /> : null;
    if (state.kind === 'required') return (
        <View style={[s.screen, { justifyContent: 'center', alignItems: 'center' }]}>
            <View style={[s.card, { maxWidth: 420, alignItems: 'center' }]}>
                <Text style={s.h1}>Update the app</Text>
                <Text style={[s.body, { textAlign: 'center' }]}>This version ({CURRENT}) no longer works with your school's server. Update to version {state.min} or later to keep going. Nothing on this device is lost.</Text>
                {update ?? <Text style={s.mute}>Update it from the app store, or ask your school's IT.</Text>}
            </View>
        </View>
    );
    return (
        <View style={{ flex: 1 }}>
            {state.kind === 'soon' && (
                <View accessibilityRole="alert" style={[s.row, { backgroundColor: C.appBg, paddingHorizontal: 16, paddingVertical: 8, justifyContent: 'space-between', flexWrap: 'wrap' }]}>
                    <Text style={[s.body, { flex: 1 }]}>Update required{state.by ? ` by ${state.by.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}` : ''} · v{state.min}</Text>
                    {update}
                </View>
            )}
            {children}
        </View>
    );
}
