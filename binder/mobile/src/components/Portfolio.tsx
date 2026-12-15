// #45 Portfolio on the learner page: the web's evidence cards. Approve a draft, share an approved piece with the family,
// remove your own. Files come through signed links that expire after 10 minutes; nothing is saved on the device.
import { useEffect, useState } from 'react';
import { Alert, Image, Linking, Platform, Text, View } from 'react-native';
import { gql, session } from '../lib/api';
import { useAccess } from '../lib/access';
import { Btn, Empty, ErrorText, Input, Loading, s } from '../lib/ui';
import { C, fs } from '../lib/theme';

export type Evidence = { replies?: { id: string; body: string; at: string; by: string }[]; learner_name?: string; learner_id: string; subject: string | null; term_id: string | null; id: string; title: string; description: string | null; status: string; shared_at: string | null; ask_at_home: string | null; from_home: boolean; mime_type: string; file_name: string; created_at: string; by: string; mine: boolean; url: string };

const ask = (q: string) => (Platform.OS === 'web' ? Promise.resolve(window.confirm(q))
    : new Promise<boolean>((ok) => Alert.alert(q, undefined, [{ text: 'Cancel', style: 'cancel', onPress: () => ok(false) }, { text: 'Yes', style: 'destructive', onPress: () => ok(true) }])));

/** One learner's portfolio, or (no learnerId) every learner's this teacher teaches or supports, with whose each piece is. */
export function Portfolio({ learnerId, reload, filter, starred, onLoaded }: { learnerId?: string; reload: number; filter?: (e: Evidence) => boolean; starred?: Set<string>; onLoaded?: (rows: Evidence[]) => void }) {
    // Approve, share and remove only for roles that may save on the portfolio (Security → Roles And Permission).
    const can = useAccess('binder');
    const [rows, setRows] = useState<Evidence[] | null>(null);
    // #8 "Ask Lia": sharing first offers a question the family can ask at home (optional).
    const [sharing, setSharing] = useState<string | null>(null);
    const [question, setQuestion] = useState('');
    const [error, setError] = useState<string | null>(null);
    const load = () => gql('query($l:ID){ binderEvidence(learner_id:$l) }', { l: learnerId ?? null }).then((d) => { setRows(d.binderEvidence); onLoaded?.(d.binderEvidence); setError(null); }).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [learnerId, reload]);
    const act = async (q: string, v: Record<string, unknown>, question?: string) => {
        if (question && !(await ask(question))) return;
        try { await gql(q, v); load(); } catch (e) { setError((e as Error).message); }
    };
    return (
        <View style={s.card}>
            <Text style={s.h2}>Portfolio</Text>
            <ErrorText message={error} />
            {!rows ? (!error && <Loading />) : rows.length === 0 ? <Empty icon="🗂" title="Portfolio is empty" hint="Photos and voice notes you approve appear here" />
                : filter && !rows.some(filter) ? <Text style={s.mute}>Nothing matches these filters.</Text> : (filter ? rows.filter(filter) : rows).map((e, i) => {
                const src = `${session.server}${e.url}`;
                const image = e.mime_type.startsWith('image/') && e.mime_type !== 'image/heic';
                return (
                    <View key={e.id} style={[{ paddingVertical: 10, gap: 6 }, i > 0 && s.sep]}>
                        {image ? <Image source={{ uri: src }} style={{ width: '100%', height: 180, borderRadius: 10, backgroundColor: C.bg }} resizeMode="cover" accessibilityLabel={e.title} />
                            : <Btn title={`${e.mime_type.startsWith('audio/') ? '🎧' : e.mime_type.startsWith('video/') ? '🎬' : '📄'} Open ${e.file_name}`} kind="ghost" onPress={() => Linking.openURL(src)} />}
                        <View style={[s.row, { justifyContent: 'space-between' }]}>
                            <Text style={[s.body, { fontWeight: '600', flex: 1 }]}>{starred?.has(e.id) ? '⭐ ' : ''}{e.title}</Text>
                            <Text style={{ fontSize: fs(12), fontWeight: '600', color: e.status === 'approved' ? C.pro : C.app }}>{e.status === 'approved' ? 'Approved' : 'Draft · review'}</Text>
                        </View>
                        <Text style={s.mute}>{!learnerId && e.learner_name ? `${e.learner_name} · ` : ''}{e.from_home ? '🏠 From home · ' : ''}{e.created_at.slice(0, 10)} · {e.by}</Text>
                        {e.description ? <Text style={s.body}>{e.description}</Text> : null}
                        {e.shared_at && e.ask_at_home ? <Text style={[s.mute, { color: C.brand }]}>💬 Ask at home: "{e.ask_at_home}"</Text> : null}
                        {/* #37 What the family said about this piece. */}
                        {e.replies?.map((r) => <Text key={r.id} style={[s.body, { backgroundColor: C.bg, borderRadius: 8, padding: 8, overflow: 'hidden' }]}>{r.body}<Text style={s.mute}>{'\n'}{r.by} · {r.at.slice(0, 10)}</Text></Text>)}
                        {sharing === e.id && (
                            <View style={{ gap: 6 }}>
                                <Input value={question} onChangeText={setQuestion} maxLength={200} placeholder="Which animal would you add?" accessibilityLabel="A question for home (optional)" />
                                <Text style={s.mute}>A question for home (optional). The family sees it with the piece.</Text>
                                <View style={s.row}>
                                    <Btn title="Share" onPress={async () => { await act('mutation($id:ID!,$s:Boolean!,$a:String){ shareBinderEvidence(id:$id, share:$s, ask:$a) }', { id: e.id, s: true, a: question.trim() || null }); setSharing(null); setQuestion(''); }} />
                                    <Btn title="Cancel" kind="ghost" onPress={() => setSharing(null)} />
                                </View>
                            </View>
                        )}
                        <View style={s.wrap}>
                            {e.status === 'draft' && can.save('portfolio') && <Btn title="✓ Approve" kind="ghost" onPress={() => act('mutation($id:ID!){ approveBinderEvidence(id:$id) }', { id: e.id })} />}
                            {e.status === 'approved' && sharing !== e.id && can.save('share') && <Btn title={e.shared_at ? '✓ Shared with family' : 'Share with family'} kind="ghost"
                                onPress={() => { if (e.shared_at) act('mutation($id:ID!,$s:Boolean!){ shareBinderEvidence(id:$id, share:$s) }', { id: e.id, s: false }, `Stop sharing "${e.title}" with the family?`); else { setSharing(e.id); setQuestion(e.ask_at_home ?? ''); } }} />}
                            {e.mine && can.save('portfolio') && <Btn title="Remove" kind="ghost" onPress={() => act('mutation($id:ID!){ deleteBinderEvidence(id:$id) }', { id: e.id }, `Remove "${e.title}" from the portfolio?`)} />}
                        </View>
                    </View>
                );
            })}
            {rows && rows.length > 0 && <Text style={s.mute}>File links expire after 10 minutes. Pull down to refresh them.</Text>}
        </View>
    );
}
