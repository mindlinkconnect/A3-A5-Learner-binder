// #1 Teacher home and #24 needs attention, from the same binderHome query as the web's Today. Offline, only the
// class lists come from the tablet's copy; talk requests and attention reasons are shown online only.
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { gql, mine } from '../lib/api';
import { StaffTabs } from '../components/TabBar';
import { CeCard } from '../components/CeCard';
import { useAccess } from '../lib/access';
import { useLang, type Lang } from '../components/family';
import { cached, keyLabel } from '../lib/binder';
import { flush, useQueue } from '../lib/queue';
import { Avatar, Btn, Empty, ErrorText, LoadError, Loading, s } from '../lib/ui';
import { Caseload, ConcernsToMe, FlagAlerts, SchoolOverview, type Overview } from '../components/Roles';
import { C, fs } from '../lib/theme';

type Learner = { learner_id: string; name: string; logged: { subject: string | null; at: string } | null; summative_due?: { title: string; on: string } | null };
type Reason = { kind: 'gap'; days: number | null } | { kind: 'drop'; dimension: string; from: number; to: number } | { kind: 'feelings'; count: number } | { kind: 'plan'; goals: string[] };
type Home = {
    first_name: string | null;
    last_name?: string | null;
    term: { label: string; theme: string | null; locked: boolean; week: number; weeks: number; prev_label: string | null } | null;
    classes: { id: string; name: string; learners: Learner[] }[];
    attention: { learner_id: string; name: string; reasons: Reason[] }[];
    talk: { id: string; learner_id: string; name: string; mood: string; at: string }[];
    overview: Overview | null;
    tasks?: { withdrawn: unknown[]; summatives: { entered: number; total: number }[]; coverage: { seen: number; total: number } };
};
const MOOD: Record<string, string> = { happy: '😀', okay: '🙂', worried: '😟', sad: '😢', angry: '😠', tired: '😴' };
// #1 In Filipino the mockup's "Magandang umaga, Teacher Ana" (with tanghali for the noon hour), set in Account & security.
const greeting = (lang: Lang, name: string | null) => {
    const h = new Date().getHours();
    if (lang === 'fil') return `${h < 12 ? 'Magandang umaga' : h < 13 ? 'Magandang tanghali' : h < 18 ? 'Magandang hapon' : 'Magandang gabi'}${name ? `, Teacher ${name}` : ''}`;
    return `${h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}${name ? `, ${name}` : ''}`;
};
const weekday = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString([], { weekday: 'short' });
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const reasonText = (r: Reason, prev: string | null) => r.kind === 'gap' ? (r.days == null ? 'Never observed' : `No observation in ${r.days} days`)
    : r.kind === 'plan' ? `Plan goal needs attention: ${r.goals.join(', ')}`
    : r.kind === 'feelings' ? `Checked in worried, sad or angry ${r.count} times this week`
    : `${keyLabel(r.dimension)} ${r.from} → ${r.to}${prev ? ` since ${prev}` : ''}`;

export default function Today() {
    // Buttons for saves the role can't make aren't offered (Security → Roles And Permission: create or update). Log a
    // concern always shows: it's the safety path, and the server still decides.
    const can = useAccess('binder');
    const [lang] = useLang();
    const queue = useQueue();
    const wide = useWindowDimensions().width >= 768;
    const [d, setD] = useState<Home | null>(null);
    const [offline, setOffline] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [unit, setUnit] = useState<{ title: string | null; approaches: string[] } | null>(null);
    const load = useCallback(async () => {
        setBusy(true);
        try {
            flush().catch(() => {});
            // The tablet keeps class lists only: talk requests and attention reasons are never stored on it.
            const r = await cached<Home>(mine('home'), async () => (await gql('{ binderHome }')).binderHome, (h) => ({ ...h, talk: [], attention: [], overview: null, tasks: undefined }));
            setD(r.data); setOffline(r.offline); setError(null);
            const first = r.data.classes[0];
            if (!r.offline && first && r.data.term) gql('query($c:ID!){ binderPacing(class_id:$c) }', { c: first.id }).then(({ binderPacing: p }) => setUnit({
                title: p.units.find((u: any) => u.now)?.title ?? null,
                approaches: [...new Set<string>(p.week?.days.flatMap((x: any) => x.lessons.map((l: any) => l.approach)) ?? [])].map((a) => a.charAt(0).toUpperCase() + a.slice(1)),
            })).catch(() => setUnit(null));
        } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    }, []);
    useFocusEffect(useCallback(() => { load(); }, [load]));
    const answered = async (id: string) => { try { await gql('mutation($id:ID!){ handleBinderTalk(id:$id) }', { id }); load(); } catch (e) { setError((e as Error).message); } };

    if (!d) return <View style={{ flex: 1 }}><ScrollView contentContainerStyle={s.screen}>{error ? <LoadError message={error} what="Today" onRetry={load} /> : <Loading />}</ScrollView><StaffTabs at="today" /></View>;
    const all = d.classes.flatMap((c) => c.learners);
    const waiting = queue.filter((q) => !q.error).length, refused = queue.length - waiting;

    const classes = d.classes.length === 0 ? (
        <View style={s.card}><Text style={s.mute}>You aren't on a class's staff yet. A manager adds you under Classes on the web.</Text></View>
    ) : d.classes.map((c) => (
        <View key={c.id} style={s.card}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
                <View style={{ flex: 1 }}>
                    <Text style={s.h2}>Today's learners · {c.name}</Text>
                    <Text style={s.mute}>{c.learners.filter((l) => l.logged).length} of {c.learners.length} logged</Text>
                </View>
                <SyncChip offline={offline} waiting={waiting} refused={refused} />
            </View>
            {c.learners.length === 0 && <Text style={s.mute}>No learners in this class yet.</Text>}
            {c.learners.map((l, i) => (
                <Pressable key={l.learner_id} onPress={() => router.push(`/learner/${l.learner_id}`)} accessibilityRole="link" accessibilityLabel={l.name}
                    style={[s.row, { paddingVertical: 8, minHeight: 44 }, i > 0 && s.sep]}>
                    <Avatar name={l.name} />
                    <View style={{ flex: 1 }}>
                        <Text style={s.body}>{l.name}</Text>
                        <Text style={s.mute}>{l.logged ? `Logged ${time(l.logged.at)}${l.logged.subject ? ` · ${l.logged.subject}` : ''}` : l.summative_due ? `Summative due ${weekday(l.summative_due.on)} · ${l.summative_due.title}` : 'Not yet logged'}</Text>
                    </View>
                    {/* #1 A summative still to enter this week shows as "Due", unless the learner is logged today. */}
                    {!l.logged && l.summative_due ? <Text style={{ fontSize: fs(11), fontWeight: '700', color: C.app, backgroundColor: C.appBg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' }}>Due</Text>
                        : <Text style={{ color: l.logged ? C.pro : C.mute, fontSize: fs(18) }}>{l.logged ? '✓' : '—'}</Text>}
                </Pressable>
            ))}
            <View style={s.row}>
                {can.save('observation') && !d.term?.locked && c.learners.length > 0 && <Btn title={`Log ${c.name}`} kind="ghost" style={{ flex: 1 }} onPress={() => router.push(`/log/${c.id}`)} />}
                {can.save('classNote') && !offline && !d.term?.locked && c.learners.length > 0 && <Btn title="📝 Class note" kind="ghost" onPress={() => router.push(`/note/${c.id}`)} />}
                {can.save('kid') && !offline && c.learners.length > 0 && <Btn title="😊 Kid mode" kind="ghost" onPress={() => router.push({ pathname: '/kid-start', params: { classId: c.id, name: c.name } })} />}
            </View>
        </View>
    ));
    const attention = !offline && (
        <View style={s.card}>
            <Pressable onPress={() => router.push('/attention')} accessibilityRole="link" accessibilityLabel="Needs attention, see all" style={[s.row, { justifyContent: 'space-between', minHeight: 32 }]}>
                <Text style={s.h2}>⚠️ Needs attention</Text>
                <Text style={{ color: C.brand, fontWeight: '600', fontSize: fs(13) }}>See all{(() => { const n = (d.tasks?.withdrawn.length ?? 0) + (d.tasks?.summatives.filter((x) => x.entered < x.total).length ?? 0) + queue.filter((q) => q.error).length; return n ? ` · ${n} more` : ''; })()} ›</Text>
            </Pressable>
            <Text style={s.mute}>A reason to look closer, not a conclusion.</Text>
            {d.attention.length === 0 ? <Text style={s.mute}>Nobody right now.{all.length > 0 ? ` ${all.filter((l) => l.logged).length} of ${all.length} logged today.` : ''}</Text>
                : d.attention.map((a, i) => (
                    <Pressable key={a.learner_id} onPress={() => router.push(`/learner/${a.learner_id}`)} accessibilityRole="link" style={[s.row, { paddingVertical: 8, alignItems: 'flex-start' }, i > 0 && s.sep]}>
                        <Avatar name={a.name} />
                        <View style={{ flex: 1 }}>
                            <Text style={s.body}>{a.name}</Text>
                            {a.reasons.map((r, k) => <Text key={k} style={{ fontSize: fs(13), color: r.kind === 'gap' ? C.app : C.beg }}>{reasonText(r, d.term?.prev_label ?? null)}</Text>)}
                        </View>
                    </Pressable>
                ))}
        </View>
    );
    return (
        <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.screen} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}>
            {/* #1 header: the greeting small, the class as the title, and the initials (Account & security). A concern
                stays one tap away (#23: there is always a way to raise one); Sign out lives in More. */}
            <View style={[s.row, { justifyContent: 'space-between' }]}>
                <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: fs(12), color: C.mute }}>{greeting(lang, d.first_name)}</Text>
                    <Text style={{ fontSize: fs(22), fontWeight: '800', letterSpacing: -0.3, color: C.ink }} accessibilityRole="header">{d.classes.map((c) => c.name).join(' · ') || 'Your day at a glance'}</Text>
                </View>
                {all.length > 0 && !offline && (
                    <Pressable onPress={() => router.push('/concern')} accessibilityRole="button" accessibilityLabel="🚩 Log a concern"
                        style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: C.begBg, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                        <Text style={{ fontSize: fs(18) }}>🚩</Text>
                    </Pressable>
                )}
                <Pressable onPress={() => router.push('/account')} accessibilityRole="button" accessibilityLabel="Account & security"
                    style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: C.brand2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                    <Text style={{ color: C.brand, fontWeight: '700', fontSize: fs(14) }}>{initials(d.first_name, d.last_name)}</Text>
                </Pressable>
            </View>
            {/* Offline and the send queue show as the sync chip on each class (#1). */}
            <ErrorText message={error} />
            {!offline && <FlagAlerts />}
            <ThemeCard term={d.term} unit={unit} />
            {/* #91 A first week: nobody in the teacher's classes has been observed yet. */}
            {!offline && all.length > 0 && d.classes[0]?.learners.length > 0 && all.every((l) => d.attention.some((a) => a.learner_id === l.learner_id && a.reasons.some((r) => r.kind === 'gap' && r.days == null))) && (
                <View style={s.card}>
                    <Empty icon="🌱" title="No observations yet" hint="Start with one learner. It takes about a minute.">
                        {can.save('observation') && <Btn title="＋ Log first observation" onPress={() => router.push(`/log/${d.classes[0].id}`)} />}
                        <Btn title="▶ Watch the 1-minute guide" kind="ghost" onPress={() => router.push({ pathname: '/help', params: { guide: 'observe' } })} />
                    </Empty>
                </View>
            )}
            {d.classes.length === 1 && !d.term?.locked && d.classes[0].learners.length > 0 && can.save('observation') && (
                <Btn title="＋ Log observation · ~2 min" onPress={() => router.push(`/log/${d.classes[0].id}`)} />
            )}
            {!offline && d.talk.length > 0 && (
                <View style={[s.card, { borderColor: C.app, backgroundColor: C.appBg }]}>
                    <Text style={s.h2}>✋ Asked to talk to a grown-up</Text>
                    <Text style={s.mute}>From Kid mode check-ins. Only you see these.</Text>
                    {d.talk.map((t) => (
                        <View key={t.id} style={[s.row, { paddingVertical: 6 }]}>
                            <Text style={{ fontSize: fs(26) }} accessibilityLabel={`Feeling ${t.mood}`}>{MOOD[t.mood] ?? '🙂'}</Text>
                            <View style={{ flex: 1 }}><Text style={s.body} onPress={() => router.push(`/learner/${t.learner_id}`)}>{t.name}</Text><Text style={s.mute}>{new Date(t.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</Text></View>
                            {can.save('talk') && <Btn title="I've talked with them" kind="ghost" onPress={() => answered(t.id)} />}
                        </View>
                    ))}
                </View>
            )}
            {!offline && <><ConcernsToMe /><Caseload /></>}
            {!offline && d.overview && <SchoolOverview o={d.overview} />}
            {wide ? (
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                    <View style={{ flex: 3, gap: 12 }}>{classes}</View>
                    <View style={{ flex: 2, gap: 12 }}>{attention}{!offline && <CeCard />}</View>
                </View>
            ) : <>{classes}{attention}{!offline && <CeCard />}</>}
        </ScrollView>
        <StaffTabs at="today" />
        </View>
    );
}

/** #1 The quarter's theme card: the mockup's green gradient, kept the same in dark mode (white text passes AA on both
 *  ends). The unit and approaches come from pacing when online; without them it still shows the quarter and week. */
function ThemeCard({ term, unit }: { term: Home['term']; unit: { title: string | null; approaches: string[] } | null }) {
    const tiny = { color: '#cfe3da', fontSize: fs(11), fontWeight: '600' as const };
    return (
        <View style={{ backgroundColor: '#2f5d50', backgroundImage: 'linear-gradient(135deg, #2f5d50, #4a8573)', borderRadius: 16, padding: 16, gap: 2 }}>
            {!term ? <Text style={{ color: '#fff' }}>No quarter covers today. An administrator sets quarters up on the web.</Text> : (
                <>
                    <Text style={[tiny, { textTransform: 'uppercase', letterSpacing: 0.6 }]}>{term.label.match(/Q\d/)?.[0] ?? term.label}{term.theme ? ` theme · ${term.theme}` : ''}</Text>
                    <Text style={{ color: '#fff', fontSize: fs(18), fontWeight: '800', marginTop: 2 }}>{term.locked ? 'This quarter is closed' : unit?.title ?? term.theme ?? `Week ${term.week} of ${term.weeks}`}</Text>
                    {!term.locked && <Text style={tiny}>{[`Week ${term.week} of ${term.weeks}`, unit?.approaches.join(' + ')].filter(Boolean).join(' · ')}</Text>}
                    <View style={{ height: 6, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden', marginTop: 10 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                        <View style={{ width: `${Math.round((term.locked ? 1 : term.week / term.weeks) * 100)}%`, height: '100%', backgroundColor: '#fff' }} />
                    </View>
                </>
            )}
        </View>
    );
}

const initials = (first: string | null, last?: string | null) => `${first?.charAt(0) ?? ''}${last?.charAt(0) ?? ''}`.toUpperCase() || '👤';

/** #1 / #19 The mockup's sync chip by the class list: synced, offline, entries waiting, or refused by the server.
 *  When anything is in the queue it opens it. */
function SyncChip({ offline, waiting, refused }: { offline: boolean; waiting: number; refused: number }) {
    const [label, fg, bg] = refused > 0 ? [`⚠️ ${refused} not sent`, C.beg, C.begBg]
        : waiting > 0 ? [`⏳ ${waiting} waiting`, C.app, C.appBg]
        : offline ? ['✈ Offline', C.app, C.appBg]
        : ['⟳ Synced', C.brand, C.brand2];
    const chip = <Text style={{ fontSize: fs(11), fontWeight: '600', color: fg, backgroundColor: bg, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 20, overflow: 'hidden' }}>{label}</Text>;
    return waiting + refused > 0
        ? <Pressable onPress={() => router.push('/queue')} accessibilityRole="link" accessibilityLabel={`${label}. Open the queue`} hitSlop={8}>{chip}</Pressable>
        : <View accessible accessibilityLabel={label}>{chip}</View>;
}
