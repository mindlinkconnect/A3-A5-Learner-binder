// #43 Help with #61/#62 guides and #64 Report a problem, the phone half of the web's Help.tsx (backend binder/help.ts).
// Problem reports carry the app version and device, never learner data: the server also replaces learners' names.
// Safety concerns are pointed to Log a concern, never to support.
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { gql } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useRules, type BinderRules } from '../lib/binder';
import { Btn, Chip, ErrorText, Input, Loading, s } from '../lib/ui';
import { BAND, C } from '../lib/theme';

type Guide = { id: string; title: string; minutes: number; steps?: string[]; body?: string[]; try?: [Href, string] };
const GUIDES: Guide[] = [
    { id: 'observe', title: 'Log an observation in 1 minute', minutes: 1, steps: ['On Today, tap Log observation on your class', 'Tap a learner in the list', 'Change only what differs from usual', 'Tap the rubric numbers, then Save · next learner'], try: ['/', 'Try it now'] },
    { id: 'classnote', title: 'One class note for every learner', minutes: 2, steps: ['On Today, open the class note', 'Write or dictate what happened, naming learners', 'Check each suggested entry: nothing is saved until you confirm', 'Save the ones you agree with'], try: ['/', 'Try it now'] },
    { id: 'bands', title: 'What do the A³ bands mean?', minutes: 2 },
    { id: 'concern', title: 'Log a concern about a child', minutes: 1, steps: ["Open the learner's page, or tap 🚩 on Today", 'Tap Log a concern', "Write what you saw and heard, in the child's words where you can", 'Send: it goes to the safeguarding lead at once, never as a draft'], try: ['/learners', 'Open Learners'] },
    { id: 'offline', title: 'Working offline', minutes: 1, body: ["Observations you log without a connection wait on the tablet: the chip on Today shows ⏳ and how many.", "They send by themselves when the tablet is back online. Tap the chip to see them, retry, or fix one the server didn't accept.", "Don't sign out while entries are waiting: signing out removes them from the tablet. More warns you first.", "A learner's scores and records aren't kept on the tablet, so their page needs a connection."] },
    { id: 'versions', title: 'Rule versions', minutes: 1, body: ['The scoring rules (band cut-offs, criteria, observation dropdowns) are data, not code: the school changes them on the web.', 'Each change becomes a new version. A closed quarter keeps the version it was scored with, so old scores never move.'] },
];
const SCREENS = ['Today', 'Log observations', 'Learners', 'Pacing', 'Kid mode', 'Family app', 'Access to a screen', 'Somewhere else'];
const device = `${Platform.OS === 'web' ? 'Web preview' : Platform.OS === 'ios' ? 'iOS' : 'Android'} ${Platform.Version ?? ''}`.trim();
const version = Constants.expoConfig?.version ?? '?';

export default function Help() {
    const { kind } = useAuth();
    const [q, setQ] = useState('');
    // A guide can be opened straight from elsewhere (the empty states' "Watch the 1-minute guide").
    const params = useLocalSearchParams<{ guide?: string; report?: string; what?: string }>();
    const [open, setOpen] = useState<string | null>(params.guide ?? null);
    // #90 "Ask for access" opens the report already filled in, so the person only has to send it.
    const [report, setReport] = useState(params.report === 'access');
    // Families get support and the safety note; the guides are for staff screens.
    const guides = kind === 'staff' ? GUIDES.filter((g) => !q.trim() || `${g.title} ${(g.steps ?? []).join(' ')} ${(g.body ?? []).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())) : [];
    const guide = GUIDES.find((g) => g.id === open);
    if (guide) return <GuideView g={guide} onBack={() => setOpen(null)} />;
    return (
        <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
            {kind === 'staff' && <>
                <Input accessibilityLabel="Search help" placeholder="🔍 Search help…" value={q} onChangeText={setQ} />
                <Text style={s.label}>Quick guides</Text>
                <View style={s.card}>
                    {guides.length === 0 ? <Text style={s.mute}>No guide matches. Report a problem below.</Text> : guides.map((g, i) => (
                        <Pressable key={g.id} onPress={() => setOpen(g.id)} accessibilityRole="button" accessibilityLabel={g.title}
                            style={({ pressed }) => [s.row, { paddingVertical: 10, minHeight: 44, opacity: pressed ? 0.6 : 1 }, i > 0 && s.sep]}>
                            <View style={{ flex: 1 }}><Text style={s.body}>{g.steps ? '▶' : '📖'} {g.title}</Text><Text style={s.mute}>{g.steps ? 'Step-by-step' : 'Guide'} · {g.minutes} min</Text></View>
                            <Text style={s.mute}>›</Text>
                        </Pressable>
                    ))}
                </View>
            </>}
            <Text style={s.label}>Get help</Text>
            {report ? <ReportProblem onDone={() => setReport(false)} preset={params.report === 'access' ? { screen: 'Access to a screen', what: `I need access to ${params.what || 'a screen'} for my work.` } : undefined} /> : (
                <View style={s.card}>
                    <Pressable onPress={() => setReport(true)} accessibilityRole="button" accessibilityLabel="🐞 Report a problem" style={({ pressed }) => [{ paddingVertical: 10, minHeight: 44, opacity: pressed ? 0.6 : 1 }]}>
                        <Text style={s.body}>🐞 Report a problem</Text><Text style={s.mute}>Adds the app version, no learner data</Text>
                    </Pressable>
                    <Text style={[s.mute, s.sep, { paddingTop: 10 }]}>💬 Messaging school IT is on the web (Help › Message school IT support).</Text>
                </View>
            )}
            <View style={[s.card, { backgroundColor: C.begBg, borderColor: C.beg }]} accessibilityLabel="Worried about a child's safety?">
                <Text style={[s.body, { fontWeight: '700', color: C.beg }]}>Worried about a child's safety?</Text>
                <Text style={s.body}>Don't use support. {kind === 'staff' ? 'Log a concern' : "Call the school's guidance office"} now.</Text>
                {kind === 'staff' && <Btn title="🚩 Log a concern" kind="danger" onPress={() => router.push('/concern')} />}
            </View>
        </ScrollView>
    );
}

/** #61 / #62: steps you can follow and try, or a short written guide. */
function GuideView({ g, onBack }: { g: Guide; onBack: () => void }) {
    const { rules } = useRules();
    return (
        <ScrollView contentContainerStyle={s.screen}>
            <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="← Help" style={{ minHeight: 44, justifyContent: 'center' }}><Text style={s.mute}>← Help · {g.minutes} min</Text></Pressable>
            <Text style={s.h1}>{g.title}</Text>
            {g.steps && <View style={s.card}>{g.steps.map((x, i) => (
                <View key={i} style={[s.row, { paddingVertical: 6 }, i > 0 && s.sep]}>
                    <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.brand2, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.brand, fontWeight: '700' }}>{i + 1}</Text></View>
                    <Text style={[s.body, { flex: 1 }]}>{x}</Text>
                </View>
            ))}</View>}
            {g.body?.map((p, i) => <Text key={i} style={s.body}>{p}</Text>)}
            {g.id === 'bands' && (rules ? <Bands rules={rules} /> : <Loading />)}
            {g.try && <Btn title={`${g.try[1]} →`} onPress={() => router.replace(g.try![0])} />}
        </ScrollView>
    );
}

/** #62: the bands in plain words, with the school's own cut-offs and a worked example. */
function Bands({ rules }: { rules: BinderRules }) {
    const n = rules.criteria.aptitude.length, max = n * rules.scale_max, b = rules.bands;
    const example = Array.from({ length: n }, (_, i) => (i === 0 ? rules.scale_max : Math.max(1, rules.scale_max - 1)));
    const sum = example.reduce((a, x) => a + x, 0), pct = Math.round((sum / max) * 100);
    const band = pct >= b.proficient_min_pct ? 'Proficient' : pct >= b.approaching_min_pct ? 'Approaching' : 'Beginner';
    const rows: [string, string][] = [['proficient', `${b.proficient_min_pct}% and up`], ['approaching', `${b.approaching_min_pct} to ${b.proficient_min_pct - 1}%`], ['beginner', `Below ${b.approaching_min_pct}%`]];
    return (
        <View style={{ gap: 10 }}>
            <Text style={s.body}>Each dimension (Aptitude, Attitude, Academic) has {n} criteria rated 1 to {rules.scale_max}. We add them up and divide by {max}.</Text>
            <View style={s.card}>{rows.map(([k, t], i) => (
                <View key={k} style={[s.row, { paddingVertical: 6 }, i > 0 && s.sep]}>
                    <Text style={{ width: 110, textAlign: 'center', fontWeight: '700', color: BAND[k]?.fg, backgroundColor: BAND[k]?.bg, borderRadius: 10, paddingVertical: 2, overflow: 'hidden' }}>{BAND[k]?.label ?? k}</Text>
                    <Text style={s.body}>{t}</Text>
                </View>
            ))}</View>
            <Text style={[s.body, { backgroundColor: C.brand2, padding: 10, borderRadius: 10, overflow: 'hidden' }]}>Example: ratings {example.join(', ')} = {sum} of {max} = {pct}%, {band}.</Text>
            <Text style={s.body}><Text style={{ fontWeight: '700' }}>A band describes the evidence, not the child.</Text> It never sets a personality or a safeguarding profile. Cut-offs can change with a new rule version; old scores keep the version they used.</Text>
        </View>
    );
}

/** #64: what happened and where; the app adds its version and device. Learners' names are removed before it's stored. */
function ReportProblem({ onDone, preset }: { onDone: () => void; preset?: { screen: string; what: string } }) {
    const [screen, setScreen] = useState(preset?.screen ?? 'Log observations');
    const [what, setWhat] = useState(preset?.what ?? '');
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const send = async () => {
        setBusy(true);
        try { setSent((await gql('mutation($i:JSON!){ reportBinderProblem(input:$i) }', { i: { screen, what, app_version: `mobile ${version}`, browser: device, page: null } })).reportBinderProblem.what); setError(null); }
        catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    if (sent != null) return (
        <View style={s.card}>
            <Text style={[s.body, { color: C.brand }]}>✓ Sent to school IT. This is what they see:</Text>
            <Text style={[s.body, { backgroundColor: C.bg, padding: 8, borderRadius: 8, overflow: 'hidden' }]}>{sent}</Text>
            <Btn title="Close" kind="ghost" onPress={onDone} />
        </View>
    );
    return (
        <View style={s.card} accessibilityLabel="Report a problem">
            <Text style={s.label}>Where did it happen?</Text>
            <View style={s.wrap}>{SCREENS.map((x) => <Chip key={x} label={x} on={screen === x} onPress={() => setScreen(x)} />)}</View>
            <Text style={s.label}>What happened?</Text>
            <Input accessibilityLabel="What happened?" multiline value={what} maxLength={3000} onChangeText={setWhat} />
            <Text style={s.mute}>✓ App {version} · {device}</Text>
            <Text style={s.mute}>✓ Learners' names in your text are replaced with [learner] before it's stored</Text>
            <Text style={s.mute}>✕ No learner records or notes are attached</Text>
            <ErrorText message={error} />
            <View style={s.row}><Btn title="Send report" busy={busy} disabled={!what.trim()} onPress={send} /><Btn title="Cancel" kind="ghost" onPress={onDone} /></View>
        </View>
    );
}
