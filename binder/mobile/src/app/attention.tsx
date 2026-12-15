// #24 Needs attention: one list for what goes stale or changes, each item saying what to do next. Learners not observed
// lately or whose scores fell (the same reasons as Today), consent a family withdrew, summatives due this week, and
// entries that didn't send; then what's done this week. Online only, from binderHome (the queue is the tablet's own).
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { gql } from '../lib/api';
import { keyLabel } from '../lib/binder';
import { useQueue } from '../lib/queue';
import { ErrorText, LoadError, Loading, s } from '../lib/ui';
import { C, fs } from '../lib/theme';

type Reason = { kind: 'gap'; days: number | null } | { kind: 'drop'; dimension: string; from: number; to: number } | { kind: 'feelings'; count: number } | { kind: 'plan'; goals: string[] };
type Home = {
    term: { prev_label: string | null } | null;
    attention: { learner_id: string; name: string; reasons: Reason[] }[];
    tasks?: {
        withdrawn: { learner_id: string; name: string; type: string; at: string }[];
        summatives: { id: string; title: string; class_name: string; on_date: string; entered: number; total: number }[];
        coverage: { seen: number; total: number };
    };
};
type Item = { key: string; icon: string; title: string; detail: string; action?: string; to?: Href };
const weekday = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString([], { weekday: 'short' });
const reasonText = (r: Reason, prev: string | null) => r.kind === 'gap' ? (r.days == null ? 'never observed' : `no observation in ${r.days} days`)
    : r.kind === 'plan' ? `plan goal needs attention: ${r.goals.join(', ')}`
    : r.kind === 'feelings' ? `checked in worried, sad or angry ${r.count} times this week`
    : `${keyLabel(r.dimension)} ${r.from} → ${r.to}${prev ? ` since ${prev}` : ''}`;
const CONSENT: Record<string, [string, string]> = {
    mlcat: ['MLCAT consent', 'No wellbeing screen for them. Support continues in other ways.'],
    photos: ['photo consent', "Don't add their photos or voice notes to the portfolio."],
};

export default function Attention() {
    const queue = useQueue();
    const [d, setD] = useState<Home | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(() => { setBusy(true); gql('{ binderHome }').then((r) => { setD(r.binderHome); setError(null); }).catch((e) => setError(e.message)).finally(() => setBusy(false)); }, []);
    useFocusEffect(load);
    if (!d) return <ScrollView contentContainerStyle={s.screen}>{error ? <LoadError message={error} what="the list" onRetry={load} /> : <Loading />}</ScrollView>;
    const t = d.tasks;
    const refused = queue.filter((q) => q.error).length, waiting = queue.length - refused;
    const items: Item[] = [
        ...d.attention.map((a): Item => ({
            key: a.learner_id, icon: a.reasons.some((r) => r.kind === 'gap') ? '👀' : '📉', title: a.name,
            detail: a.reasons.map((r) => reasonText(r, d.term?.prev_label ?? null)).join(' · '),
            action: a.reasons.some((r) => r.kind === 'gap') ? 'Log one today' : 'Look closer', to: { pathname: '/learner/[id]', params: { id: a.learner_id } },
        })),
        ...(t?.withdrawn ?? []).map((w): Item => ({
            key: `w${w.learner_id}${w.type}`, icon: '✕', title: `${w.name} · parent withdrew ${CONSENT[w.type]?.[0] ?? `${w.type} consent`}`,
            detail: CONSENT[w.type]?.[1] ?? '', to: { pathname: '/learner/[id]', params: { id: w.learner_id } },
        })),
        ...(refused ? [{ key: 'refused', icon: '⟳', title: `${refused} entr${refused === 1 ? 'y' : 'ies'} · failed to sync`, detail: 'The server refused them', action: 'Tap to retry or resolve', to: '/queue' as Href }] : []),
        ...(waiting ? [{ key: 'waiting', icon: '⏳', title: `${waiting} entr${waiting === 1 ? 'y' : 'ies'} waiting to send`, detail: 'They send by themselves when the tablet is back online', to: '/queue' as Href }] : []),
        ...(t?.summatives ?? []).filter((x) => x.entered < x.total).map((x): Item => ({
            key: x.id, icon: '📄', title: `Summative · ${x.title} due ${weekday(x.on_date)}`, detail: `${x.class_name} · ${x.entered} of ${x.total} have a summative entry this week`,
            to: { pathname: '/lesson/[id]', params: { id: x.id } },
        })),
    ];
    const done = [
        ...(t && t.coverage.total ? [`Observation coverage ${t.coverage.seen} / ${t.coverage.total}`] : []),
        ...(t?.summatives ?? []).filter((x) => x.total && x.entered >= x.total).map((x) => `Summative · ${x.title} entered for everyone`),
    ];
    return (
        <ScrollView contentContainerStyle={s.screen} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}>
            <ErrorText message={error} />
            <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={s.mute}>A reason to look closer, not a conclusion.</Text>
                <Text style={{ fontSize: fs(13), fontWeight: '800', color: C.onBrand, backgroundColor: items.length ? C.beg : C.pro, paddingHorizontal: 10, paddingVertical: 2, borderRadius: 12, overflow: 'hidden' }}>{items.length}</Text>
            </View>
            <View style={s.card}>
                {items.length === 0 ? <Text style={s.mute}>Nothing needs you right now.</Text> : items.map((x, i) => (
                    <Pressable key={x.key} disabled={!x.to} onPress={() => x.to && router.push(x.to)} accessibilityRole={x.to ? 'link' : 'text'} accessibilityLabel={`${x.title}. ${x.detail}${x.action ? `. ${x.action}` : ''}`}
                        style={({ pressed }) => [s.row, { paddingVertical: 10, alignItems: 'flex-start', minHeight: 44, opacity: pressed ? 0.6 : 1 }, i > 0 && s.sep]}>
                        <Text style={{ fontSize: fs(18), width: 26 }}>{x.icon}</Text>
                        <View style={{ flex: 1, gap: 2 }}>
                            <Text style={[s.body, { fontWeight: '600' }]}>{x.title}</Text>
                            {x.detail ? <Text style={s.mute}>{x.detail}</Text> : null}
                        </View>
                        {x.action ? <Text style={{ color: C.brand, fontWeight: '600', fontSize: fs(13) }}>{x.action}</Text> : x.to ? <Text style={s.mute}>›</Text> : null}
                    </Pressable>
                ))}
            </View>
            {done.length > 0 && <>
                <Text style={s.label}>Done this week</Text>
                <View style={s.card}>{done.map((x, i) => <Text key={x} style={[s.body, { paddingVertical: 6 }, i > 0 && s.sep]}><Text style={{ color: C.pro }}>✓ </Text>{x}</Text>)}</View>
            </>}
        </ScrollView>
    );
}
