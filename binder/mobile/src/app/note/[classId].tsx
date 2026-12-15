// #11 One class note → every learner: the web's ClassNote panel. The teacher writes (or dictates with the keyboard's
// microphone) what happened once; AI, when the school turned it on, suggests entries quoting the teacher's words. Only
// entries the teacher keeps go on records. Online only: the note is drafted on the server.
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { gql } from '../../lib/api';
import { DIMENSIONS, today, useRules } from '../../lib/binder';
import { Btn, Chip, ErrorText, Field, Input, LoadError, Loading, s } from '../../lib/ui';
import { C } from '../../lib/theme';

type Draft = { keep: boolean; learner_id: string; criterion: string; text: string; quote: string | null };
type Note = { id: string; held_on: string; body: string; ai: boolean; by: string; entries: { id: string; name: string; text: string; criterion: string | null }[] };
const criterionText = (c: string) => `${c.split(':')[0].charAt(0).toUpperCase()}${c.split(':')[0].slice(1)} · ${c.split(':').slice(1).join(':')}`;

export default function ClassNote() {
    const { classId } = useLocalSearchParams<{ classId: string }>();
    const { rules } = useRules();
    const [cls, setCls] = useState<{ name: string; roster: [string, string][] } | null>(null);
    const [ai, setAi] = useState(false);
    const [body, setBody] = useState('');
    const [day, setDay] = useState(today);
    const [noteId, setNoteId] = useState<string | null>(null);
    const [drafts, setDrafts] = useState<Draft[] | null>(null);
    const [dropped, setDropped] = useState(0);
    const [open, setOpen] = useState<number | null>(null);
    const [notes, setNotes] = useState<Note[]>([]);
    const [busy, setBusy] = useState<'ai' | 'hand' | 'save' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState<number | null>(null);
    const loadNotes = () => gql('query($c:ID!){ binderClassNotes(class_id:$c) }', { c: classId }).then((d) => setNotes(d.binderClassNotes ?? [])).catch(() => {});
    const [tries, setTries] = useState(0);
    useEffect(() => {
        gql('query($id:ID!){ binderClass(id:$id) }', { id: classId }).then((d) => setCls({ name: d.binderClass.name, roster: d.binderClass.learners.map((l: any): [string, string] => [l.learner_id, l.name]) })).catch((e) => setError(e.message));
        gql('{ binderAiSetting }').then((d) => setAi(!!(d.binderAiSetting?.enabled && d.binderAiSetting?.combo))).catch(() => {});
        loadNotes();
    }, [classId, tries]);
    const criteria = rules ? DIMENSIONS.flatMap(([d]) => rules.criteria[d].map((c) => `${d}:${c}`)) : [];
    const blank = (): Draft => ({ keep: true, learner_id: cls?.roster[0]?.[0] ?? '', criterion: '', text: '', quote: null });
    const start = async (useAi: boolean) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return setError('Write the date as YYYY-MM-DD.');
        setBusy(useAi ? 'ai' : 'hand'); setError(null); setSaved(null);
        try {
            const d = (await gql('mutation($c:ID!,$i:JSON!){ draftBinderClassNote(class_id:$c, input:$i) }', { c: classId, i: { body: body.trim(), held_on: day, use_ai: useAi } })).draftBinderClassNote;
            setNoteId(d.note_id); setDropped(d.dropped);
            setDrafts(useAi ? d.drafts.map((x: any): Draft => ({ keep: true, learner_id: x.learner_id, criterion: x.criterion ?? '', text: x.text, quote: x.quote })) : [blank()]);
            setOpen(useAi ? null : 0);
        } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
    };
    const set = (i: number, patch: Partial<Draft>) => setDrafts((ds) => ds!.map((d, j) => (j === i ? { ...d, ...patch } : d)));
    const kept = (drafts ?? []).filter((d) => d.keep);
    const save = async () => {
        setBusy('save'); setError(null);
        try {
            await gql('mutation($n:ID!,$items:JSON!){ saveBinderClassNoteEntries(note_id:$n, items:$items) }', { n: noteId, items: kept.map(({ keep: _k, criterion, ...d }) => ({ ...d, criterion: criterion || null })) });
            setSaved(kept.length); setDrafts(null); setNoteId(null); setBody(''); loadNotes();
        } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
    };
    if (!cls) return <ScrollView contentContainerStyle={s.screen}>{error ? <LoadError message={error} what="this class" onRetry={() => { setError(null); setTries((n) => n + 1); }} /> : <Loading />}</ScrollView>;
    const nameOf = (id: string) => cls.roster.find(([l]) => l === id)?.[1] ?? 'Choose a learner';
    return (
        <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
            <Stack.Screen options={{ title: `Class note · ${cls.name}` }} />
            {saved != null && <Text accessibilityRole="alert" style={{ color: C.pro }}>✓ {saved} entr{saved === 1 ? 'y' : 'ies'} saved to learners' records.</Text>}
            {!drafts ? (
                <View style={s.card}>
                    <Text style={s.mute}>Write what happened once. Each entry you keep lands on that learner's record, quoting your words. Tap the keyboard's microphone to dictate.</Text>
                    <Field label="Date (YYYY-MM-DD)"><Input value={day} onChangeText={setDay} accessibilityLabel="Date" /></Field>
                    <Field label="What happened"><Input value={body} onChangeText={setBody} multiline style={{ minHeight: 120 }} placeholder="Group work on pond habitats. Lia connected the frog life cycle to our forest unit…" accessibilityLabel="What happened" /></Field>
                    <ErrorText message={error} />
                    <View style={s.wrap}>
                        {ai && <Btn title="✨ Sort into learners with AI" onPress={() => start(true)} busy={busy === 'ai'} disabled={!!busy || !body.trim() || !cls.roster.length} />}
                        <Btn title="＋ Add entries by hand" kind={ai ? 'ghost' : 'primary'} onPress={() => start(false)} busy={busy === 'hand'} disabled={!!busy || !body.trim() || !cls.roster.length} />
                    </View>
                    {!ai && <Text style={s.mute}>AI sorting is off for this school. An administrator can turn it on on the web.</Text>}
                </View>
            ) : (
                <View style={[s.card, { borderColor: C.brand }]}>
                    <Text style={s.mute}>
                        {drafts.some((d) => d.quote) ? "Check each one: untick or change it. Only ticked entries go on learners' records. AI drafts words only; it never scores or labels a child." : 'Write an entry for each learner the note is about.'}
                        {dropped > 0 ? ` ${dropped} AI suggestion${dropped === 1 ? '' : 's'} didn't match a learner, a criterion or your words and were left out.` : ''}
                    </Text>
                    {drafts.length === 0 && <Text style={s.body}>The AI found nothing about individual learners in this note.</Text>}
                    {drafts.map((d, i) => (
                        <View key={i} style={[{ paddingVertical: 8, gap: 6, opacity: d.keep ? 1 : 0.5 }, i > 0 && s.sep]}>
                            <View style={[s.row, { justifyContent: 'space-between' }]}>
                                <Chip label={d.keep ? '✓ Keep' : 'Left out'} on={d.keep} onPress={() => set(i, { keep: !d.keep })} a11y={`Keep entry ${i + 1}`} />
                                <Btn title={open === i ? 'Done' : `${nameOf(d.learner_id)}${d.criterion ? ` · ${d.criterion.split(':').slice(1).join(':')}` : ''}`} kind="ghost" onPress={() => setOpen(open === i ? null : i)} style={{ flex: 1 }} />
                            </View>
                            {open === i && (
                                <>
                                    <Field label="Learner"><View style={s.wrap}>{cls.roster.map(([id, n]) => <Chip key={id} label={n} on={d.learner_id === id} onPress={() => set(i, { learner_id: id })} />)}</View></Field>
                                    <Field label="Criterion"><View style={s.wrap}><Chip label="None" on={!d.criterion} onPress={() => set(i, { criterion: '' })} />{criteria.map((c) => <Chip key={c} label={criterionText(c)} on={d.criterion === c} onPress={() => set(i, { criterion: c })} />)}</View></Field>
                                </>
                            )}
                            <Input value={d.text} onChangeText={(v) => set(i, { text: v })} multiline accessibilityLabel={`Entry ${i + 1}`} placeholder="What this learner did" />
                            {d.quote && <Text style={s.mute}>From your note: “{d.quote}”</Text>}
                        </View>
                    ))}
                    <ErrorText message={error} />
                    <View style={s.wrap}>
                        <Btn title="＋ Add one" kind="ghost" onPress={() => { setDrafts([...drafts, blank()]); setOpen(drafts.length); }} />
                        <Btn title={`Save ${kept.length} entr${kept.length === 1 ? 'y' : 'ies'}`} onPress={save} busy={busy === 'save'} disabled={!!busy || !kept.length || kept.some((d) => !d.text.trim() || !d.learner_id)} />
                        <Btn title="Cancel" kind="ghost" onPress={() => { setDrafts(null); setNoteId(null); }} />
                    </View>
                </View>
            )}
            {notes.length > 0 && (
                <View style={s.card}>
                    <Text style={s.h2}>Earlier class notes · {notes.length}</Text>
                    {notes.map((n, i) => (
                        <View key={n.id} style={[{ paddingVertical: 8, gap: 2 }, i > 0 && s.sep]}>
                            <Text style={s.mute}>{n.held_on.slice(0, 10)} · {n.by}{n.ai ? ' · sorted with AI, confirmed by the teacher' : ''}</Text>
                            <Text style={s.body}>{n.body}</Text>
                            {n.entries.map((e) => <Text key={e.id} style={s.mute}><Text style={{ color: C.ink, fontWeight: '600' }}>{e.name}</Text>{e.criterion ? ` · ${criterionText(e.criterion)}` : ''}: {e.text}</Text>)}
                        </View>
                    ))}
                </View>
            )}
            {!drafts && <Btn title="Back to Today" kind="ghost" onPress={() => router.back()} />}
        </ScrollView>
    );
}
