// #54 calendar (with "Add to my calendar": a private link the phone's calendar subscribes to) and #109 booking a
// parent–teacher conference.
import { useCallback, useEffect, useState } from 'react';
import { Linking, Share, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { gql, session } from '../../lib/api';
import { Avatar, Btn, Chip, Empty, ErrorText, Field, Input, LoadError, Loading, s } from '../../lib/ui';
import { C } from '../../lib/theme';
import { ChildPicker, FamilyShell, Gate, day, useChildren, when, type Child } from '../../components/family';

/**
 * #54 Subscribe the phone's own calendar to the school calendar. The link is private: anyone with it sees the dates, so
 * "Make a new link" stops the old one. Opened as webcal:// so the calendar app subscribes (and keeps it up to date).
 */
function AddToCalendar() {
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const link = async (renew = false) => `${session.server}${(await gql('mutation($r:Boolean){ familyCalendarLink(renew:$r) }', { r: renew })).familyCalendarLink.path}`;
    const run = (f: () => Promise<void>) => async () => { setBusy(true); setError(null); setNote(null); try { await f(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
    const add = run(async () => {
        const url = await link();
        const webcal = url.replace(/^https?:/, 'webcal:');
        if (await Linking.canOpenURL(webcal).catch(() => false)) await Linking.openURL(webcal);
        else { await Share.share({ message: url }).catch(() => {}); setNote('Paste this link into your calendar app as a subscription ("From URL").'); }
    });
    const copy = run(async () => { const url = await link(); await Share.share({ message: url }).catch(() => (globalThis as any).navigator?.clipboard?.writeText(url)); setNote('In your calendar app, add a calendar "From URL" and paste the link.'); });
    const renew = run(async () => { await link(true); setNote('Done. The old link stopped working: add the calendar again with the new one.'); });
    return (
        <View style={s.card}>
            <Text style={s.h2}>📲 Add to my calendar</Text>
            <Text style={s.mute}>Conferences, check-ins, forms due and quarter dates appear in your phone's calendar and stay up to date.</Text>
            <ErrorText message={error} />
            {note && <Text style={{ color: C.pro }}>✓ {note}</Text>}
            <View style={s.wrap}>
                <Btn title="Add to my calendar" busy={busy} onPress={add} />
                <Btn title="Copy the link" kind="ghost" onPress={copy} />
            </View>
            <Text style={[s.mute, { fontSize: 12 }]}>The link is private: anyone who has it can see these dates. <Text accessibilityRole="button" onPress={renew} style={{ color: C.brand, fontWeight: '600' }}>Make a new link</Text> if it was shared by mistake.</Text>
        </View>
    );
}

export default function FamilyCalendar() {
    const c = useChildren();
    const [items, setItems] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [cancelling, setCancelling] = useState<string | null>(null);
    const loadItems = useCallback(() => gql('{ familyCalendar }').then((d) => setItems(d.familyCalendar)).catch((e) => setError(e.message)), []);
    useFocusEffect(useCallback(() => { loadItems(); }, [loadItems]));
    const reload = () => { loadItems(); c.reload(); };
    const cancel = async (id: string) => { try { await gql('mutation($id:ID!){ cancelFamilyConference(id:$id) }', { id }); setCancelling(null); reload(); } catch (e) { setError((e as Error).message); } };
    return (
        <FamilyShell at="calendar" kicker="Family app" title="Calendar">
            <ErrorText message={items ? error : null} />
            <Gate c={c}>{(child) => (
                <>
                    <AddToCalendar />
                    <View style={s.card}>
                        <Text style={s.h2}>Coming up</Text>
                        {!items ? (error ? <LoadError message={error} what="the calendar" onRetry={() => { setError(null); loadItems(); }} /> : <Loading />) : items.length === 0 ? <Empty icon="🗓" title="Nothing coming up" hint="Nothing in the next two months." /> : items.map((x, i) => (
                            <View key={i} style={[{ paddingVertical: 6 }, i > 0 && s.sep]}>
                                <Text style={s.mute}>{x.kind === 'school' || x.kind === 'deadline' ? day(x.at) : when(x.at)}</Text>
                                <Text style={s.body}>{x.title}{x.who ? ` · ${x.who}` : ''} <Text style={s.mute}>· {x.detail}</Text></Text>
                            </View>
                        ))}
                    </View>
                    {c.home.conferences.length > 0 && (
                        <View style={s.card}>
                            <Text style={s.h2}>Your bookings</Text>
                            {c.home.conferences.map((b: any) => (
                                <View key={b.id} style={{ gap: 6 }}>
                                    <Text style={s.body}>{when(b.starts_at)} · {(b.mode ?? '').replace('_', ' ')}</Text>
                                    {cancelling === b.id
                                        ? <View style={s.row}><Btn title="Keep it" kind="ghost" onPress={() => setCancelling(null)} /><Btn title="Cancel the booking" kind="danger" onPress={() => cancel(b.id)} /></View>
                                        : <Btn title="Cancel" kind="ghost" onPress={() => setCancelling(b.id)} />}
                                </View>
                            ))}
                        </View>
                    )}
                    <ChildPicker c={c} />
                    <Book child={child} onBooked={reload} />
                </>
            )}</Gate>
        </FamilyShell>
    );
}

const MODES = [['at_school', 'At school'], ['video', 'Video call'], ['phone', 'Phone']] as const;
function Book({ child, onBooked }: { child: Child; onBooked: () => void }) {
    const [slots, setSlots] = useState<any[] | null>(null);
    const [f, setF] = useState({ slot: '', mode: 'at_school', topic: '', language: 'en' });
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);
    const load = () => gql('query($l:ID!){ familySlots(learner_id:$l) }', { l: child.learner_id }).then((d) => setSlots(d.familySlots)).catch((e) => setError(e.message));
    useEffect(() => { setSlots(null); setDone(false); load(); }, [child.learner_id]);
    const book = async () => {
        setError(null);
        try { await gql('mutation($id:ID!,$i:JSON!){ bookFamilyConference(id:$id, input:$i) }', { id: f.slot, i: { learner_id: child.learner_id, mode: f.mode, topic: f.topic, language: f.language } }); setDone(true); setF({ ...f, slot: '', topic: '' }); load(); onBooked(); } catch (e) { setError((e as Error).message); load(); }
    };
    return (
        <View style={s.card}>
            <Text style={s.h2}>Book a parent–teacher conference for {child.first_name}</Text>
            {done && <Text style={{ color: C.pro }}>✓ Booked. The teacher has been told.</Text>}
            <ErrorText message={slots ? error : null} />
            {!slots ? (error ? <LoadError message={error} what="free times" onRetry={() => { setError(null); load(); }} /> : <Loading />) : slots.length === 0 ? <Empty icon="🕐" title="No free times right now" hint="The teacher will open some soon." /> : (
                <>
                    {slots[0] && (
                        <View style={s.row}>
                            <Avatar name={slots[0].teacher} photo={slots[0].teacher_photo ? (slots[0].teacher_photo.startsWith('/') ? `${session.server}${slots[0].teacher_photo}` : slots[0].teacher_photo) : null} size={36} />
                            <Text style={s.body}>With {slots[0].teacher}</Text>
                        </View>
                    )}
                    <Field label="Time"><View style={s.wrap}>{slots.map((x) => <Chip key={x.id} label={`${when(x.starts_at)} · ${x.teacher}${x.room ? ` · ${x.room}` : ''}`} on={f.slot === x.id} onPress={() => setF({ ...f, slot: x.id })} />)}</View></Field>
                    <Field label="How"><View style={s.wrap}>{MODES.map(([k, l]) => <Chip key={k} label={l} on={f.mode === k} onPress={() => setF({ ...f, mode: k })} />)}</View></Field>
                    <Field label="Language"><View style={s.wrap}>{[['en', 'English'], ['fil', 'Filipino']].map(([k, l]) => <Chip key={k} label={l} on={f.language === k} onPress={() => setF({ ...f, language: k })} />)}</View></Field>
                    <Field label="What would you like to talk about? (optional)"><Input value={f.topic} onChangeText={(v) => setF({ ...f, topic: v })} maxLength={300} accessibilityLabel="Topic" /></Field>
                    <Btn title="Book this time" onPress={book} disabled={!f.slot} />
                </>
            )}
        </View>
    );
}
