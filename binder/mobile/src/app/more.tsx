// #40 More: who you are (with Switch ⇄), then the screens that aren't on the tabs. Staff get Teaching and Account
// sections; families their own list. Curriculum and reports are on the web, so they're listed as such.
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useCallback, useState } from 'react';
import Constants from 'expo-constants';
import { useFocusEffect } from 'expo-router';
import { gql, session } from '../lib/api';
import { router, type Href } from 'expo-router';
import { pending } from '../lib/queue';
import { useAuth } from '../lib/auth';
import { useAccess } from '../lib/access';
import { FamilyTabs, StaffTabs } from '../components/TabBar';
import { Avatar, Btn, s } from '../lib/ui';
import { C, fs } from '../lib/theme';

type Item = [string, string, Href | null];

export default function More() {
    const { kind, home, signOut } = useAuth();
    const can = useAccess(kind === 'family' ? 'family' : 'binder');
    const [leaving, setLeaving] = useState(0);
    // The header (#40): name, then what this account is here (the classes taught, or whose parent), and the CE count.
    const [who, setWho] = useState<{ name: string; detail: string; photo?: string | null } | null>(null);
    const [ce, setCe] = useState<string | null>(null);
    useFocusEffect(useCallback(() => {
        gql('{ me { first_name last_name } myPhotoUrl }').then(async ({ me, myPhotoUrl }) => {
            const photo = myPhotoUrl ? (myPhotoUrl.startsWith('/') ? `${session.server}${myPhotoUrl}` : myPhotoUrl) : null;
            const name = [me?.first_name, me?.last_name].filter(Boolean).join(' ');
            const detail = kind === 'staff'
                ? await gql('{ binderHome }').then(({ binderHome: h }) => (h.classes.length ? `Teacher · ${h.classes.map((c: any) => c.name).join(', ')}` : 'School staff')).catch(() => 'School staff')
                : await gql('{ familyHome }').then(({ familyHome: h }) => (h.children.length ? `Family app · Parent of ${h.children.map((c: any) => c.first_name).join(' & ')}` : 'Family app')).catch(() => 'Family app');
            setWho({ name, detail, photo });
        }).catch(() => {});
        if (kind === 'staff') gql('{ binderCeTeacher }').then(({ binderCeTeacher: c }) => setCe(c.total ? `${c.approved}/${c.total}` : null)).catch(() => setCe(null));
    }, [kind]));
    // Notifications aren't listed: staff have the Alerts tab, families the bell on their screens.
    const teaching: Item[] = kind === 'staff' ? [
        // Each row shows only when the role can read its route (Security → Roles And Permission).
        ...([
            ['/binder', ['🔍 Search', 'Learners, evidence and lessons in your classes', '/search']],
            ['/binder/portfolio', ['🗂 Portfolio', 'Every piece from your classes; approve and share', '/portfolio']],
            ['/binder/ce', ['🎓 My CE modules', ce ? `${ce} complete` : 'Your continuing education', ce !== null ? '/ce' : null]],
            ['/binder/conferences', ['🗓 Conferences', 'Open times, see who booked, prep notes', '/conferences']],
            ['/binder/curriculum', ['📚 Curriculum & standards', 'On the web', null]],
            ['/binder/reports', ['📄 Reports', 'On the web', null]],
        ] as [string, Item][]).filter(([path]) => can(path)).map(([, row]) => row),
    ] : [];
    const account: Item[] = [
        ['👤 Account & security', 'Profile, password, 2-step sign-in, signed-in devices', '/account'],
        ['⚙️ Settings', 'Language, display, reminders', '/account'],
        ['📱 Devices', 'Where you are signed in; wipe a lost one', '/devices'],
        // #42 Families have Privacy on their own tab; staff ask about their own data here.
        // shortcut: cast until expo-router's typed routes regenerate (they do when `expo start` next runs).
        ...(kind === 'staff' ? [['🛡 Privacy & my data', 'A copy, a correction or a deletion of your own data', '/my-privacy' as unknown as Href] as Item] : []),
        ...(kind !== 'staff' || can('/binder/help') ? [['❓ Help & support', kind === 'staff' ? 'Quick guides, report a problem' : 'Report a problem', '/help'] as Item] : []),
    ];
    const list = (rows: Item[]) => (
        <View style={s.card}>
            {rows.map(([title, hint, href], i) => (
                <Pressable key={title} disabled={!href} onPress={() => href && router.push(href)} accessibilityRole={href ? 'link' : 'text'} accessibilityLabel={title}
                    style={({ pressed }) => [s.row, { paddingVertical: 12, minHeight: 44, opacity: pressed ? 0.6 : href ? 1 : 0.6 }, i > 0 && s.sep]}>
                    <View style={{ flex: 1 }}>
                        <Text style={[s.body, { fontWeight: '600' }]}>{title}</Text>
                        <Text style={s.mute}>{hint}</Text>
                    </View>
                    {href ? <Text style={s.mute}>›</Text> : null}
                </Pressable>
            ))}
        </View>
    );
    return (
        <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.screen}>
            {who && (
                <View style={[s.card, s.row]}>
                    <Avatar name={who.name || '?'} photo={who.photo} />
                    <View style={{ flex: 1 }}>
                        <Text style={[s.body, { fontWeight: '700' }]}>{who.name}</Text>
                        <Text style={s.mute} numberOfLines={2}>{who.detail}</Text>
                    </View>
                    {/* #36 Only a staff account can also be a parent's (the school links it to their child). */}
                    {home === 'staff' && <Text accessibilityRole="button" accessibilityLabel="Switch role" onPress={() => router.push('/switch-role')} style={{ color: C.brand, fontWeight: '700', padding: 8 }}>Switch ⇄</Text>}
                </View>
            )}
            {teaching.length > 0 && <><Text style={s.label}>Teaching</Text>{list(teaching)}</>}
            <Text style={s.label}>Account</Text>
            {list(account)}
            {/* Sign out lives here for everyone (the mockup's home screens have no room for it). Staff are warned first
                when entries logged offline haven't reached the server: signing out removes them from the tablet. */}
            {leaving > 0 ? (
                <View style={[s.card, { borderColor: C.beg }]}>
                    <Text style={s.body}>{leaving} entr{leaving === 1 ? "y hasn't" : "ies haven't"} reached the server yet. Signing out removes {leaving === 1 ? 'it' : 'them'} from this tablet.</Text>
                    <View style={s.row}><Btn title="Stay signed in" onPress={() => setLeaving(0)} /><Btn title="Sign out anyway" kind="danger" onPress={() => signOut()} /></View>
                </View>
            ) : <Btn title="Sign out" kind="ghost" onPress={async () => { const n = kind === 'staff' ? await pending() : 0; n ? setLeaving(n) : signOut(); }} />}
            <Text style={[s.mute, { textAlign: 'center', fontSize: fs(12) }]}>Education Binder · v{Constants.expoConfig?.version ?? '?'}{'\n'}Everything else (records, school setup, IT messages) is on the web.</Text>
        </ScrollView>
        {kind === 'family' ? <FamilyTabs at="more" /> : <StaffTabs at="more" />}
        </View>
    );
}
