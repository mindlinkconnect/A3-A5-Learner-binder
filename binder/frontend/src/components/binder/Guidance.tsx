// A learner's Wellbeing tab (mockup #80, #84, #85, #115) and the counselor's Home & context (#81); backend guidance.ts.
// Teachers see classroom strategies and the check-in timing, never results or notes; the counselor sends them.
import { useEffect, useState } from 'react';
import { Loader2, Lock, Send, Check, MessageCircle } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, Select, cardCls, fmtDay, type Option } from './shared';

type W = { counselor: boolean; strategies: { items: string[]; note: string | null; from: string; at: string } | null; plan: { frequency: string; weekday: number | null; time: string; starts_on: string; ends_on: string; format?: string } | null; suggested: string[] };
const DAYS = ['', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays'];
const FORMATS: Option[] = [['drawing', 'Drawing together'], ['walk_talk', 'Walk & talk'], ['lunch_bunch', 'Lunch bunch'], ['feelings_cards', 'Feelings cards']];
const planText = (p: NonNullable<W['plan']>) => `${p.frequency === 'daily' ? 'Daily' : p.frequency === 'weekly' ? `Weekly · ${DAYS[p.weekday ?? 0]}` : `Every 2 weeks · ${DAYS[p.weekday ?? 0]}`} at ${p.time}, until ${fmtDay(p.ends_on)}`;

export function GuidancePanel({ learnerId, onConcern }: { learnerId: string; onConcern: () => void }) {
    const [w, setW] = useState<W | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($l:ID!){ binderWellbeing(learner_id:$l) }`, { l: learnerId }).then((d) => setW(d.binderWellbeing)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [learnerId]);
    if (!w) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    return (
        <div className="space-y-4">
            {!w.counselor && <p className="text-xs text-muted-foreground flex items-center gap-1.5"><Lock className="w-3 h-3" /> You see classroom strategies only. Results and notes stay with Guidance.</p>}
            <div className="grid md:grid-cols-2 gap-4">
                <section aria-label="Classroom strategies" className={cn(cardCls, 'p-4 space-y-2')}>
                    <h2 className="text-sm font-semibold text-foreground">Classroom strategies</h2>
                    {w.strategies ? (
                        <>
                            <p className="text-xs text-muted-foreground">From {w.strategies.from} · {fmtDay(w.strategies.at)}</p>
                            <ul className="list-disc pl-5 text-sm text-foreground space-y-0.5">{w.strategies.items.map((s) => <li key={s}>{s}</li>)}</ul>
                            {w.strategies.note && <p className="text-xs text-muted-foreground">{w.strategies.note}</p>}
                        </>
                    ) : <p className="text-sm text-muted-foreground">None yet.</p>}
                </section>
                <section aria-label="Check-in plan" className={cn(cardCls, 'p-4 space-y-2')}>
                    <h2 className="text-sm font-semibold text-foreground">Check-in plan</h2>
                    {w.plan ? <p className="text-sm text-foreground">With Guidance · {planText(w.plan)}{w.plan.format && <span className="text-muted-foreground"> · {FORMATS.find(([k]) => k === w.plan!.format)?.[1]}</span>}</p> : <p className="text-sm text-muted-foreground">No check-ins planned.</p>}
                    {!w.counselor && w.plan && <p className="text-xs text-muted-foreground">So they aren't marked absent at that time.</p>}
                </section>
            </div>
            {w.counselor && <SendStrategies learnerId={learnerId} suggested={w.suggested} onSent={load} />}
            {w.counselor && <PlanCheckins learnerId={learnerId} onSaved={load} />}
            <Thread learnerId={learnerId} onConcern={onConcern} />
        </div>
    );
}

/** #85: pick strategies, add a note, and see exactly what the teacher will get. */
function SendStrategies({ learnerId, suggested, onSent }: { learnerId: string; suggested: string[]; onSent: () => void }) {
    const [picked, setPicked] = useState<string[]>([]);
    const [own, setOwn] = useState('');
    const [note, setNote] = useState('');
    const [error, setError] = useState<string | null>(null);
    const items = [...picked, ...(own.trim() ? [own.trim()] : [])];
    const send = async () => { try { await gql(`mutation($l:ID!,$i:JSON!){ sendBinderStrategies(learner_id:$l, input:$i) }`, { l: learnerId, i: { items, note: note.trim() || null } }); setPicked([]); setOwn(''); setNote(''); onSent(); } catch (e: any) { setError(e.message); } };
    return (
        <section aria-label="Send strategies" className={cn(cardCls, 'p-4 space-y-2')}>
            <h2 className="text-sm font-semibold text-foreground">Send strategies to the teachers</h2>
            {suggested.map((s) => <label key={s} className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={picked.includes(s)} onChange={(e) => setPicked(e.target.checked ? [...picked, s] : picked.filter((x) => x !== s))} /> {s}</label>)}
            <Field label="Add your own"><input value={own} onChange={(e) => setOwn(e.target.value)} className={inputCls} /></Field>
            <Field label="Optional note"><input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className={inputCls} /></Field>
            <p className="text-xs text-muted-foreground">The teachers will see {items.length} strateg{items.length === 1 ? 'y' : 'ies'} and the check-in timing. Not the results, the record or your notes.</p>
            <ErrorBanner message={error} />
            <button onClick={send} disabled={!items.length} className={btnPrimary}><Send className="w-3 h-3" /> Send to the teachers</button>
        </section>
    );
}

/** #84: repeating, low-pressure check-ins; the teacher learns only the timing. */
function PlanCheckins({ learnerId, onSaved }: { learnerId: string; onSaved: () => void }) {
    const [f, setF] = useState({ frequency: 'weekly', weekday: '4', time: '13:30', weeks: '6', format: 'drawing', tell_teacher: true });
    const [error, setError] = useState<string | null>(null);
    const save = async () => { try { await gql(`mutation($l:ID!,$i:JSON!){ planBinderCheckins(learner_id:$l, input:$i) }`, { l: learnerId, i: { ...f, weekday: Number(f.weekday), weeks: Number(f.weeks) } }); setError(null); onSaved(); } catch (e: any) { setError(e.message); } };
    return (
        <section aria-label="Plan check-ins" className={cn(cardCls, 'p-4 space-y-2')}>
            <h2 className="text-sm font-semibold text-foreground">Plan check-ins</h2>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <Field label="How often"><Select value={f.frequency} onChange={(v) => setF({ ...f, frequency: v })} options={[['daily', 'Daily'], ['weekly', 'Weekly'], ['biweekly', 'Every 2 weeks']]} /></Field>
                {f.frequency !== 'daily' && <Field label="Day"><Select value={f.weekday} onChange={(v) => setF({ ...f, weekday: v })} options={[1, 2, 3, 4, 5].map((d) => [String(d), DAYS[d]] as const)} /></Field>}
                <Field label="Time"><input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} className={inputCls} /></Field>
                <Field label="For"><Select value={f.weeks} onChange={(v) => setF({ ...f, weeks: v })} options={[2, 4, 6, 8, 10].map((n) => [String(n), `${n} weeks`] as const)} /></Field>
                <Field label="Format"><Select value={f.format} onChange={(v) => setF({ ...f, format: v })} options={FORMATS} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={f.tell_teacher} onChange={(e) => setF({ ...f, tell_teacher: e.target.checked })} /> Tell the teachers the day and time (only that), so they aren't marked absent</label>
            <p className="text-xs text-muted-foreground">Parents learn of it only after a share to them is authorized.</p>
            <ErrorBanner message={error} />
            <button onClick={save} className={btnPrimary}><Check className="w-3 h-3" /> Save plan</button>
        </section>
    );
}

/** #115: a short planning thread. Anything that sounds like a concern is pointed to the concern form. */
function Thread({ learnerId, onConcern }: { learnerId: string; onConcern: () => void }) {
    const [rows, setRows] = useState<{ id: string; body: string; by: string; mine: boolean; at: string; read_by?: string[] }[]>([]);
    const [body, setBody] = useState('');
    const [warn, setWarn] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($l:ID!){ binderGuidanceThread(learner_id:$l) }`, { l: learnerId }).then((d) => setRows(d.binderGuidanceThread)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [learnerId]);
    const post = async (notAConcern = false) => {
        try {
            const r = (await gql(`mutation($l:ID!,$b:String!,$n:Boolean){ askBinderGuidance(learner_id:$l, body:$b, not_a_concern:$n) }`, { l: learnerId, b: body, n: notAConcern })).askBinderGuidance;
            if (r.concern) return setWarn(true);
            setBody(''); setWarn(false); load();
        } catch (e: any) { setError(e.message); }
    };
    return (
        <section aria-label="Ask Guidance" className={cn(cardCls, 'p-4 space-y-2')}>
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5"><MessageCircle className="w-4 h-4" /> Ask Guidance</h2>
            <p className="text-xs text-muted-foreground">For planning questions. If a child tells you something or you're worried, use Log a concern instead.</p>
            <ErrorBanner message={error} />
            <ul className="space-y-1.5">{rows.map((m) => <li key={m.id} className={cn('text-sm rounded-lg px-3 py-2 max-w-[85%]', m.mine ? 'bg-primary/10 ml-auto' : 'bg-muted')}><span className="text-foreground">{m.body}</span><span className="block text-[11px] text-muted-foreground">{m.by} · {new Date(m.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{m.read_by && m.read_by.length > 0 && ` · read by ${m.read_by.join(', ')}`}</span></li>)}</ul>
            {warn && (
                <div className="rounded-lg bg-destructive/10 p-3 space-y-2 text-sm">
                    <p className="text-foreground">This sounds like a concern. Concerns go through the concern form, so the counselor and the safeguarding lead get it at once.</p>
                    <div className="flex gap-2"><button onClick={onConcern} className={btnPrimary}>Log a concern</button><button onClick={() => post(true)} className={btnGhost}>It's only a planning question</button></div>
                </div>
            )}
            <div className="flex gap-2"><input aria-label="Write a question" value={body} onChange={(e) => { setBody(e.target.value); setWarn(false); }} placeholder="Write a question…" className={inputCls} /><button onClick={() => post()} disabled={!body.trim()} className={btnGhost}><Send className="w-3 h-3" /></button></div>
        </section>
    );
}

/** #81: the counselor's Home & context panel. Never used to blame a family; shared with parents only by authorization. */
export function HomeContextPanel({ learnerId }: { learnerId: string }) {
    const [d, setD] = useState<any>(null);
    const [f, setF] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($l:ID!){ binderHomeContext(learner_id:$l) }`, { l: learnerId }).then((r) => { setD(r.binderHomeContext); setF({ languages: '', quiet_place: null, responsibilities: 'unknown', online_supervised: 'unknown', notes: '', ...r.binderHomeContext.data }); }).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [learnerId]);
    if (!f) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const CHECK: Option[] = [['unknown', "Check, don't assume"], ['confirmed', 'Confirmed fine'], ['concern', 'A concern']];
    const save = async () => { try { await gql(`mutation($l:ID!,$i:JSON!){ saveBinderHomeContext(learner_id:$l, input:$i) }`, { l: learnerId, i: f }); setError(null); load(); } catch (e: any) { setError(e.message); } };
    return (
        <section aria-label="Home & context" className={cn(cardCls, 'p-4 space-y-3')}>
            <p className="text-xs text-muted-foreground">Restricted · logged. Never used to blame a family. Shared with parents only by authorization.{d?.updated_at && ` Last updated ${fmtDay(d.updated_at)} by ${d.by}.`}</p>
            <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Languages at home"><input value={f.languages ?? ''} onChange={(e) => setF({ ...f, languages: e.target.value })} className={inputCls} /></Field>
                <Field label="Quiet place to work"><Select value={f.quiet_place == null ? '' : f.quiet_place ? 'yes' : 'no'} onChange={(v) => setF({ ...f, quiet_place: v === '' ? null : v === 'yes' })} options={[['yes', 'Yes'], ['no', 'No']]} empty="Not known" /></Field>
                <Field label="Responsibilities beyond their age?"><Select value={f.responsibilities} onChange={(v) => setF({ ...f, responsibilities: v })} options={CHECK} /></Field>
                <Field label="Online contact supervised?"><Select value={f.online_supervised} onChange={(v) => setF({ ...f, online_supervised: v })} options={CHECK} /></Field>
            </div>
            <Field label="Notes"><textarea rows={3} value={f.notes ?? ''} onChange={(e) => setF({ ...f, notes: e.target.value })} className={inputCls} /></Field>
            <ErrorBanner message={error} />
            <button onClick={save} className={btnPrimary}><Check className="w-3 h-3" /> Save</button>
        </section>
    );
}
