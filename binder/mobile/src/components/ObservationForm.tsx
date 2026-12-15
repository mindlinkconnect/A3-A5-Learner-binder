// #2 Daily observation log, ported from frontend/src/components/binder/Observations.tsx: dropdown-free taps, the
// school's criteria and 1–N scale. A draft stays on the device per learner until it is saved; saving goes through
// the offline queue (#19), so it works with no connection.
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { kv } from '../lib/storage';
import { mine } from '../lib/api';
import { submit } from '../lib/queue';
import { DIMENSIONS, SUBJECTS, keyLabel, today, type BinderRules } from '../lib/binder';
import { Btn, Chip, ErrorText, Field, Input, s } from '../lib/ui';
import { C, fs } from '../lib/theme';
import { useLang } from './family';

type Draft = { subject: string; kind: string; obs: Record<string, string>; ratings: Record<string, number[]>; points: string; total: string; note: string; at: string };
const KEY = (id: string) => mine(`draft.${id}`);
const EMPTY = { obs: {}, ratings: {}, points: '', total: '', note: '' };

export function ObservationForm({ learnerId, name, classId, rules, saveLabel, onSaved }: { learnerId: string; name: string; classId?: string; rules: BinderRules; saveLabel: string; onSaved: (how: 'sent' | 'waiting') => void }) {
    const [lang] = useLang();
    const [subject, setSubject] = useState('');
    const [kind, setKind] = useState('formative');
    const [obs, setObs] = useState<Record<string, string>>({});
    const [ratings, setRatings] = useState<Record<string, number[]>>({});
    const [points, setPoints] = useState('');
    const [total, setTotal] = useState('');
    const [note, setNote] = useState('');
    const [kept, setKept] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const loadedFor = useRef<string | null>(null);

    // Another learner: show their draft. Subject and type carry over to the next learner, as on the web.
    useEffect(() => {
        loadedFor.current = null;
        kv.get<Draft>(KEY(learnerId)).then((d) => {
            const v = d ?? { ...EMPTY, at: null };
            setObs(v.obs); setRatings(v.ratings); setPoints(v.points); setTotal(v.total); setNote(v.note); setKept(d?.at ?? null); setError(null);
            if (d) { setSubject(d.subject); setKind(d.kind); }
            loadedFor.current = learnerId;
        });
    }, [learnerId]);
    useEffect(() => {
        if (loadedFor.current !== learnerId) return;
        const empty = !Object.keys(obs).length && !Object.values(ratings).some((r) => r.some(Boolean)) && !points && !total && !note.trim();
        kv.set(KEY(learnerId), empty ? null : { subject, kind, obs, ratings, points, total, note, at: kept ?? new Date().toISOString() });
    }, [learnerId, subject, kind, obs, ratings, points, total, note]);

    const clear = () => { setObs({}); setRatings({}); setPoints(''); setTotal(''); setNote(''); setKept(null); kv.set(KEY(learnerId), null); };
    const rate = (dim: string, i: number, n: number) => setRatings((r) => {
        const row = [...(r[dim] ?? rules.criteria[dim].map(() => 0))];
        row[i] = row[i] === n ? 0 : n;
        return { ...r, [dim]: row };
    });
    const save = async () => {
        const half = DIMENSIONS.find(([d]) => ratings[d]?.some(Boolean) && !ratings[d].every(Boolean));
        if (half) return setError(`Rate every ${half[1].toLowerCase()} criterion, or clear the ones you tapped.`);
        const filled = Object.keys(obs).length || Object.values(ratings).some((r) => r.every(Boolean)) || total || note.trim();
        if (!filled) return setError('Pick at least one observation, rating or score.');
        setBusy(true); setError(null);
        const r = await submit({
            learner_id: learnerId, class_id: classId ?? null, observed_on: today(), subject: subject.trim() || null, kind, observations: obs,
            ratings: Object.fromEntries(Object.entries(ratings).filter(([, x]) => x.every(Boolean))),
            points: points === '' ? null : Number(points), total: total === '' ? null : Number(total), note: note.trim() || null,
        }, name).catch((e) => ({ error: (e as Error).message }));
        setBusy(false);
        if (typeof r === 'object') return setError(r.error);
        clear();
        onSaved(r);
    };
    const pct = Number(total) > 0 && points !== '' ? Math.round((Number(points) / Number(total)) * 100) : null;
    return (
        <View style={s.card} accessibilityLabel={`Observation for ${name}`}>
            <Text style={s.h2}>{name}</Text>
            {kept && <View style={s.row}><Text style={s.mute}>📝 Draft kept on this tablet since {new Date(kept).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text><Text onPress={clear} style={[s.mute, { textDecorationLine: 'underline' }]}>Discard</Text></View>}
            <ErrorText message={error} />
            <Field label="Subject"><View style={s.wrap}>{SUBJECTS.map((x) => <Chip key={x} label={x} on={subject === x} onPress={() => setSubject(subject === x ? '' : x)} />)}</View></Field>
            <Field label="Type"><View style={s.wrap}>{[['formative', 'Formative'], ['summative', 'Summative']].map(([k, l]) => <Chip key={k} label={l} on={kind === k} onPress={() => setKind(k)} />)}</View></Field>
            {/* With Filipino chosen, the school's Filipino words show beside the English (as on the web). */}
            {Object.entries(rules.observation_options).map(([k, options]) => (
                <Field key={k} label={keyLabel(k)}>
                    <View style={s.wrap}>{options.map((o, i) => <Chip key={o} label={lang === 'fil' && rules.observation_options_fil?.[k]?.[i] ? `${o} · ${rules.observation_options_fil[k][i]}` : o} on={obs[k] === o} onPress={() => setObs(({ [k]: cur, ...rest }) => (cur === o ? rest : { ...rest, [k]: o }))} />)}</View>
                </Field>
            ))}
            {DIMENSIONS.map(([dim, label]) => (
                <View key={dim} style={{ gap: 6, marginTop: 4 }}>
                    <Text style={[s.h2, { fontSize: fs(14) }]}>{label} <Text style={s.mute}>(1–{rules.scale_max})</Text></Text>
                    {rules.criteria[dim].map((c, i) => {
                        const n = ratings[dim]?.[i];
                        const hint = n ? rules.level_hints?.[dim]?.[i]?.[n - 1] : null;
                        return (
                            <View key={c} style={[s.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
                                <View style={{ flex: 1, minWidth: 140 }}><Text style={s.body}>{c}</Text>{hint ? <Text style={[s.mute, { fontStyle: 'italic' }]}>{hint}</Text> : null}</View>
                                <View style={s.row}>{Array.from({ length: rules.scale_max }, (_, k) => k + 1).map((v) => <Chip key={v} square label={String(v)} a11y={`${c} ${v}`} on={n === v} onPress={() => rate(dim, i, v)} />)}</View>
                            </View>
                        );
                    })}
                </View>
            ))}
            <View style={[s.row, { alignItems: 'flex-end' }]}>
                <View style={{ flex: 1 }}><Field label="Quiz points"><Input keyboardType="number-pad" value={points} onChangeText={setPoints} /></Field></View>
                <View style={{ flex: 1 }}><Field label="Out of"><Input keyboardType="number-pad" value={total} onChangeText={setTotal} /></Field></View>
                <Text style={[s.mute, { width: 48, paddingBottom: 12 }]}>{pct != null ? `${pct}%` : ''}</Text>
            </View>
            <Field label="Note (optional)"><Input multiline maxLength={1000} value={note} onChangeText={setNote} /></Field>
            <Btn title={saveLabel} onPress={save} busy={busy} />
            <Text style={[s.mute, { color: C.mute }]}>Saved on this tablet first, then sent. No connection? It sends when you're back online.</Text>
        </View>
    );
}
