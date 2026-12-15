// #37 Notifications: the same inbox as the web's bell. Tapping one marks it read and opens the matching screen in the
// app when there is one. Online only.
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { gql } from '../lib/api';
import { appRoute } from '../lib/route';
import { useAuth } from '../lib/auth';
import { StaffTabs } from '../components/TabBar';
import { Btn, Chip, Empty, ErrorText, Loading, s } from '../lib/ui';
import { C } from '../lib/theme';

type Item = { id: string; title: string; message: string; url: string | null; created_at: string; is_read: boolean };
type Tab = 'all' | 'mentions' | 'reviews';
// The mockup's All · Mentions · Reviews (#37). Mentions: someone wrote to you or about your learner (a learner asking to
// talk, Guidance's strategies, a booking, a family's moment). Reviews: something to check, or a check done on your work.
// shortcut: sorted by the notification's fixed title, since notifications carry no category; add one on the server
// if titles start to vary.
const MENTION = /asked to talk|strategies|conference was booked|moment from home|replied/i;
const REVIEW = /report|review|marked complete|returned|closes soon|practice observation|results arrived|data request|emergency access/i;
const tabOf = (n: Item): Tab | null => (MENTION.test(n.title) ? 'mentions' : REVIEW.test(n.title) ? 'reviews' : null);

export default function Notifications() {
    const { kind } = useAuth();
    const [rows, setRows] = useState<Item[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [tab, setTab] = useState<Tab>('all');
    const load = useCallback(async () => {
        setBusy(true);
        try { setRows((await gql('{ myNotifications(filter:"all", limit:50) { id title message url created_at is_read is_archived } }')).myNotifications.filter((n: Item & { is_archived: boolean }) => !n.is_archived)); setError(null); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    }, []);
    useFocusEffect(useCallback(() => { load(); }, [load]));
    const open = async (n: Item) => {
        if (!n.is_read) gql('mutation($id:String!){ markNotificationRead(id:$id) }', { id: n.id }).catch(() => {});
        setRows((r) => r?.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)) ?? r);
        const to = appRoute(n.url, kind === 'family');
        if (to) router.push(to as Href);
    };
    const readAll = async () => { try { await gql('mutation{ markAllNotificationsRead }'); load(); } catch (e) { setError((e as Error).message); } };
    const unread = rows?.filter((r) => !r.is_read).length ?? 0;
    const shown = tab === 'all' ? rows : rows?.filter((n) => tabOf(n) === tab);
    const count = (k: Tab) => rows?.filter((n) => tabOf(n) === k && !n.is_read).length ?? 0;
    return (
        <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.screen} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}>
            <ErrorText message={error} />
            {/* Families get few kinds of notification, so the filter is for staff. */}
            {kind === 'staff' && rows && rows.length > 0 && (
                <View style={s.wrap}>
                    {([['all', 'All'], ['mentions', 'Mentions'], ['reviews', 'Reviews']] as const).map(([k, l]) => (
                        <Chip key={k} label={k !== 'all' && count(k) ? `${l} · ${count(k)}` : l} a11y={l} on={tab === k} onPress={() => setTab(k)} />
                    ))}
                </View>
            )}
            {!rows || !shown ? (!error && <Loading />) : rows.length === 0 ? <View style={s.card}><Empty icon="🔔" title="You're all caught up" hint="No alerts right now" /></View> : (
                <>
                    {unread > 0 && <Btn title={`Mark all ${unread} as read`} kind="ghost" onPress={readAll} />}
                    {shown.length === 0 && <Text style={s.mute}>{tab === 'mentions' ? 'No mentions.' : 'Nothing to review.'}</Text>}
                    {shown.length > 0 && <View style={s.card}>
                        {shown.map((n, i) => (
                            <Pressable key={n.id} onPress={() => open(n)} accessibilityRole="button" accessibilityLabel={`${n.is_read ? '' : 'Unread: '}${n.title}`}
                                style={[{ paddingVertical: 10, gap: 2, minHeight: 44 }, i > 0 && s.sep]}>
                                <Text style={[s.body, !n.is_read && { fontWeight: '700' }]}>{!n.is_read && <Text style={{ color: C.brand }}>● </Text>}{n.title}</Text>
                                <Text style={s.body}>{n.message}</Text>
                                <Text style={s.mute}>{new Date(n.created_at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</Text>
                            </Pressable>
                        ))}
                    </View>}
                    <Text style={[s.mute, { textAlign: 'center' }]}>Safeguarding details never appear in notifications.</Text>
                </>
            )}
        </ScrollView>
        {/* Staff reach this as the Alerts tab (#1); families from the bell, so no tabs for them. */}
        {kind === 'staff' && <StaffTabs at="alerts" />}
        </View>
    );
}
