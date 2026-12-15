// #44 Learners tab: the whole class at a glance, last observed and the three A³ bands as small chips, with filters for
// who hasn't been logged today and who needs attention, and Sort (name, longest since observed, most support first). Tapping one opens the A³ page (#3). Online only, like #3:
// bands aren't kept on the tablet. The server decides who appears (a teacher's classes, a care team's learners).
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { gql } from '../lib/api';
import { Avatar, Chip, ErrorText, Input, Loading, s } from '../lib/ui';
import { BAND, C, fs } from '../lib/theme';
import { StaffTabs } from '../components/TabBar';

type Row = { id: string; first_name: string; last_name: string; preferred_name: string | null; last_observed: string | null; bands?: Record<'aptitude' | 'attitude' | 'academic', string | null> | null };
type Home = { classes: { learners: { learner_id: string; logged: unknown }[] }[]; attention: { learner_id: string }[] };

const DIMS = [['aptitude', 'Apt'], ['attitude', 'Att'], ['academic', 'Aca']] as const;
type Sort = 'name' | 'gap' | 'support';
const SORTS: [Sort, string][] = [['name', 'Name A–Z'], ['gap', 'Longest since observed'], ['support', 'Most support first']];
const RANK: Record<string, number> = { beginner: 2, approaching: 1, proficient: 0 };
/** Most support first: more Beginner, then Approaching bands; learners with no scores yet come last. */
const supportOf = (r: Row) => (r.bands ? DIMS.reduce((n, [d]) => n + (RANK[r.bands![d] ?? ''] ?? 0) * 10, 0) : -1);
const byName = (a: Row, b: Row) => `${a.preferred_name || a.first_name} ${a.last_name}`.localeCompare(`${b.preferred_name || b.first_name} ${b.last_name}`);
/** observed_on is a day, not a time: "Today", "Yesterday", "5 days ago". */
function lastSeen(day: string | null) {
    if (!day) return 'Not observed yet';
    const days = Math.round((Date.parse(new Date().toISOString().slice(0, 10)) - Date.parse(day.slice(0, 10))) / 86_400_000);
    return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
}

export default function Learners() {
    const [rows, setRows] = useState<Row[] | null>(null);
    const [home, setHome] = useState<Home | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [q, setQ] = useState('');
    const [filter, setFilter] = useState<'all' | 'notToday' | 'attention'>('all');
    const [sort, setSort] = useState<Sort>('name');
    const [sorting, setSorting] = useState(false);
    const load = useCallback(async () => {
        setBusy(true);
        try { const d = await gql('{ binderLearners(status: "active") binderHome }'); setRows(d.binderLearners); setHome(d.binderHome); setError(null); }
        catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    }, []);
    useFocusEffect(useCallback(() => { load(); }, [load]));

    const loggedToday = useMemo(() => new Set(home?.classes.flatMap((c) => c.learners.filter((l) => l.logged).map((l) => l.learner_id)) ?? []), [home]);
    const attention = useMemo(() => new Set(home?.attention.map((a) => a.learner_id) ?? []), [home]);
    const all = rows ?? [];
    const notToday = all.filter((r) => !loggedToday.has(r.id));
    const flagged = all.filter((r) => attention.has(r.id));
    const needle = q.trim().toLowerCase();
    const shown = (filter === 'notToday' ? notToday : filter === 'attention' ? flagged : all)
        .filter((r) => !needle || `${r.preferred_name ?? ''} ${r.first_name} ${r.last_name}`.toLowerCase().includes(needle))
        .sort((a, b) => sort === 'gap' ? (a.last_observed ?? '').localeCompare(b.last_observed ?? '') || byName(a, b)
            : sort === 'support' ? supportOf(b) - supportOf(a) || byName(a, b) : byName(a, b));
    const nameOf = (r: Row) => `${r.preferred_name || r.first_name} ${r.last_name.charAt(0)}.`;

    return (
        <View style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}>
                <Input value={q} onChangeText={setQ} placeholder="🔍 Find a learner" accessibilityLabel="Find a learner" autoCorrect={false} />
                <View style={[s.row, { justifyContent: 'flex-end', marginTop: -4 }]}>
                    <Pressable onPress={() => setSorting(!sorting)} accessibilityRole="button" accessibilityState={{ expanded: sorting }} accessibilityLabel={`Sort, now ${SORTS.find(([k]) => k === sort)![1]}`} style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 4 }}>
                        <Text style={{ color: C.brand, fontWeight: '600', fontSize: fs(13) }}>Sort · {SORTS.find(([k]) => k === sort)![1]} {sorting ? '▴' : '▾'}</Text>
                    </Pressable>
                </View>
                {sorting && <View style={s.wrap} accessibilityRole="radiogroup">{SORTS.map(([k, l]) => <Chip key={k} label={l} on={sort === k} onPress={() => { setSort(k); setSorting(false); }} />)}</View>}
                <View style={s.wrap}>
                    <Chip label={`All · ${all.length}`} a11y="All learners" on={filter === 'all'} onPress={() => setFilter('all')} />
                    <Chip label={`Not logged today · ${notToday.length}`} a11y="Not logged today" on={filter === 'notToday'} onPress={() => setFilter('notToday')} />
                    <Chip label={`Needs attention · ${flagged.length}`} a11y="Needs attention" on={filter === 'attention'} onPress={() => setFilter('attention')} />
                </View>
                <ErrorText message={error} />
                {!rows ? (!error && <Loading />) : shown.length === 0 ? (
                    <View style={[s.card, { alignItems: 'center', paddingVertical: 24 }]}><Text style={s.mute}>{all.length === 0 ? 'Learners appear here once you are given a class.' : 'Nobody here right now.'}</Text></View>
                ) : (
                    <View style={[s.card, { paddingVertical: 4, gap: 0 }]}>
                        {shown.map((r, i) => (
                            <Pressable key={r.id} onPress={() => router.push(`/learner/${r.id}`)} accessibilityRole="link" accessibilityLabel={`${nameOf(r)}, ${lastSeen(r.last_observed)}`}
                                style={({ pressed }) => [s.row, { paddingVertical: 10, minHeight: 56, opacity: pressed ? 0.6 : 1 }, i > 0 && s.sep]}>
                                <Avatar name={`${r.first_name} ${r.last_name}`} />
                                <View style={{ flex: 1 }}>
                                    <Text style={[s.body, { fontWeight: '600' }]}>{nameOf(r)}{attention.has(r.id) ? ' ⚠️' : ''}</Text>
                                    <Text style={[s.mute, { fontSize: fs(12) }]}>{loggedToday.has(r.id) ? 'Logged today' : lastSeen(r.last_observed)}</Text>
                                </View>
                                {/* Bands only where the server shows them (undefined = not this person's learner; null = no entries yet). */}
                                {r.bands === undefined ? null : !r.bands ? <Text style={[s.mute, { fontSize: fs(12) }]}>New</Text> : (
                                    <View style={[s.row, { gap: 4 }]}>
                                        {DIMS.map(([d, short]) => {
                                            const b = BAND[r.bands![d] ?? ''];
                                            return <Text key={d} accessibilityLabel={`${short}: ${b?.label ?? 'no score'}`} style={{ fontSize: fs(11), fontWeight: '700', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, overflow: 'hidden', color: b?.fg ?? C.mute, backgroundColor: b?.bg ?? C.line }}>{short}</Text>;
                                        })}
                                    </View>
                                )}
                            </Pressable>
                        ))}
                    </View>
                )}
                <Text style={[s.mute, { textAlign: 'center' }]}>Tap a learner for their A³ page. Profiles are never shown in the list.</Text>
            </ScrollView>
            <StaffTabs at="learners" />
        </View>
    );
}
