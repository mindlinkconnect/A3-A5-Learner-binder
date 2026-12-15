// #7 "Photo + voice note → a draft observation": the teacher records what the child did (up to a minute) or types it;
// the server turns the recording into words (our own Whisper; the recording isn't kept) and, with the Binder's AI on,
// drafts one observation tagged to an A3 criterion, quoting the teacher. The teacher edits it before anything is saved.
// "AI drafts words only. It never scores or labels a child."
import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { File } from 'expo-file-system';
import { gql } from '../lib/api';
import { keyLabel } from '../lib/binder';
import { Btn, ErrorText, Field, Input, s } from '../lib/ui';
import { C, fs } from '../lib/theme';

const MAX_SECONDS = 60;
export type Drafted = { description: string; criterion: string | null };

/** The recording as base64: a file on the phone, a blob: address in the web preview. */
async function base64Of(uri: string) {
    if (Platform.OS !== 'web') return new File(uri).base64();
    const blob = await (await fetch(uri)).blob();
    return await new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
}

export function VoiceDraft({ learnerId, value, onChange }: { learnerId: string; value: Drafted; onChange: (d: Drafted) => void }) {
    const recorder = useAudioRecorder(RecordingPresets.LOW_QUALITY);
    const rec = useAudioRecorderState(recorder, 250);
    const [typed, setTyped] = useState('');
    const [busy, setBusy] = useState(false);
    const [heard, setHeard] = useState<string | null>(null);
    const [ai, setAi] = useState<boolean | null>(null);
    const [error, setError] = useState<string | null>(null);
    const secs = Math.floor((rec.durationMillis ?? 0) / 1000);
    // A minute is all Whisper takes: stop there.
    useEffect(() => { if (rec.isRecording && secs >= MAX_SECONDS) stop(); }, [secs, rec.isRecording]);
    const draft = async (input: { audio?: string; text?: string }) => {
        setBusy(true); setError(null);
        try {
            const r = (await gql('mutation($l:ID!,$i:JSON!){ draftBinderCapture(learner_id:$l, input:$i) }', { l: learnerId, i: { ...input, lang: 'en-US' } })).draftBinderCapture;
            setHeard(r.transcript); setAi(r.ai);
            onChange(r.draft ? { description: r.draft.text, criterion: r.draft.criterion } : { description: r.transcript, criterion: value.criterion });
        } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    };
    const start = async () => {
        setError(null);
        if (!(await AudioModule.requestRecordingPermissionsAsync()).granted) return setError('Allow the microphone in Settings to record a voice note.');
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
    };
    async function stop() {
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) return;
        try { await draft({ audio: await base64Of(uri) }); }
        finally { if (Platform.OS !== 'web') { try { new File(uri).delete(); } catch { /* already gone */ } } }
    }
    return (
        <View style={{ gap: 8, borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 10 }} accessibilityLabel="What did they do?">
            <Text style={s.h2}>🎙 What did they do?</Text>
            <View style={[s.row, { flexWrap: 'wrap' }]}>
                {rec.isRecording
                    ? <Btn title={`■ Stop · 0:${String(secs).padStart(2, '0')}`} kind="danger" onPress={stop} />
                    : <Btn title="🎙 Record a voice note" kind="ghost" busy={busy} onPress={start} />}
                <Text style={s.mute}>Up to a minute · Taglish OK</Text>
            </View>
            <View style={[s.row, { alignItems: 'flex-end' }]}>
                <Input value={typed} onChangeText={setTyped} placeholder="…or type it" multiline maxLength={4000} accessibilityLabel="Or type what they did" style={{ flex: 1 }} />
                <Btn title="Draft" kind="ghost" busy={busy} disabled={!typed.trim()} onPress={() => draft({ text: typed.trim() })} />
            </View>
            <ErrorText message={error} />
            {heard !== null && <Text style={s.mute}>Heard: "{heard}"</Text>}
            {(heard !== null || value.description) && (
                <>
                    {ai !== null && <Text style={{ fontSize: fs(12), fontWeight: '700', color: ai ? '#7a4fb5' : C.mute }}>{ai ? '✦ Draft — check and edit it before approving' : 'AI is off for the Binder: your words are below to edit.'}</Text>}
                    <Field label="What you saw"><Input value={value.description} onChangeText={(v) => onChange({ ...value, description: v })} multiline maxLength={2000} /></Field>
                    {value.criterion && (
                        <View style={[s.row, { flexWrap: 'wrap' }]}>
                            <Text style={{ fontSize: fs(12), color: C.brand, backgroundColor: C.brand2, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' }}>{keyLabel(value.criterion.split(':')[0])} · {value.criterion.split(':').slice(1).join(':')}</Text>
                            <Text accessibilityRole="button" onPress={() => onChange({ ...value, criterion: null })} style={{ color: C.mute, padding: 4 }}>Remove tag</Text>
                        </View>
                    )}
                    <Text style={[s.mute, { fontSize: fs(11) }]}>AI drafts words only. It never scores or labels a child.</Text>
                </>
            )}
        </View>
    );
}
