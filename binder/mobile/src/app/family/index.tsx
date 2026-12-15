// #53 family home (with several children: "My children", then each child's week) and #8 the child's week, with English/Filipino (#114), reports with "Explain this report" (#116), and
// the privacy notice before anything else (#28). Online only: nothing about a child is kept on the phone.
import { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { gql, session } from '../../lib/api';
import { useAccess } from '../../lib/access';
import { Avatar, Btn, ErrorText, Field, Input, LoadError, Loading, s } from '../../lib/ui';
import { BAND, C, fs } from '../../lib/theme';
import { Check, Explain, FORM_NAMES, FamilyShell, Gate, day, useChildren, useLang, when, type Child, type Lang } from '../../components/family';

const T = {
    en: { noStories: 'No stories shared yet this term.', quarter: 'Last quarter', noQuarter: 'The first quarter report comes when the quarter closes.', toSign: 'Consent needed', readMore: 'Read more', sign: 'Sign', play: 'Play the voice note', reply: 'Reply to the teacher…', send: 'Send', you: 'You', replyNote: 'The teacher sees your reply.', ask: 'Ask', share: '📷 Share a moment from home', sent: "Moments you've sent", withTeacher: 'With the teacher', inPortfolio: 'In the portfolio', remove: 'Remove', removeQ: 'Remove this photo? Your child\'s teacher won\'t see it any more, and it leaves the portfolio.', cancel: 'Cancel', aptitude: 'Strengths', attitude: 'How they learn', academic: 'Schoolwork', proficient: 'Doing well', approaching: 'Getting there', beginner: 'Just starting' },
    fil: { noStories: 'Wala pang naibahaging kuwento ngayong termino.', quarter: 'Nakaraang quarter', noQuarter: 'Darating ang unang ulat kapag natapos ang quarter.', toSign: 'Kailangan ang pahintulot', readMore: 'Basahin pa', sign: 'Pumirma', play: 'Pakinggan ang voice note', reply: 'Sumagot sa guro…', send: 'Ipadala', you: 'Ikaw', replyNote: 'Makikita ng guro ang sagot mo.', ask: 'Tanungin si', share: '📷 Magbahagi ng sandali mula sa bahay', sent: 'Mga sandaling naipadala mo', withTeacher: 'Nasa guro', inPortfolio: 'Nasa portfolio na', remove: 'Alisin', removeQ: 'Alisin ang larawang ito? Hindi na ito makikita ng guro, at aalisin ito sa portfolio.', cancel: 'Kanselahin', aptitude: 'Mga kalakasan', attitude: 'Paraan ng pagkatuto', academic: 'Mga aralin', proficient: 'Mahusay', approaching: 'Papalapit na', beginner: 'Nagsisimula pa lang' },
} as const;
/** One plain line under a form's name on the consent card (the mockup's "A check on how school feels, not a test."). */
const FORM_HINT: Record<string, Record<Lang, string>> = {
    mlcat: { en: 'A check on how school feels, not a test.', fil: 'Pagtingin kung ano ang pakiramdam sa paaralan, hindi pagsusulit.' },
    trips: { en: 'Permission for an upcoming field trip.', fil: 'Pahintulot para sa darating na field trip.' },
};

const O = {
    en: { mine: 'My children', needs: 'Needs you', latest: 'Latest', fresh: 'new', back: '‹ My children', consent: 'Consent', privacy: 'Privacy notice to read', conference: 'Conference', sent: 'Sent', none: "Nothing needs you right now.", noLatest: 'No stories shared yet.' },
    fil: { mine: 'Mga anak ko', needs: 'Kailangan ka', latest: 'Pinakabago', fresh: 'bago', back: '‹ Mga anak ko', consent: 'Pahintulot', privacy: 'Abiso sa privacy na babasahin', conference: 'Pulong', sent: 'Ipinadala', none: 'Wala pang kailangan sa iyo ngayon.', noLatest: 'Wala pang naibahaging kuwento.' },
} as const;
const greet = (lang: Lang, name: string | null) => {
    const h = new Date().getHours();
    const g = lang === 'fil' ? (h < 12 ? 'Magandang umaga' : h < 13 ? 'Magandang tanghali' : h < 18 ? 'Magandang hapon' : 'Magandang gabi') : (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');
    return name ? `${g}, ${name}` : g;
};

export default function FamilyHome() {
    const c = useChildren();
    const [lang] = useLang();
    // #53 With several children the home opens on all of them; a child's card opens their week.
    const [viewing, setViewing] = useState(false);
    const [me, setMe] = useState<string | null>(null);
    useEffect(() => { gql('{ me { first_name } }').then((d) => setMe(d.me?.first_name ?? null)).catch(() => {}); }, []);
    const many = c.children.length > 1;
    const overview = many && !viewing;
    const k = c.current;
    // The mockup's header: "Parent of Lia · Grade 2" over "Lia's week"; with several children, a greeting over "My children".
    const kicker = overview ? greet(lang, me) : k ? `${lang === 'fil' ? 'Magulang ni' : 'Parent of'} ${[k.first_name, k.grade].filter(Boolean).join(' · ')}` : 'Family app';
    const title = overview ? O[lang].mine : k ? (lang === 'fil' ? `Linggo ni ${k.first_name}` : `${k.first_name}'s week`) : O[lang].mine;
    const open = (id: string) => { c.pick(id); setViewing(true); };
    return (
        <FamilyShell at="home" kicker={kicker} title={title}>
            <Gate c={c}>{(child) => overview ? <Overview home={c.home} lang={lang} onOpen={open} /> : (
                <>
                    {many && <Text accessibilityRole="button" onPress={() => setViewing(false)} style={{ color: C.brand, fontWeight: '600', paddingVertical: 6 }}>{O[lang].back}</Text>}
                    {(child.class_name || child.teacher) && (
                        <View style={[s.row, { marginTop: -6 }]}>
                            {/* #56 The teacher's own photo, when they've added one. */}
                            {child.teacher_photo && <Avatar name={child.teacher ?? ''} photo={child.teacher_photo.startsWith('/') ? `${session.server}${child.teacher_photo}` : child.teacher_photo} size={28} />}
                            <Text style={[s.mute, { flex: 1 }]}>{[child.class_name, child.teacher && `${lang === 'fil' ? 'Guro' : 'Teacher'}: ${child.teacher}`].filter(Boolean).join(' · ')}</Text>
                        </View>
                    )}
                    {child.needs_privacy_notice
                        ? <PrivacyNotice child={child} lang={lang} onDone={c.reload} />
                        : <Week child={child} lang={lang} conferences={c.home.conferences.filter((x: any) => x.learner_id === child.learner_id)} />}
                </>
            )}</Gate>
        </FamilyShell>
    );
}

/**
 * #53 "My children": a card per child (with what's new this week), what needs the parent across all of them (forms to
 * sign, a privacy notice to read, conferences booked), and the latest stories. Everything from familyHome.
 */
function Overview({ home, lang, onOpen }: { home: any; lang: Lang; onOpen: (id: string) => void }) {
    const t = O[lang];
    const children: Child[] = home.children;
    const needs = [
        ...home.needs_you.map((n: any) => ({ key: n.consent_id, icon: '✍', title: `${t.consent} · ${FORM_NAMES[n.type] ?? n.type} · ${n.first_name}`, detail: n.sent_at ? `${t.sent} ${day(n.sent_at)}` : '', go: () => router.push({ pathname: '/family/forms', params: { child: n.learner_id, form: n.consent_id } }) })),
        ...children.filter((x) => x.needs_privacy_notice).map((x) => ({ key: `p${x.learner_id}`, icon: '🛡', title: `${t.privacy} · ${x.first_name}`, detail: '', go: () => onOpen(x.learner_id) })),
        ...home.conferences.map((x: any) => ({ key: x.id, icon: '🗓', title: `${t.conference} · ${children.find((k) => k.learner_id === x.learner_id)?.first_name ?? ''}`, detail: when(x.starts_at), go: () => router.push('/family/calendar') })),
    ];
    const row = (i: number) => [s.row, { paddingVertical: 10, minHeight: 44 }, i > 0 && s.sep];
    return (
        <View style={{ gap: 12 }}>
            <View style={s.card}>
                {children.map((x, i) => (
                    <Pressable key={x.learner_id} onPress={() => onOpen(x.learner_id)} accessibilityRole="link" accessibilityLabel={`${x.first_name}${x.new_items ? `, ${x.new_items} ${t.fresh}` : ''}`} style={row(i)}>
                        <Avatar name={x.first_name} />
                        <View style={{ flex: 1 }}>
                            <Text style={[s.body, { fontWeight: '700' }]}>{x.first_name}</Text>
                            <Text style={s.mute}>{[x.grade, x.class_name, x.teacher && `${lang === 'fil' ? 'Guro' : 'Teacher'} ${x.teacher}`].filter(Boolean).join(' · ')}</Text>
                        </View>
                        {x.new_items > 0 ? <Text style={{ fontSize: fs(12), fontWeight: '700', color: C.onBrand, backgroundColor: C.brand, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' }}>{x.new_items} {t.fresh}</Text> : <Text style={s.mute}>›</Text>}
                    </Pressable>
                ))}
            </View>
            <Text style={s.label}>{t.needs}</Text>
            <View style={s.card}>
                {needs.length === 0 ? <Text style={s.mute}>{t.none}</Text> : needs.map((n, i) => (
                    <Pressable key={n.key} onPress={n.go} accessibilityRole="link" style={row(i)}>
                        <Text style={{ fontSize: fs(18), width: 26 }}>{n.icon}</Text>
                        <View style={{ flex: 1 }}><Text style={s.body}>{n.title}</Text>{n.detail ? <Text style={s.mute}>{n.detail}</Text> : null}</View>
                        <Text style={s.mute}>›</Text>
                    </Pressable>
                ))}
            </View>
            <Text style={s.label}>{t.latest}</Text>
            <View style={s.card}>
                {home.latest.length === 0 ? <Text style={s.mute}>{t.noLatest}</Text> : home.latest.slice(0, 6).map((x: any, i: number) => (
                    <Pressable key={x.id} onPress={() => onOpen(x.learner_id)} accessibilityRole="link" style={row(i)}>
                        <Text style={{ fontSize: fs(18), width: 26 }}>📖</Text>
                        <View style={{ flex: 1 }}><Text style={s.body}>{x.title}</Text><Text style={s.mute}>{x.first_name} · {day(x.at)}</Text></View>
                    </Pressable>
                ))}
            </View>
        </View>
    );
}

/** #37 The family's replies to a story, and a box to add one; the child's teachers are told. */
function Replies({ story, lang }: { story: any; lang: Lang }) {
    const t = T[lang];
    const [rows, setRows] = useState<{ id: string; body: string; at: string; by: string; mine: boolean }[]>(story.replies ?? []);
    const [body, setBody] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const send = async () => {
        setBusy(true); setError(null);
        try { const r = (await gql('mutation($e:ID!,$b:String!){ replyToFamilyStory(evidence_id:$e, body:$b) }', { e: story.id, b: body.trim() })).replyToFamilyStory; setRows((x) => [...x, r]); setBody(''); }
        catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    };
    return (
        <View style={{ gap: 6, marginTop: 8 }}>
            {rows.map((r) => (
                <View key={r.id} style={{ alignSelf: r.mine ? 'flex-end' : 'flex-start', maxWidth: '88%', backgroundColor: r.mine ? C.brand2 : C.bg, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                    <Text style={s.body}>{r.body}</Text>
                    <Text style={[s.mute, { fontSize: fs(11) }]}>{r.mine ? t.you : r.by} · {day(r.at)}</Text>
                </View>
            ))}
            <ErrorText message={error} />
            <View style={[s.row, { alignItems: 'flex-end' }]}>
                <Input value={body} onChangeText={setBody} placeholder={t.reply} maxLength={1000} multiline accessibilityLabel={t.reply} style={{ flex: 1, minHeight: 40 }} />
                <Btn title={t.send} busy={busy} disabled={!body.trim()} onPress={send} />
            </View>
            {rows.length === 0 && <Text style={[s.mute, { fontSize: fs(11) }]}>{t.replyNote}</Text>}
        </View>
    );
}

function Week({ child, lang, conferences }: { child: Child; lang: Lang; conferences: any[] }) {
    // Sharing and replying only for roles that may save in the family app (Security → Roles And Permission).
    const can = useAccess('family');
    const [w, setW] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [removing, setRemoving] = useState<string | null>(null);
    useEffect(() => { setW(null); }, [child.learner_id]);
    const load = useCallback(() => { gql('query($l:ID!){ familyWeek(learner_id:$l) }', { l: child.learner_id }).then((d) => setW(d.familyWeek)).catch((e) => setError(e.message)); }, [child.learner_id]);
    // Read again whenever the screen comes back into view, so a moment just sent shows at once.
    useFocusEffect(load);
    const remove = (id: string) => gql('mutation($id:ID!){ removeFamilyMoment(id:$id) }', { id }).then(() => { setRemoving(null); setError(null); load(); }).catch((e) => setError(e.message));
    const t = T[lang];
    if (!w) return error ? <LoadError message={error} what="the week" onRetry={load} /> : <Loading />;
    const openForm = (id: string) => router.push({ pathname: '/family/forms', params: { child: child.learner_id, form: id } });
    // Story first, scores second (the mockup's order): consent, stories, the quarter, then reports and conferences.
    return (
        <View style={{ gap: 12 }}>
            {w.to_sign.map((f: any) => (
                <View key={f.consent_id} style={[s.card, { borderColor: C.app, backgroundColor: C.appBg, gap: 4 }]}>
                    <Text style={[s.h2, { fontWeight: '700' }]}>✍ {t.toSign}</Text>
                    <Text style={s.mute}>{FORM_NAMES[f.type] ?? f.type}{FORM_HINT[f.type]?.[lang] ? `. ${FORM_HINT[f.type][lang]}` : ''}</Text>
                    <View style={[s.row, { marginTop: 6 }]}>
                        <Btn title={t.readMore} kind="ghost" style={{ flex: 1, paddingVertical: 8 }} onPress={() => openForm(f.consent_id)} />
                        <Btn title={t.sign} style={{ flex: 1, paddingVertical: 8 }} onPress={() => openForm(f.consent_id)} />
                    </View>
                </View>
            ))}
            {w.stories.length === 0 ? <View style={s.card}><Text style={s.mute}>{t.noStories}</Text></View> : w.stories.map((st: any) => (
                <View key={st.id} style={[s.card, { padding: 0, gap: 0, overflow: 'hidden' }]}>
                    {st.mime_type.startsWith('image/') && <Image source={{ uri: `${session.server}${st.url}` }} style={{ width: '100%', height: 140, backgroundColor: C.line }} resizeMode="cover" accessibilityLabel={st.title} />}
                    <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 3 }}>
                        <Text style={[s.h2, { fontWeight: '700' }]}>{st.title}</Text>
                        {st.description ? <Text style={s.mute}>{st.description}</Text> : null}
                        {st.mime_type.startsWith('audio/') && <Text accessibilityRole="link" style={{ color: C.brand, fontWeight: '600', marginTop: 4 }} onPress={() => Linking.openURL(`${session.server}${st.url}`)}>▶︎ {t.play}</Text>}
                        {st.ask ? <Text style={{ color: C.brand, fontWeight: '600', fontSize: fs(13), marginTop: 4 }}>💬 {t.ask} {child.first_name}: "{st.ask}"</Text> : null}
                        <Text style={[s.mute, { fontSize: 12, marginTop: 4 }]}>{[st.subject, st.theme, day(st.at)].filter(Boolean).join(' · ')}</Text>
                        {can.save('family') && <Replies story={st} lang={lang} />}
                    </View>
                </View>
            ))}
            <View style={[s.card, { gap: 0 }]}>
                <View style={[s.row, { justifyContent: 'space-between', paddingBottom: 6 }]}>
                    <Text style={[s.h2, { fontWeight: '700' }]}>{t.quarter}</Text>
                    {w.quarter && <Text style={s.mute}>{w.quarter.label}</Text>}
                </View>
                {!w.quarter ? <Text style={s.mute}>{t.noQuarter}</Text> : (['aptitude', 'attitude', 'academic'] as const).map((d) => {
                    const b = w.quarter.bands[d], band = BAND[b];
                    return (
                        <View key={d} style={[s.row, s.sep, { justifyContent: 'space-between', paddingVertical: 9 }]}>
                            <Text style={s.body}>{t[d]}</Text>
                            {band ? <Text style={{ color: band.fg, backgroundColor: band.bg, fontSize: fs(12), fontWeight: '700', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20, overflow: 'hidden' }}>{(t as any)[b]}</Text> : <Text style={s.mute}>—</Text>}
                        </View>
                    );
                })}
            </View>
            {can.save('family') && <Btn title={t.share} kind="ghost" onPress={() => router.push({ pathname: '/family/moment', params: { child: child.learner_id, name: child.first_name } })} />}
            {w.moments?.length > 0 && (
                <View style={s.card} accessibilityLabel={t.sent}>
                    <Text style={[s.h2, { fontWeight: '700' }]}>{t.sent}</Text>
                    {w.moments.map((m: any, i: number) => (
                        <View key={m.id} style={[s.row, { paddingVertical: 8, alignItems: 'flex-start' }, i > 0 && s.sep]}>
                            <Image source={{ uri: `${session.server}${m.url}` }} style={{ width: 56, height: 56, borderRadius: 8, backgroundColor: C.line }} resizeMode="cover" accessibilityLabel={m.title} />
                            <View style={{ flex: 1, gap: 2 }}>
                                <Text style={[s.body, { fontWeight: '600' }]}>{m.title}</Text>
                                {m.note ? <Text style={s.mute} numberOfLines={2}>{m.note}</Text> : null}
                                <Text style={[s.mute, { fontSize: fs(12) }]}>{day(m.at)} · <Text style={{ color: m.status === 'approved' ? C.pro : C.mute, fontWeight: '600' }}>{m.status === 'approved' ? `✓ ${t.inPortfolio}` : t.withTeacher}</Text></Text>
                                {removing === m.id ? (
                                    <View style={{ gap: 6, marginTop: 4 }}>
                                        <Text style={s.body}>{t.removeQ}</Text>
                                        <View style={s.row}><Btn title={t.remove} kind="danger" onPress={() => remove(m.id)} /><Btn title={t.cancel} kind="ghost" onPress={() => setRemoving(null)} /></View>
                                    </View>
                                ) : <Text accessibilityRole="button" accessibilityLabel={`${t.remove} ${m.title}`} onPress={() => setRemoving(m.id)} style={{ color: C.beg, fontWeight: '600', fontSize: fs(13), paddingVertical: 6 }}>{t.remove}</Text>}
                            </View>
                        </View>
                    ))}
                </View>
            )}
            <Reports child={child} lang={lang} />
            {conferences.length > 0 && <Text style={[s.card, s.body]} onPress={() => router.push('/family/calendar')}>🗓 Conference {conferences.map((x) => when(x.starts_at)).join(', ')} · <Text style={{ color: C.brand }}>Calendar</Text></Text>}
        </View>
    );
}

function Reports({ child, lang }: { child: Child; lang: Lang }) {
    const [rows, setRows] = useState<any[]>([]);
    const [open, setOpen] = useState<string | null>(null);
    const [r, setR] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql('query($l:ID!){ familyReports(learner_id:$l) }', { l: child.learner_id }).then((d) => setRows(d.familyReports)).catch(() => setRows([])); }, [child.learner_id]);
    useEffect(() => { setR(null); if (open) gql('query($id:ID!,$lang:String){ familyReport(id:$id, lang:$lang) }', { id: open, lang }).then((d) => setR(d.familyReport)).catch((e) => setError(e.message)); }, [open, lang]);
    if (!rows.length) return null;
    const t = lang === 'fil' ? { title: 'Mga ulat', strengths: 'Mga kalakasan', next: 'Susunod na hakbang', explain: 'Paliwanag ng ulat', book: 'Mag-book ng usapan' } : { title: 'Reports', strengths: 'Strengths', next: 'Next steps', explain: 'Explain this report', book: 'Book a conference' };
    return (
        <View style={s.card}>
            <Text style={s.h2}>{t.title}</Text>
            <View style={s.wrap}>{rows.map((x) => <Btn key={x.id} title={x.term_label} kind={open === x.id ? 'primary' : 'ghost'} onPress={() => setOpen(open === x.id ? null : x.id)} />)}</View>
            <ErrorText message={error} />
            {open && !r && !error && <Loading />}
            {r && (
                <View style={{ gap: 10 }}>
                    <Field label={t.strengths}><Text style={s.body}>{r.strengths}</Text></Field>
                    <Field label={t.next}><Text style={s.body}>{r.next_steps}</Text></Field>
                    {r.showcase && <Text style={s.body}>⭐ {r.showcase.title}{r.showcase.reflection ? ` · "${r.showcase.reflection}"` : ''}</Text>}
                    <View style={{ backgroundColor: C.brand2, borderRadius: 10, padding: 12, gap: 6 }}><Text style={s.h2}>{t.explain}</Text><Explain ex={r.explain} lang={lang} /></View>
                    <Btn title={t.book} kind="ghost" onPress={() => router.push('/family/calendar')} />
                </View>
            )}
        </View>
    );
}

/** #28: read the notice, then free choices for photos, nothing pre-ticked. Shown before the child's week. */
function PrivacyNotice({ child, lang, onDone }: { child: Child; lang: Lang; onDone: () => void }) {
    const [notice, setNotice] = useState<any>(null);
    const [f, setF] = useState({ name: '', consent: false, photos: false, class_updates: false });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [tries, setTries] = useState(0);
    useEffect(() => { gql('query($l:ID!,$lang:String){ familyPrivacy(learner_id:$l, lang:$lang) }', { l: child.learner_id, lang }).then((d) => setNotice(d.familyPrivacy.notice)).catch((e) => setError(e.message)); }, [child.learner_id, lang, tries]);
    const sign = async () => {
        setBusy(true); setError(null);
        try { await gql('mutation($l:ID!,$i:JSON!){ signFamilyPrivacyNotice(learner_id:$l, input:$i) }', { l: child.learner_id, i: { ...f, lang } }); onDone(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    };
    if (!notice) return error ? <LoadError message={error} what="the privacy notice" onRetry={() => { setError(null); setTries((n) => n + 1); }} /> : <Loading />;
    return (
        <View style={s.card}>
            <Text style={s.h2}>🛡 {notice.title}</Text>
            <Text style={s.mute}>Before you see {child.first_name}'s learning, please read how the school uses it.</Text>
            {notice.sections.map((x: any) => <View key={x.heading}><Text style={[s.body, { fontWeight: '600' }]}>{x.heading}</Text><Text style={s.body}>{x.body}</Text></View>)}
            <View style={[s.sep, { paddingTop: 10, gap: 8 }]}>
                <Text style={[s.body, { fontWeight: '600' }]}>Your choices (you can change these later in Privacy)</Text>
                <Check on={f.photos} onPress={() => setF({ ...f, photos: !f.photos })} label={`Photos and voice of ${child.first_name} may be in the portfolio shared with me`} />
                <Check on={f.class_updates} onPress={() => setF({ ...f, class_updates: !f.class_updates })} label={`Photos of ${child.first_name} may be in class updates other families see`} />
            </View>
            <Field label="Your full name"><Input value={f.name} onChangeText={(v) => setF({ ...f, name: v })} autoComplete="name" accessibilityLabel="Your full name" /></Field>
            <Check on={f.consent} onPress={() => setF({ ...f, consent: !f.consent })} label={notice.consent} />
            <ErrorText message={error} />
            <Btn title="Continue" onPress={sign} busy={busy} disabled={!f.consent || !f.name.trim()} />
        </View>
    );
}
