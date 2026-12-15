// #7 Capture to portfolio: a photo from the camera (or the library), straight to the learner's portfolio through the
// same private upload as the web (startBinderEvidenceUpload, then the bytes to the one-time link). Online only, and
// the photo is deleted from the app's cache once sent, so pictures of children don't stay on the tablet.
// For staff, a voice note (or typed words) can be drafted into an observation (VoiceDraft) and approved straight into the
// portfolio ("Approve → Portfolio"). With `family`, a parent shares a moment from home (#8): the same upload through startFamilyMomentUpload, arriving as a
// draft the teacher reviews.
import { useState } from 'react';
import { Image, Platform, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { gql, session } from '../lib/api';
import { SUBJECTS } from '../lib/binder';
import { Btn, Chip, ErrorText, Field, Input, s } from '../lib/ui';
import { C } from '../lib/theme';
import { VoiceDraft, type Drafted } from './VoiceDraft';

const MAX_MB = 100;

export function Capture({ learnerId, onDone, family }: { learnerId: string; onDone: () => void; family?: { name: string } }) {
    const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
    const [title, setTitle] = useState('');
    const [subject, setSubject] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState(false);
    const [drafted, setDrafted] = useState<Drafted>({ description: '', criterion: null });
    const pick = async (camera: boolean) => {
        setError(null);
        if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return setError('Allow the camera in Settings to take photos for portfolios.');
        const r = await (camera ? ImagePicker.launchCameraAsync({ quality: 0.8 }) : ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 }));
        if (!r.canceled) setAsset(r.assets[0]);
    };
    const drop = () => { if (asset && Platform.OS !== 'web') { try { new File(asset.uri).delete(); } catch { /* already gone */ } } setAsset(null); };
    const send = async (approve = false) => {
        if (!asset) return;
        setBusy(true); setError(null);
        try {
            const body: Blob = Platform.OS === 'web' ? asset.file! : new File(asset.uri);
            if (body.size > MAX_MB * 1024 * 1024) throw new Error(`The photo is over ${MAX_MB} MB`);
            const mime = asset.mimeType ?? 'image/jpeg';
            const file = { file_name: asset.fileName ?? `photo-${Date.now()}.${mime.split('/')[1] ?? 'jpg'}`, mime_type: mime, size: body.size };
            const t = family
                ? (await gql('mutation($i:JSON!){ startFamilyMomentUpload(input:$i) }', { i: { learner_id: learnerId, title: title.trim() || null, note: note.trim() || null, ...file } })).startFamilyMomentUpload
                : (await gql('mutation($i:JSON!){ startBinderEvidenceUpload(input:$i) }', { i: { learner_id: learnerId, title: title.trim() || null, subject: subject || null, description: drafted.description.trim() || null, criterion: drafted.criterion, ...file } })).startBinderEvidenceUpload;
            const r = await fetch(`${session.server}${t.url}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body });
            if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `Upload failed (${r.status})`);
            // "Approve → Portfolio": the teacher has read the words, so the piece goes in approved rather than as a draft.
            const stored = await r.json().catch(() => null);
            if (approve && stored?.id) await gql('mutation($id:ID!){ approveBinderEvidence(id:$id) }', { id: stored.id });
            drop(); setTitle(''); setNote(''); setDrafted({ description: '', criterion: null }); setSent(true);
        } catch (e) {
            const m = (e as Error).message;
            setError(m.startsWith("Can't reach") ? `Photos are sent straight to ${family ? 'the school' : 'the portfolio'}, so this needs a connection. Try again when you are online.` : m);
        } finally { setBusy(false); }
    };
    if (sent) return (
        <View style={s.card}>
            <Text style={{ color: C.pro }}>{family ? `✓ Sent to ${family.name}'s teacher. They'll look at it and may add it to the portfolio.` : '✓ Added to the portfolio. It shows there after a virus check.'}</Text>
            <View style={s.row}><Btn title="Add another" kind="ghost" onPress={() => setSent(false)} /><Btn title="Done" onPress={onDone} /></View>
        </View>
    );
    return (
        <View style={s.card}>
            <Text style={s.h2}>{family ? '📷 Share a moment from home' : '📷 Add to portfolio'}</Text>
            {family && <Text style={s.mute}>A photo of {family.name} learning at home goes to their teacher. Only {family.name}, please: not other children.</Text>}
            <ErrorText message={error} />
            {!asset ? (
                <View style={s.row}>
                    <Btn title="Take a photo" onPress={() => pick(true)} />
                    <Btn title="Choose a photo" kind="ghost" onPress={() => pick(false)} />
                    <Btn title="Cancel" kind="ghost" onPress={onDone} />
                </View>
            ) : (
                <>
                    <Image source={{ uri: asset.uri }} style={{ width: '100%', height: 220, borderRadius: 10, backgroundColor: C.line }} resizeMode="contain" accessibilityLabel="The photo to add" />
                    <Field label="Title (optional)"><Input value={title} onChangeText={setTitle} maxLength={200} accessibilityLabel="Title" /></Field>
                    {family ? <Field label="What happened? (optional)"><Input value={note} onChangeText={setNote} maxLength={1000} multiline accessibilityLabel="What happened?" /></Field>
                        : <Field label="Subject"><View style={s.wrap}>{SUBJECTS.map((x) => <Chip key={x} label={x} on={subject === x} onPress={() => setSubject(subject === x ? '' : x)} />)}</View></Field>}
                    {!family && <VoiceDraft learnerId={learnerId} value={drafted} onChange={setDrafted} />}
                    <View style={[s.row, { flexWrap: 'wrap' }]}>
                        {!family && drafted.description.trim()
                            ? <><Btn title="Approve → Portfolio" onPress={() => send(true)} busy={busy} /><Btn title="Save as draft" kind="ghost" onPress={() => send(false)} /></>
                            : <Btn title={family ? 'Send to the teacher' : 'Send to portfolio'} onPress={() => send(false)} busy={busy} />}
                        <Btn title="Retake" kind="ghost" onPress={drop} />
                    </View>
                </>
            )}
        </View>
    );
}
