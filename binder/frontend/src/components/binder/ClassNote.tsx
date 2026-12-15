// One note for the whole class (mockup #11; backend binder/classnote.ts). The teacher writes or dictates what happened
// once; AI (when an administrator has turned it on) suggests which learners and criteria it is about, each quoting the
// teacher's words. The teacher ticks, edits or adds entries, and only confirmed ones go on learners' records.
import { useEffect, useRef, useState } from 'react';
import { Loader2, Sparkles, Plus, Check, X, Mic, Square } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner } from '@tracker/ui/components/erp/_shared.tsx';
import { DIMENSIONS, Field, Select, cardCls, fmtDay, useBinderRules, type Option } from './shared';

type Draft = { keep: boolean; learner_id: string; criterion: string; text: string; quote: string | null };
type Note = { id: string; held_on: string; body: string; ai: boolean; by: string; entries: { id: string; name: string; text: string; quote: string | null; criterion: string | null }[] };
const today = () => { const d = new Date(); return new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const criterionText = (c: string | null) => (c ? `${c.split(':')[0].charAt(0).toUpperCase()}${c.split(':')[0].slice(1)} · ${c.split(':').slice(1).join(':')}` : null);

/** Dictation with the browser's own speech recognition, where it has one (Chrome, Edge, Safari). */
function useDictation(onText: (t: string) => void) {
    const rec = useRef<any>(null);
    const [on, setOn] = useState(false);
    const Speech = typeof window !== 'undefined' ? (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition : null;
    const start = () => {
        const r = new Speech();
        r.continuous = true; r.interimResults = false; r.lang = 'en-PH';
        r.onresult = (e: any) => onText(Array.from(e.results).slice(e.resultIndex).map((x: any) => x[0].transcript).join(' '));
        r.onend = () => setOn(false);
        r.start(); rec.current = r; setOn(true);
    };
    return { supported: !!Speech, on, start, stop: () => rec.current?.stop() };
}

export function ClassNotePanel({ classId, roster, onSaved }: { classId: string; roster: Option[]; onSaved: () => void }) {
    const { rules } = useBinderRules();
    const [ai, setAi] = useState<{ enabled: boolean; combo: boolean } | null>(null);
    const [day, setDay] = useState(today);
    const [body, setBody] = useState('');
    const [noteId, setNoteId] = useState<string | null>(null);
    const [drafts, setDrafts] = useState<Draft[] | null>(null);
    const [dropped, setDropped] = useState(0);
    const [busy, setBusy] = useState<'ai' | 'hand' | 'save' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notes, setNotes] = useState<Note[]>([]);
    const dictation = useDictation((t) => setBody((b) => `${b}${b && !b.endsWith(' ') ? ' ' : ''}${t.trim()}`));
    const criteria: Option[] = rules ? DIMENSIONS.flatMap(([d, l]) => rules.criteria[d].map((c): Option => [`${d}:${c}`, `${l} · ${c}`])) : [];
    const loadNotes = () => gql(`query($c:ID!){ binderClassNotes(class_id:$c) }`, { c: classId }).then((d) => setNotes(d.binderClassNotes ?? [])).catch(() => {});
    useEffect(() => { gql(`{ binderAiSetting }`).then((d) => setAi(d.binderAiSetting ?? { enabled: false, combo: false })).catch(() => setAi({ enabled: false, combo: false })); }, []);
    useEffect(() => { setDrafts(null); setNoteId(null); loadNotes(); }, [classId]);

    const start = async (useAi: boolean) => {
        setBusy(useAi ? 'ai' : 'hand'); setError(null);
        try {
            const d = (await gql(`mutation($c:ID!,$i:JSON!){ draftBinderClassNote(class_id:$c, input:$i) }`, { c: classId, i: { body: body.trim(), held_on: day, use_ai: useAi } })).draftBinderClassNote;
            setNoteId(d.note_id); setDropped(d.dropped);
            setDrafts(useAi ? d.drafts.map((x: any): Draft => ({ keep: true, learner_id: x.learner_id, criterion: x.criterion ?? '', text: x.text, quote: x.quote })) : [{ keep: true, learner_id: roster[0]?.[0] ?? '', criterion: '', text: '', quote: null }]);
        } catch (e: any) { setError(e.message); } finally { setBusy(null); }
    };
    const set = (i: number, patch: Partial<Draft>) => setDrafts((ds) => ds!.map((d, j) => (j === i ? { ...d, ...patch } : d)));
    const kept = (drafts ?? []).filter((d) => d.keep);
    const save = async () => {
        setBusy('save'); setError(null);
        try {
            await gql(`mutation($n:ID!,$items:JSON!){ saveBinderClassNoteEntries(note_id:$n, items:$items) }`, { n: noteId, items: kept.map(({ keep: _k, criterion, ...d }) => ({ ...d, criterion: criterion || null })) });
            setDrafts(null); setNoteId(null); setBody(''); loadNotes(); onSaved();
        } catch (e: any) { setError(e.message); } finally { setBusy(null); }
    };
    return (
        <section aria-label="One note for the whole class" className={cn(cardCls, 'p-4 space-y-3')}>
            <div>
                <h2 className="text-sm font-semibold text-foreground">One note for the whole class</h2>
                <p className="text-xs text-muted-foreground">Write or dictate what happened once. Each confirmed entry lands on that learner's record, quoting your words.</p>
            </div>
            {!drafts && (
                <>
                    <div className="flex items-end gap-2 flex-wrap">
                        <Field label="Date" className="w-40"><input type="date" value={day} max={today()} onChange={(e) => setDay(e.target.value)} className={inputCls} /></Field>
                        {dictation.supported && (!dictation.on
                            ? <button type="button" onClick={dictation.start} className={btnGhost}><Mic className="w-3 h-3" /> Dictate</button>
                            : <button type="button" onClick={dictation.stop} className={cn(btnGhost, 'text-destructive')}><Square className="w-3 h-3" /> Stop</button>)}
                    </div>
                    <Field label="What happened"><textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Group work on pond habitats. Lia connected the frog life cycle to our forest unit; Marco helped Jae find the right card…" className={inputCls} /></Field>
                    <div className="flex gap-2 flex-wrap">
                        {ai?.enabled && ai.combo && <button onClick={() => start(true)} disabled={!!busy || !body.trim() || !roster.length} className={btnPrimary}>{busy === 'ai' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />} Sort into learners with AI</button>}
                        <button onClick={() => start(false)} disabled={!!busy || !body.trim() || !roster.length} className={btnGhost}><Plus className="w-3 h-3" /> Add entries by hand</button>
                    </div>
                    {ai && !ai.enabled && <p className="text-xs text-muted-foreground">AI sorting is off for this school. An administrator can turn it on under Quarters.</p>}
                </>
            )}
            <ErrorBanner message={error} />
            {drafts && (
                <div className="space-y-2 rounded-lg border border-primary/40 p-3">
                    <p className="text-xs text-muted-foreground">
                        {drafts.some((d) => d.quote) ? "Check each one: untick or change it. Only ticked entries go on learners' records. AI drafts words only; it never scores or labels a child." : 'Write an entry for each learner the note is about.'}
                        {dropped > 0 && ` ${dropped} AI suggestion${dropped === 1 ? '' : 's'} didn't match a learner, a criterion or your words and were left out.`}
                    </p>
                    {drafts.length === 0 && <p className="text-sm text-muted-foreground">The AI found nothing about individual learners in this note.</p>}
                    {drafts.map((d, i) => (
                        <div key={i} className={cn('flex items-start gap-2 flex-wrap', !d.keep && 'opacity-50')}>
                            <input type="checkbox" checked={d.keep} onChange={(e) => set(i, { keep: e.target.checked })} aria-label={`Keep entry ${i + 1}`} className="mt-7" />
                            <Field label="Learner" className="w-40"><Select value={d.learner_id} onChange={(v) => set(i, { learner_id: v })} options={roster} /></Field>
                            <Field label="Criterion" className="w-56"><Select value={d.criterion} onChange={(v) => set(i, { criterion: v })} options={criteria} empty="— None —" /></Field>
                            <Field label="Entry" className="flex-1 min-w-56"><input value={d.text} onChange={(e) => set(i, { text: e.target.value })} className={inputCls} /></Field>
                            {d.quote && <p className="basis-full pl-6 text-xs text-muted-foreground">From your note: “{d.quote}”</p>}
                        </div>
                    ))}
                    <div className="flex gap-2 flex-wrap">
                        <button onClick={() => setDrafts([...drafts, { keep: true, learner_id: roster[0]?.[0] ?? '', criterion: '', text: '', quote: null }])} className={btnGhost}><Plus className="w-3 h-3" /> Add one</button>
                        <button onClick={save} disabled={!!busy || !kept.length || kept.some((d) => !d.text.trim() || !d.learner_id)} className={btnPrimary}>{busy === 'save' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Save {kept.length} entr{kept.length === 1 ? 'y' : 'ies'}</button>
                        <button onClick={() => { setDrafts(null); setNoteId(null); }} className={btnGhost}><X className="w-3 h-3" /> Cancel</button>
                    </div>
                </div>
            )}
            {notes.length > 0 && (
                <details>
                    <summary className="text-xs text-muted-foreground cursor-pointer">Earlier class notes · {notes.length}</summary>
                    <ul className="mt-2 space-y-3">
                        {notes.map((n) => (
                            <li key={n.id} className="text-sm border-t border-border pt-2">
                                <p className="text-xs text-muted-foreground">{fmtDay(n.held_on)} · {n.by}{n.ai && ' · sorted with AI, confirmed by the teacher'}</p>
                                <p className="text-foreground whitespace-pre-wrap">{n.body}</p>
                                <ul className="text-xs text-muted-foreground mt-1">{n.entries.map((e) => <li key={e.id}><b className="text-foreground font-medium">{e.name}</b>{e.criterion && ` · ${criterionText(e.criterion)}`}: {e.text}</li>)}</ul>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
        </section>
    );
}
