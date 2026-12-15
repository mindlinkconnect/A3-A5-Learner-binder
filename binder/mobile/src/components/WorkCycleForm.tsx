// #29 Casa work cycle on the phone: what the child chose, how deep and how long they concentrated, repetitions and the
// lesson stage. No rubric, no quiz, no 1-4 band. Goes through the offline queue like an observation, so it saves with
// no connection and sends later. Same fields as the web's WorkCycleForm (backend binder/casa.ts).
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { submit } from '../lib/queue';
import { today } from '../lib/binder';
import { Btn, Chip, ErrorText, Field, Input, s } from '../lib/ui';
import { C, fs } from '../lib/theme';

const AREAS = [['practical_life', 'Practical life'], ['sensorial', 'Sensorial'], ['language', 'Language'], ['math', 'Math'], ['culture', 'Culture']] as const;
const DEPTH = [['brief', 'Brief'], ['sustained', 'Some'], ['deep', 'Deep']] as const;
const STAGES = [['presented', 'Shown'], ['practicing', 'Practice'], ['mastered', 'Mastered']] as const;
const REPEATS = [[1, '1×'], [2, '2×'], [3, '3×'], [4, '4+']] as const;
const blank = { work: '', chosen: true, concentration: '', minutes: '', repetitions: 0, stage: '', next: '', note: '', social: '' };
/** #29 How the child worked: observed, never a score. */
export const SOCIAL = [['alone_calm', 'Worked alone, calm'], ['alone_help', 'Alone, needed help'], ['with_friend', 'With a friend'], ['small_group', 'In a small group'], ['watching', 'Watched others']] as const;

/** The area stays for the next child (a guide often watches one shelf); the rest clears after a save. */
export function WorkCycleForm({ learnerId, name, classId, saveLabel, onSaved }: { learnerId: string; name: string; classId?: string; saveLabel: string; onSaved: (how: 'sent' | 'waiting') => void }) {
    const [area, setArea] = useState('');
    const [f, setF] = useState(blank);
    const [started, setStarted] = useState<number | null>(null);
    const [tick, setTick] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const timer = useRef<ReturnType<typeof setInterval> | null>(null);
    useEffect(() => { setF(blank); setStarted(null); setError(null); }, [learnerId]);
    useEffect(() => {
        if (started == null) return;
        timer.current = setInterval(() => setTick((t) => t + 1), 1000);
        return () => { if (timer.current) clearInterval(timer.current); };
    }, [started]);
    const set = <K extends keyof typeof blank>(k: K, v: (typeof blank)[K]) => setF((x) => ({ ...x, [k]: v }));
    // ⏱ Starts when the child begins; tapping again writes the whole minutes into Minutes (at least 1).
    const elapsed = started == null ? 0 : Math.floor((Date.now() - started) / 1000);
    const toggleTimer = () => {
        if (started == null) return setStarted(Date.now());
        set('minutes', String(Math.max(1, Math.round(elapsed / 60))));
        setStarted(null);
    };
    const save = async () => {
        if (!area || !f.work.trim() || !f.concentration || !f.stage) return setError('Pick the area, name the work, and tap concentration and lesson stage.');
        setBusy(true); setError(null);
        const r = await submit({
            learner_id: learnerId, class_id: classId ?? null, observed_on: today(), area, work: f.work.trim(), chosen_freely: f.chosen,
            concentration: f.concentration, minutes: f.minutes === '' ? null : Number(f.minutes), repetitions: f.repetitions || null,
            stage: f.stage, next_lesson: f.next.trim() || null, note: f.note.trim() || null, social: f.social || null,
        }, name, 'cycle');
        setBusy(false);
        if (typeof r === 'object') return setError(r.error);
        setF(blank); setStarted(null);
        onSaved(r);
    };
    void tick;
    return (
        <View style={s.card} accessibilityLabel={`Work cycle for ${name}`}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={s.h2}>{name} <Text style={s.mute}>· work cycle</Text></Text>
                <Text style={{ fontSize: fs(11), color: C.pro, fontWeight: '600' }}>● Saves offline</Text>
            </View>
            <ErrorText message={error} />
            <Field label="Area"><View style={s.wrap}>{AREAS.map(([k, l]) => <Chip key={k} label={l} on={area === k} onPress={() => setArea(k)} />)}</View></Field>
            <Field label="Work or material"><Input value={f.work} onChangeText={(v) => set('work', v)} maxLength={120} placeholder="Pink tower, Sandpaper letters, Pouring water…" /></Field>
            <View style={s.wrap}>
                <Chip label="Chose it freely" on={f.chosen} onPress={() => set('chosen', true)} />
                <Chip label="Invited by guide" on={!f.chosen} onPress={() => set('chosen', false)} />
            </View>
            <Field label="Concentration">
                <View style={{ gap: 8 }}>
                    <View style={[s.row, { gap: 8 }]}>
                        <Input value={f.minutes} onChangeText={(v) => set('minutes', v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" placeholder="min" accessibilityLabel="Minutes" style={{ width: 80 }} />
                        <Btn title={started == null ? '⏱ Start timer' : `⏱ ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')} · tap to stop`} kind="ghost" onPress={toggleTimer} />
                    </View>
                    <View style={s.wrap}>{DEPTH.map(([k, l]) => <Chip key={k} label={l} on={f.concentration === k} onPress={() => set('concentration', k)} />)}</View>
                </View>
            </Field>
            <Field label="Repeated the work"><View style={s.wrap}>{REPEATS.map(([n, l]) => <Chip key={n} label={l} a11y={`Repeated ${l}`} on={f.repetitions === n} onPress={() => set('repetitions', f.repetitions === n ? 0 : n)} />)}</View></Field>
            <Field label="Lesson stage"><View style={s.wrap}>{STAGES.map(([k, l]) => <Chip key={k} label={l} on={f.stage === k} onPress={() => set('stage', k)} />)}</View></Field>
            <Field label="Next lesson to present (optional)"><Input value={f.next} onChangeText={(v) => set('next', v)} maxLength={120} placeholder="Brown stair" /></Field>
            <Field label="How they worked (optional)"><View style={s.wrap}>{SOCIAL.map(([k, l]) => <Chip key={k} label={l} on={f.social === k} onPress={() => set('social', f.social === k ? '' : k)} />)}</View></Field>
            <Field label="Note (optional)"><Input value={f.note} onChangeText={(v) => set('note', v)} maxLength={1000} multiline /></Field>
            <Btn title={saveLabel} onPress={save} busy={busy} />
        </View>
    );
}
