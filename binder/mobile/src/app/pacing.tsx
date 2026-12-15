// #16 Pacing tab: the quarter's theme, units by week and the approach that leads each day, with the week's
// model-group-alone scaffold, standards and the spiral link. Read-only on the phone: planning is done on the web.
// Online only. Same binderPacing query as the web's planner.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { gql } from '../lib/api';
import { Chip, ErrorText, Loading, s } from '../lib/ui';
import { C, fs } from '../lib/theme';
import { StaffTabs } from '../components/TabBar';

const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
const APPROACH: Record<string, string> = { waldorf: 'Waldorf', montessori: 'Montessori', reggio: 'Reggio', direct: 'Direct', mixed: 'Mixed' };
const cap = (v: string) => APPROACH[v.toLowerCase()] ?? v.charAt(0).toUpperCase() + v.slice(1);

export default function Pacing() {
    const [classes, setClasses] = useState<{ id: string; name: string }[] | null>(null);
    const [cls, setCls] = useState<string | null>(null);
    const [week, setWeek] = useState<number | null>(null);
    const [p, setP] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    // The teacher's own classes, from the same query as Today.
    useFocusEffect(useCallback(() => {
        gql('{ binderHome }').then((d) => { const list = d.binderHome.classes.map((c: any) => ({ id: c.id, name: c.name })); setClasses(list); setCls((c) => c ?? list[0]?.id ?? null); }).catch((e) => setError(e.message));
    }, []));
    const load = useCallback(async () => {
        if (!cls) return;
        setBusy(true);
        try { const d = await gql('query($c:ID!,$w:Int){ binderPacing(class_id:$c, week:$w) }', { c: cls, w: week }); setP(d.binderPacing); setError(null); }
        catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    }, [cls, week]);
    useEffect(() => { load(); }, [load]);

    const term = p?.term, w = p?.week;
    return (
        <View style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={s.screen} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}>
                {classes && classes.length > 1 && <View style={s.wrap}>{classes.map((c) => <Chip key={c.id} label={c.name} on={cls === c.id} onPress={() => { setCls(c.id); setWeek(null); setP(null); }} />)}</View>}
                <ErrorText message={error} />
                {classes?.length === 0 ? <View style={s.card}><Text style={s.mute}>Pacing shows for the classes you teach.</Text></View>
                    : !p ? (!error && <Loading />)
                    : !term ? <View style={s.card}><Text style={s.mute}>No quarters are set up yet. The school adds them on the web.</Text></View> : (
                    <>
                        {/* The mockup's header: class, then the week out of the quarter's weeks. */}
                        <View style={[s.row, { justifyContent: 'space-between' }]}>
                            <View><Text style={s.mute}>{p.class_name}</Text><Text style={s.h1}>Pacing</Text></View>
                            <Text style={[s.h2, { color: C.brand }]}>Week {w.n} / {term.weeks}</Text>
                        </View>
                        {/* The four quarters, this one filled. */}
                        <View style={[s.row, { gap: 6 }]}>
                            {p.terms.map((t: any) => {
                                const on = t.id === term.id;
                                return <View key={t.id} style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center', backgroundColor: on ? C.brand : C.card, borderWidth: 1, borderColor: on ? C.brand : C.line }}>
                                    <Text style={{ fontSize: fs(11), fontWeight: '700', color: on ? C.onBrand : C.mute }}>Q{t.quarter}</Text>
                                    <Text numberOfLines={1} style={{ fontSize: fs(11), color: on ? C.onBrand : C.ink }}>{t.theme ?? '—'}</Text>
                                </View>;
                            })}
                        </View>
                        {/* Weeks: tap one to see its days. */}
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                            {Array.from({ length: term.weeks }, (_, i) => i + 1).map((n) => {
                                const on = n === w.n, now = n === term.current_week;
                                return <Pressable key={n} onPress={() => setWeek(n)} accessibilityRole="button" accessibilityLabel={`Week ${n}${now ? ', this week' : ''}`} accessibilityState={{ selected: on }}
                                    style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.brand : C.card, borderWidth: now && !on ? 2 : 1, borderColor: now ? C.brand : C.line }}>
                                    <Text style={{ fontWeight: '700', color: on ? C.onBrand : C.ink }}>{n}</Text>
                                </Pressable>;
                            })}
                        </ScrollView>
                        {p.units.length > 0 && <View style={s.wrap}>{p.units.map((u: any) => (
                            <Text key={u.id} style={{ fontSize: fs(12), fontWeight: u.now ? '700' : '500', color: u.now ? C.brand : C.mute }}>■ {u.title} (wk {u.week_from}–{u.week_to})</Text>
                        ))}</View>}
                        {/* The week, day by day, with the approach that leads each lesson. */}
                        <View style={[s.card, { gap: 0, paddingVertical: 4 }]}>
                            {w.days.map((d: any, i: number) => (
                                <View key={d.date} style={[s.row, { alignItems: 'flex-start', paddingVertical: 10 }, i > 0 && s.sep]}>
                                    <Text style={{ width: 38, fontSize: fs(12), fontWeight: '700', color: C.mute, paddingTop: 2 }}>{DAYS[i]}</Text>
                                    <View style={{ flex: 1, gap: 6 }}>
                                        {d.lessons.length === 0 ? <Text style={s.mute}>—</Text> : d.lessons.map((l: any) => (
                                            <Pressable key={l.id} onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: l.id } })} accessibilityRole="link" accessibilityLabel={`${l.title}${l.approach ? `, ${cap(l.approach)}` : ''}`}
                                                style={({ pressed }) => [s.row, { justifyContent: 'space-between', minHeight: 32, opacity: pressed ? 0.6 : 1 }]}>
                                                <Text style={[s.body, { flex: 1 }]}>{l.title}</Text>
                                                {l.approach ? <Text style={{ fontSize: fs(11), fontWeight: '700', color: C.brand, backgroundColor: C.brand2, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' }}>{cap(l.approach)}</Text> : null}
                                                <Text style={s.mute}>›</Text>
                                            </Pressable>
                                        ))}
                                    </View>
                                </View>
                            ))}
                        </View>
                        <View style={s.card}>
                            <Text style={s.h2}>Scaffold this week</Text>
                            <View style={[s.row, { gap: 8 }]}>
                                {(['model', 'group', 'alone'] as const).map((k) => (
                                    <View key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10, backgroundColor: C.brand2 }}>
                                        <Text style={{ fontSize: fs(18), fontWeight: '800', color: C.brand }}>{w.scaffold[k]}</Text>
                                        <Text style={{ fontSize: fs(12), color: C.ink, textTransform: 'capitalize' }}>{k}</Text>
                                    </View>
                                ))}
                            </View>
                            {w.standards.length > 0 && <Text style={s.mute}>Standards: {w.standards.join(', ')}</Text>}
                            {w.spiral.map((x: any) => <Text key={x.unit} style={s.mute}>↻ Spiral · {x.unit}: {x.note}</Text>)}
                        </View>
                        <Text style={[s.mute, { textAlign: 'center' }]}>Plan units and lessons on the web.</Text>
                    </>
                )}
            </ScrollView>
            <StaffTabs at="pacing" />
        </View>
    );
}
