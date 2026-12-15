// M5: what the other staff roles need away from a desk, on Today. Online only, never kept on the device; the server
// decides who sees each part, and a part the caller can't open simply doesn't show.
//  - #74 safety flags (Guidance, the safeguarding lead): the clock, and "Acknowledge now". Closing with the checklist is on the web.
//  - Concerns sent to you: read one (the server records that it was opened).
//  - #4 the counselor's caseload: counts and the list. Records open on the web.
//  - #5 the school overview for managers: counts per level and band, never a learner's own scores.
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { gql } from '../lib/api';
import { DIMENSIONS } from '../lib/binder';
import { Btn, ErrorText, s } from '../lib/ui';
import { BAND, C, fs } from '../lib/theme';

type Flag = { id: string; reference: string; learner_name: string; raised_at: string; ack_due_at: string; escalated_at: string | null; acknowledged_at: string | null; acknowledged_by: string | null };
const clock = (due: string, now: number) => { const l = +new Date(due) - now; return `${Math.floor(l / 3.6e6)}:${String(Math.floor(l / 6e4) % 60).padStart(2, '0')}:${String(Math.floor(l / 1000) % 60).padStart(2, '0')}`; };
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** Loads on focus and every minute; a role that can't open it gets nothing (no error on Today). */
function useOptional<T>(query: string, pick: (d: any) => T) {
    const [v, setV] = useState<T | null>(null);
    const load = useCallback(() => gql(query).then((d) => setV(pick(d))).catch(() => setV(null)), [query]);
    useFocusEffect(useCallback(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t); }, [load]));
    return [v, load] as const;
}

export function FlagAlerts() {
    const [flags, load] = useOptional<Flag[]>('{ binderFlags }', (d) => d.binderFlags ?? []);
    const [now, setNow] = useState(Date.now());
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
    if (!flags?.length) return null;
    const ack = async (id: string) => { try { await gql('mutation($id:ID!){ acknowledgeBinderFlag(id:$id) }', { id }); setError(null); load(); } catch (e) { setError((e as Error).message); } };
    return (
        <View style={{ gap: 8 }}>
            <ErrorText message={error} />
            {flags.map((f) => f.acknowledged_at ? (
                <View key={f.id} style={[s.card, { borderColor: C.app }]}>
                    <Text style={{ color: C.app, fontSize: fs(12), fontWeight: '700' }}>SAFETY FLAG {f.reference} · STILL OPEN</Text>
                    <Text style={s.h2}>{f.learner_name} needs follow-up</Text>
                    <Text style={s.mute}>Acknowledged by {f.acknowledged_by} · {time(f.acknowledged_at)}. Work through the steps and close it under Records on the web.</Text>
                </View>
            ) : (
                <View key={f.id} accessibilityRole="alert" style={{ backgroundColor: C.beg, borderRadius: 14, padding: 16, gap: 8 }}>
                    <Text style={{ color: C.onBrand, opacity: 0.85, fontSize: fs(12), fontWeight: '700' }}>🛡 SAFETY FLAG {f.reference} · RAISED {time(f.raised_at)}{f.escalated_at ? ' · ESCALATED TO BACKUP' : ''}</Text>
                    <Text style={{ color: C.onBrand, fontSize: fs(18), fontWeight: '700' }}>{f.learner_name} needs follow-up</Text>
                    {+new Date(f.ack_due_at) > now ? <>
                        <Text style={{ color: C.onBrand, fontSize: fs(28), fontWeight: '800', fontVariant: ['tabular-nums'] }}>{clock(f.ack_due_at, now)}</Text>
                        <Text style={{ color: C.onBrand, opacity: 0.9, fontSize: fs(13) }}>left to acknowledge before it goes to the backup contact</Text>
                    </> : <Text style={{ color: C.onBrand, fontSize: fs(22), fontWeight: '800' }}>Overdue · sent to the backup contact and administrators</Text>}
                    <Btn title="Acknowledge now" kind="ghost" onPress={() => ack(f.id)} />
                </View>
            ))}
        </View>
    );
}

type Inbox = { id: string; reference: string; learner_name: string; in_danger: boolean; created_at: string; to_me: boolean; unseen: boolean };
export function ConcernsToMe() {
    const [rows, load] = useOptional<Inbox[]>('{ binderMyConcerns }', (d) => d.binderMyConcerns.filter((c: Inbox) => c.to_me));
    const [view, setView] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    if (!rows?.length) return null;
    const open = async (id: string) => { try { setView((await gql('query($id:ID!){ binderConcern(id:$id) }', { id })).binderConcern); load(); } catch (e) { setError((e as Error).message); } };
    return (
        <View style={s.card}>
            <Text style={s.h2}>Concerns sent to you</Text>
            <ErrorText message={error} />
            {rows.map((c, i) => (
                <Text key={c.id} accessibilityRole="button" onPress={() => open(c.id)} style={[{ paddingVertical: 10 }, i > 0 && s.sep]}>
                    <Text style={[s.body, c.unseen && { fontWeight: '700' }]}>{c.learner_name} · {c.reference}</Text>
                    {c.in_danger && <Text style={{ color: C.beg }}> · in danger</Text>}
                    <Text style={s.mute}>{'\n'}{new Date(c.created_at).toLocaleString()}{c.unseen ? ' · new' : ''}</Text>
                </Text>
            ))}
            {view && (
                <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, gap: 6 }}>
                    <Text style={s.h2}>{view.reference} · {view.learner_name}</Text>
                    <Text style={s.mute}>From {view.by} · {new Date(view.happened_at).toLocaleString()}{view.place ? ` · ${view.place}` : ''}</Text>
                    <Text style={s.body}>{view.what}</Text>
                    {view.child_words ? <Text style={[s.body, { fontStyle: 'italic' }]}>“{view.child_words}”</Text> : null}
                    {view.additions.map((a: any, i: number) => <Text key={i} style={s.mute}>Added by {a.by}, {new Date(a.at).toLocaleString()}: <Text style={s.body}>{a.text}</Text></Text>)}
                    <Text style={s.mute}>Open a record from it under Records on the web.</Text>
                    <Btn title="Close" kind="ghost" onPress={() => setView(null)} />
                </View>
            )}
        </View>
    );
}

const TYPES: Record<string, string> = { concern: 'Concern', disclosure: 'Disclosure', referral: 'Referral', flag_followup: 'Flag follow-up' };
type Row = { id: string; reference: string; learner_name: string; grade: string | null; type: string; status: string; risk: string; owner: string; review_on: string | null; flag: string | null };
export function Caseload() {
    const [d] = useOptional<{ lead: boolean; counts: Record<string, number>; rows: Row[] }>('{ binderCaseload }', (x) => x.binderCaseload);
    if (!d) return null;
    const tile = (n: number, l: string) => <View key={l} style={{ flex: 1, minWidth: 130, borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 10 }}><Text style={{ fontSize: fs(24), fontWeight: '700', color: C.ink }}>{n}</Text><Text style={s.mute}>{l}</Text></View>;
    return (
        <View style={s.card}>
            <Text style={s.h2}>{d.lead ? 'All records (status only unless you own one)' : 'Your caseload'}</Text>
            <View style={s.wrap}>{[tile(d.counts.open, 'Open'), tile(d.counts.plans, 'Support plans'), tile(d.counts.reviews_due, 'Reviews due in 7 days'), tile(d.counts.shares_pending, 'Shares still to decide')]}</View>
            {d.rows.length === 0 ? <Text style={s.mute}>No records yet.</Text> : d.rows.map((r, i) => (
                <View key={r.id} style={[s.row, { paddingVertical: 8, justifyContent: 'space-between' }, i > 0 && s.sep]}>
                    <View style={{ flex: 1 }}>
                        <Text style={s.body}>{r.learner_name} <Text style={s.mute}>· {[r.grade, r.reference].filter(Boolean).join(' · ')}</Text></Text>
                        <Text style={s.mute}>{TYPES[r.type] ?? r.type} · owner {r.owner}{r.review_on ? ` · review ${r.review_on.slice(0, 10)}` : ''}</Text>
                    </View>
                    {r.flag && <Text style={{ color: C.beg, fontSize: fs(12), fontWeight: '600' }}>Flag {r.flag} </Text>}
                    <Text style={{ fontSize: fs(12), fontWeight: '600', color: r.status === 'closed' ? C.mute : r.risk === 'high' ? C.beg : C.brand }}>{r.status} · {r.risk}</Text>
                </View>
            ))}
            <Text style={s.mute}>Records open under Records on the web.</Text>
        </View>
    );
}

export type Overview = { summary: { label: string; rule_set_version: number; levels: { level: string | null; learners: number; with_scores: number; bands: Record<string, Record<string, number>> }[]; classes_missing: unknown[] }; coverage: { logged: number; total: number }; safeguarding?: Record<string, number> };
const LEVELS: Record<string, string> = { CASA: 'Casa', ILC: 'ILC (SPED)', GENED: 'General Education' };
export function SchoolOverview({ o }: { o: Overview }) {
    const pct = o.coverage.total ? Math.round((o.coverage.logged / o.coverage.total) * 100) : null;
    const tile = (n: string | number, l: string, alert = false) => <View key={l} style={{ flex: 1, minWidth: 140, borderWidth: 1, borderColor: alert ? C.beg : C.line, borderRadius: 10, padding: 10 }}><Text style={{ fontSize: fs(24), fontWeight: '700', color: C.ink }}>{n}</Text><Text style={s.mute}>{l}</Text></View>;
    return (
        <View style={s.card}>
            <Text style={s.h2}>School overview · {o.summary.label}</Text>
            <Text style={s.mute}>Counts only. A learner's own scores are open to their teachers and care team.</Text>
            {o.safeguarding && <View style={s.wrap}>{[tile(o.safeguarding.open_records, 'Open safeguarding records'), tile(o.safeguarding.open_flags, 'Open safety flags', o.safeguarding.open_flags > 0), tile(o.safeguarding.concerns_30d, 'Concerns in 30 days'), tile(o.safeguarding.unreviewed_emergency_access, 'Emergency access to review')]}</View>}
            <View style={s.wrap}>{[tile(pct == null ? '—' : `${pct}%`, 'Observation coverage this week'), tile(o.summary.classes_missing.length, 'Classes with learners not yet logged'), tile(`v${o.summary.rule_set_version}`, 'Scoring rules in use')]}</View>
            {o.summary.levels.map((l) => (
                <View key={l.level ?? 'none'} style={{ gap: 6 }}>
                    <Text style={[s.body, { fontWeight: '600' }]}>{l.level ? LEVELS[l.level] ?? l.level : 'No level set'} <Text style={s.mute}>· {l.with_scores} of {l.learners} learners scored</Text></Text>
                    {DIMENSIONS.map(([dim, label]) => {
                        const counts = (['proficient', 'approaching', 'beginner'] as const).map((b) => [b, l.bands[dim]?.[b] ?? 0] as const);
                        const n = counts.reduce((a, [, c]) => a + c, 0);
                        return (
                            <View key={dim} style={s.row} accessibilityLabel={`${label}: ${counts.map(([b, c]) => `${c} ${BAND[b].label}`).join(', ')}`}>
                                <Text style={[s.mute, { width: 72 }]}>{label}</Text>
                                <View style={{ flex: 1, flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: C.line }}>
                                    {n > 0 && counts.map(([b, c]) => c > 0 && <View key={b} style={{ flex: c, backgroundColor: BAND[b].fg }} />)}
                                </View>
                                <Text style={[s.mute, { width: 70, textAlign: 'right' }]}>{counts.map(([, c]) => c).join(' · ')}</Text>
                            </View>
                        );
                    })}
                </View>
            ))}
            {o.summary.levels.length > 0 && <View style={s.wrap}>{(['proficient', 'approaching', 'beginner'] as const).map((b) => <Text key={b} style={s.mute}><Text style={{ color: BAND[b].fg }}>●</Text> {BAND[b].label}</Text>)}</View>}
        </View>
    );
}
