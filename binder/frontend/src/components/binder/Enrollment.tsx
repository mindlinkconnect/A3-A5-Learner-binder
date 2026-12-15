// Enroll, transfer, withdraw (mockup #101; backend binder/enrollment.ts): the school office assigns a class from a
// day, sees the learner's history, and records a transfer or withdrawal. Records are never deleted from here.
import { useEffect, useState } from 'react';
import { Loader2, ArrowLeftRight, PauseCircle, Check } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner } from '@tracker/ui/components/erp/_shared.tsx';
import { LEVELS, Field, Select, cardCls, fmtDay, optionLabel } from './shared';

const todayStr = () => new Date().toISOString().slice(0, 10);
const age = (dob: string) => Math.floor((Date.now() - +new Date(dob)) / (365.25 * 864e5));

export function EnrollmentTab({ learnerId, d: initial }: { learnerId: string; d: any }) {
    const [d, setD] = useState<any>(initial);
    const [f, setF] = useState({ class_id: initial.classes[0]?.id ?? initial.options[0]?.id ?? '', starts_on: todayStr() });
    const [leaving, setLeaving] = useState<null | { kind: string; on: string; school: string; note: string }>(null);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const act = async (q: string, key: string, vars: Record<string, unknown>, ask: string) => {
        if (!confirm(ask)) return;
        setError(null); setNote(null);
        try { setD((await gql(q, { l: learnerId, ...vars }))[key]); return true; } catch (e: any) { setError(e.message); return false; }
    };
    const target = d.options.find((o: any) => o.id === f.class_id);
    const future = f.starts_on > todayStr();
    return (
        <section aria-label="Enrollment" className={cn(cardCls, 'p-4 space-y-4')}>
            <dl className="grid sm:grid-cols-4 gap-2 text-sm">
                <div><dt className="text-xs text-muted-foreground">Learner ID (LRN)</dt><dd className="text-foreground font-mono">{d.learner_number ?? '—'}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Born</dt><dd className="text-foreground">{d.date_of_birth ? `${new Date(d.date_of_birth).getUTCFullYear()} · age ${age(d.date_of_birth)}` : '—'}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Level</dt><dd className="text-foreground">{d.level_code ? optionLabel(LEVELS, d.level_code) : '—'}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Class</dt><dd className="text-foreground">{d.classes.map((c: any) => c.name).join(', ') || 'No class'}</dd></div>
            </dl>
            {d.left ? <p className="rounded-lg bg-muted p-3 text-sm text-foreground">{d.left.reason === 'transfer' ? `Transferred${d.left.school ? ` to ${d.left.school}` : ''}` : 'Withdrawn'} on {fmtDay(d.left.on)}. Records are kept by the retention rules.</p> : <>
                <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-foreground">Assign class</h3>
                    <div className="flex gap-3 items-end flex-wrap">
                        <Field label="Class" className="w-56"><Select value={f.class_id} onChange={(v) => setF({ ...f, class_id: v })} options={d.options.map((o: any) => [o.id, o.name])} /></Field>
                        <Field label="From" className="w-44"><input type="date" min={todayStr()} value={f.starts_on} onChange={(e) => setF({ ...f, starts_on: e.target.value })} className={inputCls} /></Field>
                        <button onClick={async () => { if (await act(`mutation($l:ID!,$i:JSON!){ assignBinderClass(learner_id:$l, input:$i) }`, 'assignBinderClass', { i: f }, `Assign ${d.name} to ${target?.name} from ${f.starts_on}?`)) setNote(future ? 'Saved. The move happens on that day.' : 'Class assigned.'); }} disabled={!f.class_id} className={btnPrimary}>Save class</button>
                    </div>
                    {target && <p className="text-xs text-muted-foreground">From {fmtDay(f.starts_on)} · {target.teachers.length ? `${target.teachers.join(', ')} will see ${d.name.split(' ')[0]} from that day` : 'This class has no teacher yet'}</p>}
                    {d.pending.map((m: any) => <p key={m.id} className="text-xs text-warning">Waiting: joins {m.class_name} on {fmtDay(m.starts_on)}</p>)}
                    {note && <p role="status" className="text-sm text-success"><Check className="inline w-4 h-4" /> {note}</p>}
                </div>
                <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-foreground">Other actions</h3>
                    {!leaving ? <div className="flex gap-2 flex-wrap">
                        <button onClick={() => setLeaving({ kind: 'transfer', on: todayStr(), school: '', note: '' })} className={btnGhost}><ArrowLeftRight className="w-3 h-3" /> Transfer to another school</button>
                        <button onClick={() => setLeaving({ kind: 'withdraw', on: todayStr(), school: '', note: '' })} className={btnGhost}><PauseCircle className="w-3 h-3" /> Withdraw</button>
                    </div> : (
                        <div className="rounded-lg border border-destructive/40 p-3 space-y-3">
                            <div className="grid sm:grid-cols-3 gap-3">
                                <Field label="Last day"><input type="date" value={leaving.on} onChange={(e) => setLeaving({ ...leaving, on: e.target.value })} className={inputCls} /></Field>
                                {leaving.kind === 'transfer' && <Field label="New school"><input value={leaving.school} onChange={(e) => setLeaving({ ...leaving, school: e.target.value })} className={inputCls} /></Field>}
                                <Field label="Note (optional)"><input value={leaving.note} onChange={(e) => setLeaving({ ...leaving, note: e.target.value })} className={inputCls} /></Field>
                            </div>
                            <p className="text-xs text-muted-foreground">{d.name} leaves every class. Nothing is deleted: records are kept by the retention rules.</p>
                            <div className="flex gap-2">
                                <button onClick={async () => { if (await act(`mutation($l:ID!,$i:JSON!){ leaveBinderSchool(learner_id:$l, input:$i) }`, 'leaveBinderSchool', { i: leaving }, `${leaving.kind === 'transfer' ? 'Transfer' : 'Withdraw'} ${d.name}?`)) setLeaving(null); }} className={cn(btnPrimary, 'bg-destructive')}>{leaving.kind === 'transfer' ? 'Record the transfer' : 'Withdraw'}</button>
                                <button onClick={() => setLeaving(null)} className={btnGhost}>Cancel</button>
                            </div>
                        </div>
                    )}
                    <p className="text-xs text-muted-foreground">To archive the record, use Learners. Archiving keeps it by the retention rules.</p>
                </div>
            </>}
            <ErrorBanner message={error} />
            <div>
                <h3 className="text-sm font-semibold text-foreground">History</h3>
                <ul className="text-sm space-y-0.5">{d.history.map((h: any, i: number) => <li key={i} className="text-foreground"><span className="text-xs text-muted-foreground w-24 inline-block">{fmtDay(h.at)}</span>{h.what}{h.detail && <span className="text-xs text-muted-foreground"> · {h.detail}</span>}</li>)}</ul>
            </div>
        </section>
    );
}

/** Loads the card; only the school office can (the tab stays hidden for everyone else). */
export function useEnrollment(learnerId: string) {
    const [d, setD] = useState<any>(null);
    useEffect(() => { gql(`query($l:ID!){ binderEnrollment(learner_id:$l) }`, { l: learnerId }).then((r) => setD(r.binderEnrollment)).catch(() => setD(null)); }, [learnerId]);
    return d;
}
export const EnrollmentLoading = () => <Loader2 className="w-5 h-5 animate-spin text-primary" />;
