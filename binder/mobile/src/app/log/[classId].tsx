// #2 and #26: a class's learners in turn (#29 for a Casa class: the work cycle instead of the observation form). On a tablet in landscape the roster sits beside the form; on a phone it's a
// strip of names above it. The roster is kept on the tablet so logging works offline. #26's roster states: logged
// today (subject and time), logging now, saved or waiting this visit, days since the last entry; online only, from
// binderHome (the same as Today), so offline the roster shows what was saved this visit.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { gql, mine } from '../../lib/api';
import { cached, useRules } from '../../lib/binder';
import { flush, pending, useQueue } from '../../lib/queue';
import { ObservationForm } from '../../components/ObservationForm';
import { WorkCycleForm } from '../../components/WorkCycleForm';
import { Chip, ErrorText, Loading, s } from '../../lib/ui';
import { C, fs } from '../../lib/theme';

type Cls = { id: string; name: string; level_code: string | null; learners: { learner_id: string; name: string }[] };
type State = { logged: { subject: string | null; at: string } | null; gap: number | null | undefined };
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export default function LogClass() {
    const { classId } = useLocalSearchParams<{ classId: string }>();
    const wide = useWindowDimensions().width >= 768;
    const { rules, error: rulesError } = useRules();
    const [cls, setCls] = useState<Cls | null>(null);
    const [open, setOpen] = useState<string | null>(null);
    const [done, setDone] = useState<Record<string, 'sent' | 'waiting'>>({});
    const [error, setError] = useState<string | null>(null);
    const [kept, setKept] = useState(false);
    const [states, setStates] = useState<Record<string, State>>({});
    const [notYet, setNotYet] = useState(false);
    const waiting = useQueue().filter((q) => !q.error).length;
    // Who was logged today and how long since each learner's last entry (attention's gap reason: 14+ days, or never).
    useEffect(() => {
        gql('{ binderHome }').then(({ binderHome: h }) => {
            const out: Record<string, State> = {};
            for (const c of h.classes) for (const l of c.learners) out[l.learner_id] = { logged: l.logged, gap: undefined };
            for (const a of h.attention) { const g = a.reasons.find((r: any) => r.kind === 'gap'); if (g && out[a.learner_id]) out[a.learner_id].gap = g.days; }
            setStates(out);
        }).catch(() => {});
    }, [classId]);
    useEffect(() => {
        cached<Cls>(mine(`class.${classId}`), async () => (await gql('query($id:ID!){ binderClass(id:$id) }', { id: classId })).binderClass,
            (c) => ({ id: c.id, name: c.name, level_code: c.level_code, learners: c.learners.map((l) => ({ learner_id: l.learner_id, name: l.name })) }))
            .then(({ data }) => { setCls(data); setOpen(data.learners[0]?.learner_id ?? null); })
            .catch((e) => setError(e.message));
    }, [classId]);
    if (!cls || !rules) return <ScrollView contentContainerStyle={s.screen}>{error || rulesError ? <ErrorText message={error ?? rulesError} /> : <Loading />}</ScrollView>;
    const learner = cls.learners.find((l) => l.learner_id === open);
    const next = cls.learners.find((l) => l.learner_id !== open && !done[l.learner_id]);
    const saved = (how: 'sent' | 'waiting') => { setDone((d) => ({ ...d, [open!]: how })); setKept(how === 'waiting'); if (next) setOpen(next.learner_id); };
    // Each learner's state for the roster: [line under the name, the mark on the right, its colour].
    const stateOf = (id: string): [string, string, string] => {
        const st = states[id];
        if (done[id] === 'sent') return ['Saved this visit', '✓', C.pro];
        if (done[id] === 'waiting') return ['Waiting to send', '⏳', C.app];
        if (id === open) return ['Logging now', '●', C.brand];
        if (st?.logged) return [`${st.logged.subject ? `${st.logged.subject} · ` : ''}${time(st.logged.at)}`, '✓', C.pro];
        if (st?.gap === null) return ['Never observed', '—', C.beg];
        if (st?.gap != null) return [`${st.gap} days since last`, '—', C.beg];
        return ['Not yet today', '—', C.mute];
    };
    const isDone = (id: string) => !!done[id] || !!states[id]?.logged;
    const today = cls.learners.filter((l) => isDone(l.learner_id)).length;
    const roster = cls.learners.filter((l) => !notYet || !isDone(l.learner_id) || l.learner_id === open).map((l) => {
        const [line, mark, color] = stateOf(l.learner_id);
        return (
            <Pressable key={l.learner_id} onPress={() => setOpen(l.learner_id)} accessibilityRole="button" accessibilityState={{ selected: open === l.learner_id }} accessibilityLabel={`${l.name}, ${line}`}
                style={{ minHeight: 44, paddingHorizontal: 12, paddingVertical: wide ? 8 : 10, borderRadius: 10, backgroundColor: open === l.learner_id ? C.brand2 : wide ? 'transparent' : C.card, borderWidth: wide ? 0 : 1, borderColor: C.line, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <View style={{ flexShrink: 1 }}>
                    <Text style={[s.body, open === l.learner_id && { fontWeight: '600' }]}>{l.name}</Text>
                    {/* The phone's strip is tight: the line shows on the tablet's list only. */}
                    {wide && <Text style={{ fontSize: fs(12), color: line === 'Never observed' || line.endsWith('since last') ? C.beg : C.mute }}>{line}</Text>}
                </View>
                <Text style={{ color, fontSize: fs(15) }}>{mark}</Text>
            </Pressable>
        );
    });
    // #26 header: offline saving and what's waiting, One by one / Class note, and today's count with the Not yet filter.
    const head = (
        <View style={{ gap: 8 }}>
            <View style={[s.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
                <Text style={{ color: C.pro, fontWeight: '600', fontSize: fs(13) }}>● Saves offline{waiting ? ` · ${waiting} waiting` : ''}</Text>
                {cls.level_code !== 'CASA' && (
                    <View style={[s.row, { gap: 6 }]}>
                        <Chip label="One by one" on onPress={() => {}} />
                        <Chip label="Class note" on={false} onPress={() => router.replace(`/note/${cls.id}`)} />
                    </View>
                )}
            </View>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={s.mute}>Learners · {today} / {cls.learners.length} today</Text>
                <Text accessibilityRole="button" accessibilityState={{ selected: notYet }} onPress={() => setNotYet(!notYet)} style={{ color: C.brand, fontWeight: '600', fontSize: fs(13), padding: 4 }}>{notYet ? 'Not yet ▴' : 'All ▾'}</Text>
            </View>
        </View>
    );
    const form = (
        <View style={{ gap: 12 }}>
            {kept && (
                <View style={[s.card, s.row, { backgroundColor: C.appBg, borderColor: C.app, justifyContent: 'space-between' }]} accessibilityLiveRegion="polite">
                    <Text style={[s.body, { flex: 1 }]}>Couldn't send. Kept on this tablet; it sends when you're back online.</Text>
                    <Text accessibilityRole="button" onPress={() => flush().then(pending).then((n) => setKept(n > 0)).catch(() => {})} style={{ color: C.brand, fontWeight: '700', padding: 6 }}>Retry</Text>
                </View>
            )}
            {learner && (cls.level_code === 'CASA'
                ? <WorkCycleForm learnerId={learner.learner_id} name={learner.name} classId={cls.id} onSaved={saved} saveLabel={next ? `Save · next: ${next.name}` : 'Save work cycle'} />
                : <ObservationForm learnerId={learner.learner_id} name={learner.name} classId={cls.id} rules={rules} onSaved={saved} saveLabel={next ? `Save · next: ${next.name}` : 'Save entry'} />)}
            {cls.learners.length > 0 && Object.keys(done).length === cls.learners.length && <Text style={{ color: C.pro }}>Everyone in this class is logged for this visit.</Text>}
            {cls.learners.length === 0 && <Text style={s.mute}>This class has no learners yet.</Text>}
        </View>
    );
    return (
        <>
            <Stack.Screen options={{ title: cls.name }} />
            {wide ? (
                <View style={{ flex: 1, flexDirection: 'row', backgroundColor: C.bg }}>
                    <ScrollView style={{ width: 260, flexGrow: 0, borderRightWidth: 1, borderRightColor: C.line }} contentContainerStyle={{ padding: 12, gap: 4 }}>{head}{roster}</ScrollView>
                    <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">{form}</ScrollView>
                </View>
            ) : (
                <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
                    {head}
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{roster}</ScrollView>
                    {form}
                </ScrollView>
            )}
        </>
    );
}
