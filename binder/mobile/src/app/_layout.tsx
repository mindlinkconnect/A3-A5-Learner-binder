import { Fragment, useEffect, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '../lib/auth';
import { UpdateGate } from '../components/UpdateGate';
import { Tour } from '../components/Tour';
import { flush, watchConnection } from '../lib/queue';
import { Loading, SlowBanner } from '../lib/ui';
import { C, fs } from '../lib/theme';
import { DisplayProvider, useDisplay } from '../lib/display';

// #95 A push (fixed wording, no learner detail) shows as a banner; tapping it opens the notifications list, where the update is.
if (Platform.OS !== 'web') Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

function Routes() {
    // Not compiled: the React Compiler can't see the palette change in place (#25) and kept the old header colours.
    'use no memo';
    const { ready, signedIn, kind, kid } = useAuth();
    const { motionOff, dark } = useDisplay();
    const theme = { ...(dark ? DarkTheme : DefaultTheme), dark, colors: { primary: C.brand, background: C.bg, card: C.bg, text: C.ink, border: C.line, notification: C.beg } };
    const staff = !kid && signedIn && kind === 'staff', family = !kid && signedIn && kind === 'family';
    const home = kid ? '/kid' : !signedIn ? '/login' : kind === 'family' ? '/family' : '/';
    useEffect(() => { if (staff) { flush().catch(() => {}); return watchConnection(); } }, [staff]);
    useEffect(() => {
        if (Platform.OS === 'web') return;
        const sub = Notifications.addNotificationResponseReceivedListener(() => router.navigate(staff || family ? '/notifications' : home));
        return () => sub.remove();
    }, [home, staff, family]);
    if (!ready) return <Loading />;
    return (
        // The headers take their colours from the theme, which follows the palette (#25); each screen draws itself
        // again when the palette or text size changes (Redraw); reduce motion drops the slide between screens.
        <ThemeProvider value={theme}>
        <Stack screenLayout={({ children }) => <Redraw>{children}</Redraw>} screenOptions={{ headerTitleStyle: { fontSize: fs(17) }, animation: motionOff ? 'none' : 'default' }}>
            {/* Kid mode: the only screen the tablet can show until a teacher's PIN ends it. */}
            <Stack.Protected guard={!!kid} redirectTo={home}>
                <Stack.Screen name="kid" options={{ headerShown: false, gestureEnabled: false }} />
            </Stack.Protected>
            {/* Sign-in isn't guarded: it sends a signed-in account to its own home itself. A guard closing it would
                leave the router to pick the first open route by file name (Devices), not the right home. */}
            <Stack.Screen name="login" options={{ headerShown: false }} />
            {/* Staff: the Binder. */}
            <Stack.Protected guard={staff} redirectTo={home}>
                {/* The bottom tabs (#1): switching tabs replaces the screen, so no slide and no back arrow. */}
                <Stack.Screen name="index" options={{ title: 'Today', animation: 'none' }} />
                <Stack.Screen name="learners" options={{ title: 'Learners', animation: 'none' }} />
                <Stack.Screen name="pacing" options={{ title: 'Pacing', animation: 'none' }} />
                <Stack.Screen name="kid-start" options={{ title: 'Kid mode' }} />
                <Stack.Screen name="log/[classId]" options={{ title: 'Log observations' }} />
                <Stack.Screen name="learner/[id]" options={{ title: 'Learner' }} />
                <Stack.Screen name="concern" options={{ title: 'Log a concern', presentation: 'modal' }} />
                <Stack.Screen name="queue" options={{ title: 'Waiting to send' }} />
                <Stack.Screen name="note/[classId]" options={{ title: 'Class note' }} />
                <Stack.Screen name="conferences" options={{ title: 'Conferences' }} />
                <Stack.Screen name="search" options={{ title: 'Search' }} />
                <Stack.Screen name="lesson/[id]" options={{ title: 'Lesson' }} />
                <Stack.Screen name="attention" options={{ title: 'Needs attention' }} />
                <Stack.Screen name="portfolio" options={{ title: 'Portfolio' }} />
                <Stack.Screen name="ce" options={{ title: 'My CE modules' }} />
            </Stack.Protected>
            {/* Guardians: the family app, their own children only (checked by the server). */}
            <Stack.Protected guard={family} redirectTo={home}>
                {/* FamilyShell draws the mockup's own header and bottom tabs. */}
                <Stack.Screen name="family/index" options={{ title: 'My children', headerShown: false, animation: 'none' }} />
                <Stack.Screen name="family/calendar" options={{ title: 'Calendar', headerShown: false, animation: 'none' }} />
                <Stack.Screen name="family/forms" options={{ title: 'Forms', headerShown: false, animation: 'none' }} />
                <Stack.Screen name="family/privacy" options={{ title: 'Privacy & data', headerShown: false, animation: 'none' }} />
                <Stack.Screen name="family/moment" options={{ title: 'Share a moment' }} />
            </Stack.Protected>
            <Stack.Protected guard={staff || family} redirectTo={home}>
                <Stack.Screen name="devices" options={{ title: 'Devices' }} />
                <Stack.Screen name="more" options={{ title: 'More', animation: 'none' }} />
                <Stack.Screen name="notifications" options={{ title: 'Notifications', animation: 'none' }} />
                <Stack.Screen name="account" options={{ title: 'Account & security' }} />
                <Stack.Screen name="help" options={{ title: 'Help' }} />
                <Stack.Screen name="my-privacy" options={{ title: 'Privacy & my data' }} />
                <Stack.Screen name="switch-role" options={{ title: 'Switch role', presentation: 'modal' }} />
            </Stack.Protected>
        </Stack>
        {(staff || family) && <SlowBanner staff={staff} />}
        {(staff || family) && <Tour kind={staff ? 'staff' : 'family'} />}
        </ThemeProvider>
    );
}

/** A screen's content, mounted again after a display change so its styles are read afresh (it keeps its route). */
function Redraw({ children }: { children: ReactNode }) {
    return <Fragment key={useDisplay().drawn}>{children}</Fragment>;
}

export default function RootLayout() {
    return <DisplayProvider><AuthProvider><Bar /><UpdateGate><Routes /></UpdateGate></AuthProvider></DisplayProvider>;
}
function Bar() {
    return <StatusBar style={useDisplay().dark ? 'light' : 'dark'} />;
}
