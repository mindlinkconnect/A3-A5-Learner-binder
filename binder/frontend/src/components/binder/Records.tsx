// /binder/records (backend binder/safeguarding.ts): restricted. Safety flags with their clock (#4, #74), concerns sent
// to you, the caseload (#49), a new record (#72), the record itself (#73) with its timeline (#9) and the sharing route
// (#17), and emergency access for the safeguarding lead (#22). Every view is audited on the server.
import { useEffect, useState } from 'react';
import { ShieldAlert, Loader2, Plus, Check, X, AlertTriangle, Lock, Clock, ArrowLeft } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, Select, cardCls, fmtDay, type Option } from './shared';
import { AuditLog } from './StaffDirectory';
import { useStepUp } from '@tracker/ui/components/auth/StepUp.tsx';

type Flag = { id: string; reference: string; learner_id: string; learner_name: string; raised_at: string; ack_due_at: string; escalated_at: string | null; acknowledged_at: string | null; acknowledged_by: string | null; checklist: Record<string, boolean>; note: string | null };
type Inbox = { id: string; reference: string; learner_id: string; learner_name: string; in_danger: boolean; created_at: string; to_me: boolean; unseen: boolean; sent: boolean };
type Row = { id: string; reference: string; learner_id: string; learner_name: string; level: string | null; grade: string | null; type: string; status: string; risk: string; owner: string; mine: boolean; review_on: string | null; has_plan: boolean; next_step: string | null; flag: string | null };
const CHECKS: Option[] = [['seen', 'Learner seen by a trusted adult'], ['guardian', 'Guardian contacted (if safe to do so)'], ['record', 'Record opened or updated'], ['plan', 'Support plan in place']];
const TYPES: Option[] = [['concern', 'Concern'], ['disclosure', 'Disclosure'], ['referral', 'Referral'], ['flag_followup', 'Flag follow-up']];
const RISKS: Option[] = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']];
const STEPS: Option[] = [['homeroom', 'Homeroom'], ['guidance', 'Guidance'], ['parents', 'Parents']];
const BASES: Option[] = [['consent', 'Parental consent on file'], ['policy', 'School policy'], ['lead_decision', 'Safeguarding lead decision']];
const label = (list: Option[], k: string | null) => list.find(([v]) => v === k)?.[1] ?? k ?? '—';
const left = (iso: string, now: number) => { const ms = +new Date(iso) - now; if (ms <= 0) return 'overdue'; const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
function useNow() { const [n, setN] = useState(Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), 1000); return () => clearInterval(t); }, []); return n; }

export function BinderRecords() {
    const params = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
    const [open, setOpen] = useState<string | null>(params.get('record'));
    const [newFor, setNewFor] = useState<{ learner_id: string; learner_name: string; concern_id?: string; flag_id?: string } | null>(null);
    const pick = (id: string | null) => { setOpen(id); window.history.replaceState(null, '', id ? `?record=${id}` : window.location.pathname); };
    return (
        <div className="p-6 max-w-6xl space-y-4">
            <PageHeader icon={<ShieldAlert className="w-5 h-5 text-primary" />} title="Records" subtitle="Restricted. Every view is logged. For guidance counselors and the safeguarding lead" />
            {open ? <RecordView id={open} onBack={() => pick(null)} /> : newFor ? <NewRecord seed={newFor} onDone={(id) => { setNewFor(null); pick(id); }} onCancel={() => setNewFor(null)} /> : (
                <>
                    <Flags onRecord={(f) => setNewFor({ learner_id: f.learner_id, learner_name: f.learner_name, flag_id: f.id })} />
                    <Concerns onRecord={(c) => setNewFor({ learner_id: c.learner_id, learner_name: c.learner_name, concern_id: c.id })} />
                    <Caseload onOpen={pick} />
                    <AuditLog quiet />
                </>
            )}
        </div>
    );
}

function Flags({ onRecord }: { onRecord: (f: Flag) => void }) {
    const [rows, setRows] = useState<Flag[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const now = useNow();
    const load = () => gql(`{ binderFlags }`).then((d) => setRows(d.binderFlags)).catch((e) => setError(e.message));
    useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t); }, []);
    const act = async (q: string, v: Record<string, unknown>) => { try { await gql(q, v); setError(null); load(); } catch (e: any) { setError(e.message); } };
    if (!rows?.length) return error ? <ErrorBanner message={error} /> : null;
    return (
        <section aria-label="Safety flags" className="space-y-2">
            <ErrorBanner message={error} />
            {rows.map((f) => (
                <article key={f.id} className={cn('rounded-xl p-4 space-y-2', f.acknowledged_at ? cn(cardCls, 'border-warning/60') : 'bg-destructive text-white')}>
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div>
                            <p className={cn('text-[11px] font-semibold uppercase tracking-wider', f.acknowledged_at ? 'text-warning' : 'opacity-80')}>Safety flag {f.reference} · raised {new Date(f.raised_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}{f.escalated_at && ' · escalated to backup'}</p>
                            <p className={cn('text-base font-bold', !f.acknowledged_at || 'text-foreground')}>{f.learner_name} needs follow-up</p>
                        </div>
                        {!f.acknowledged_at ? (
                            <div className="text-right">
                                <p className="text-2xl font-extrabold tabular-nums">{left(f.ack_due_at, now)}</p>
                                <p className="text-xs opacity-80">left to acknowledge before escalation</p>
                            </div>
                        ) : <p className="text-xs text-muted-foreground">Acknowledged by {f.acknowledged_by} · {new Date(f.acknowledged_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>}
                    </div>
                    {!f.acknowledged_at ? <button onClick={() => act(`mutation($id:ID!){ acknowledgeBinderFlag(id:$id) }`, { id: f.id })} className="rounded-lg bg-white text-destructive text-sm font-semibold px-4 py-2">Acknowledge now</button> : (
                        <div className="space-y-2">
                            <p className="text-xs font-semibold text-foreground">Before closing</p>
                            {CHECKS.map(([k, l]) => (
                                <label key={k} className="flex items-center gap-2 text-sm text-foreground">
                                    <input type="checkbox" checked={!!f.checklist[k]} onChange={(e) => act(`mutation($id:ID!,$i:JSON!){ updateBinderFlag(id:$id, input:$i) }`, { id: f.id, i: { checklist: { [k]: e.target.checked } } })} /> {l}
                                </label>
                            ))}
                            <div className="flex gap-2 flex-wrap">
                                <button onClick={() => onRecord(f)} className={btnGhost}><Plus className="w-3 h-3" /> Open a record</button>
                                <button onClick={() => { const note = prompt('A short note for the flag (optional)') ?? undefined; act(`mutation($id:ID!,$i:JSON!){ updateBinderFlag(id:$id, input:$i) }`, { id: f.id, i: { close: true, ...(note ? { note } : {}) } }); }}
                                    disabled={CHECKS.some(([k]) => !f.checklist[k])} className={btnPrimary}>Close flag{CHECKS.some(([k]) => !f.checklist[k]) && ` · ${CHECKS.filter(([k]) => !f.checklist[k]).length} steps left`}</button>
                            </div>
                        </div>
                    )}
                </article>
            ))}
        </section>
    );
}

function Concerns({ onRecord }: { onRecord: (c: Inbox) => void }) {
    const [rows, setRows] = useState<Inbox[] | null>(null);
    const [view, setView] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`{ binderMyConcerns }`).then((d) => setRows(d.binderMyConcerns.filter((c: Inbox) => c.to_me))).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const openIt = async (id: string) => { try { setView((await gql(`query($id:ID!){ binderConcern(id:$id) }`, { id })).binderConcern); load(); } catch (e: any) { setError(e.message); } };
    if (!rows?.length) return error ? <ErrorBanner message={error} /> : null;
    return (
        <section aria-label="Concerns sent to you" className={cn(cardCls, 'p-4 space-y-2')}>
            <h2 className="text-sm font-semibold text-foreground">Concerns sent to you</h2>
            <ErrorBanner message={error} />
            <ul>
                {rows.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 py-2 border-t border-border first:border-t-0">
                        <button onClick={() => openIt(c.id)} className="text-left">
                            <span className={cn('block text-sm text-foreground', c.unseen && 'font-semibold')}>{c.learner_name} · {c.reference}{c.in_danger && <span className="text-destructive"> · in danger</span>}</span>
                            <span className="block text-xs text-muted-foreground">{new Date(c.created_at).toLocaleString()}{c.unseen && ' · new'}</span>
                        </button>
                        <button onClick={() => onRecord(c)} className={btnGhost}><Plus className="w-3 h-3" /> Open a record</button>
                    </li>
                ))}
            </ul>
            {view && (
                <div className="rounded-lg border border-border p-3 space-y-1.5">
                    <div className="flex justify-between"><b className="text-sm text-foreground">{view.reference} · {view.learner_name}</b><button onClick={() => setView(null)} aria-label="Close"><X className="w-4 h-4 text-muted-foreground" /></button></div>
                    <p className="text-xs text-muted-foreground">From {view.by} · {new Date(view.happened_at).toLocaleString()}{view.place && ` · ${view.place}`}</p>
                    <p className="text-sm text-foreground whitespace-pre-wrap">{view.what}</p>
                    {view.child_words && <p className="text-sm text-foreground italic">“{view.child_words}”</p>}
                    {view.additions.map((a: any, i: number) => <p key={i} className="text-xs text-muted-foreground">Added by {a.by}, {new Date(a.at).toLocaleString()}: <span className="text-foreground">{a.text}</span></p>)}
                </div>
            )}
        </section>
    );
}

function Caseload({ onOpen }: { onOpen: (id: string) => void }) {
    const [d, setD] = useState<{ lead: boolean; counts: Record<string, number>; rows: Row[] } | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`{ binderCaseload }`).then((r) => setD(r.binderCaseload)).catch((e) => setError(e.message)); }, []);
    if (!d) return error ? <p className="text-sm text-muted-foreground">{error}</p> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const tile = (n: number, l: string) => <div className="rounded-lg border border-border p-3"><b className="block text-2xl font-bold text-foreground">{n}</b><span className="text-xs text-muted-foreground">{l}</span></div>;
    return (
        <section aria-label="Caseload" className={cn(cardCls, 'p-4 space-y-3')}>
            <h2 className="text-sm font-semibold text-foreground">{d.lead ? 'All records (status only unless you own one)' : 'Your caseload'}</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{tile(d.counts.open, 'Open')}{tile(d.counts.plans, 'Support plans')}{tile(d.counts.reviews_due, 'Reviews due in 7 days')}{tile(d.counts.shares_pending, 'Shares still to decide')}</div>
            {d.rows.length === 0 ? <p className="text-sm text-muted-foreground">No records yet. Open one from a concern or a flag.</p> : (
                <ul>
                    {d.rows.map((r) => (
                        <li key={r.id}>
                            <button onClick={() => onOpen(r.id)} className="w-full text-left flex items-center gap-3 py-2 border-t border-border first:border-t-0 hover:bg-muted/40 px-1">
                                <span className="flex-1">
                                    <span className="block text-sm font-medium text-foreground">{r.learner_name} <span className="text-xs text-muted-foreground font-normal">· {[r.grade, r.reference].filter(Boolean).join(' · ')}</span></span>
                                    <span className="block text-xs text-muted-foreground">{label(TYPES, r.type)} · owner {r.owner}{r.review_on && ` · review ${fmtDay(r.review_on)}`}{r.next_step && ` · next share: ${label(STEPS, r.next_step)}`}</span>
                                </span>
                                {r.flag && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-destructive/10 text-destructive">Flag {r.flag}</span>}
                                <span className={cn('text-[11px] font-semibold rounded-full px-2 py-0.5', r.status === 'closed' ? 'bg-muted text-muted-foreground' : r.risk === 'high' ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary')}>{r.status} · {r.risk}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

function NewRecord({ seed, onDone, onCancel }: { seed: { learner_id: string; learner_name: string; concern_id?: string; flag_id?: string }; onDone: (id: string) => void; onCancel: () => void }) {
    const [f, setF] = useState({ type: seed.flag_id ? 'flag_followup' : 'concern', risk: 'low', review_on: '', assessment: '', protective_factors: '' });
    const [error, setError] = useState<string | null>(null);
    const save = async () => {
        try { onDone((await gql(`mutation($i:JSON!){ createBinderRecord(input:$i) }`, { i: { ...f, learner_id: seed.learner_id, concern_id: seed.concern_id ?? null, flag_id: seed.flag_id ?? null, review_on: f.review_on || null, protective_factors: f.protective_factors || null } })).createBinderRecord.id); } catch (e: any) { setError(e.message); }
    };
    return (
        <section aria-label="New record" className={cn(cardCls, 'p-4 space-y-3')}>
            <h2 className="text-sm font-semibold text-foreground">New record · {seed.learner_name}</h2>
            <p className="text-xs text-muted-foreground">{seed.concern_id ? 'Linked to the concern you opened it from.' : seed.flag_id ? 'Linked to the safety flag.' : ''} You are the owner.</p>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                <Field label="Type"><Select value={f.type} onChange={(v) => setF({ ...f, type: v })} options={TYPES} /></Field>
                <Field label="Risk"><Select value={f.risk} onChange={(v) => setF({ ...f, risk: v })} options={RISKS} /></Field>
                <Field label="Review on"><input type="date" value={f.review_on} onChange={(e) => setF({ ...f, review_on: e.target.value })} className={inputCls} /></Field>
            </div>
            <Field label="First assessment *"><textarea rows={3} value={f.assessment} onChange={(e) => setF({ ...f, assessment: e.target.value })} placeholder="Possible masking. No immediate risk. Start low-pressure check-ins." className={inputCls} /></Field>
            <Field label="Protective factors"><textarea rows={2} value={f.protective_factors} onChange={(e) => setF({ ...f, protective_factors: e.target.value })} placeholder="Trusted adult: Teacher Ana. Steady attendance." className={inputCls} /></Field>
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={save} disabled={!f.assessment.trim()} className={btnPrimary}><Check className="w-3 h-3" /> Create record</button><button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button></div>
        </section>
    );
}

function RecordView({ id, onBack }: { id: string; onBack: () => void }) {
    const [r, setR] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [locked, setLocked] = useState<string | null>(null);
    const [tab, setTab] = useState<'summary' | 'timeline' | 'shares'>('summary');
    const step = useStepUp();
    const now = useNow();
    const load = () => gql(`query($id:ID!){ binderRecord(id:$id) }`, { id }).then((d) => { setR(d.binderRecord); setLocked(null); }).catch((e) => (/emergency access/.test(e.message) ? setLocked(e.message) : setError(e.message)));
    useEffect(() => { load(); }, [id]);
    const save = async (input: Record<string, unknown>) => { try { await gql(`mutation($id:ID!,$i:JSON!){ updateBinderRecord(id:$id, input:$i) }`, { id, i: input }); setError(null); load(); } catch (e: any) { setError(e.message); } };
    const back = <button onClick={onBack} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"><ArrowLeft className="w-3 h-3" /> Records</button>;
    if (locked) return <div className="space-y-3">{back}<EmergencyAccess recordId={id} message={locked} onOpen={load} /></div>;
    if (!r) return <div className="space-y-3">{back}{error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />}</div>;
    return (
        <div className="space-y-3">
            {step.dialog}
            {back}
            {r.via === 'break_glass' && <p className="rounded-lg bg-destructive/10 text-destructive text-sm px-3 py-2 flex items-center gap-2"><Lock className="w-4 h-4" /> Emergency access · logged · {left(r.break_glass_ends_at, now)} left</p>}
            <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                    <h2 className="text-lg font-semibold text-foreground">{r.learner_name} · {r.reference}</h2>
                    <p className="text-xs text-muted-foreground">{label(TYPES, r.type)} · owner {r.owner} · opened {fmtDay(r.created_at)}</p>
                </div>
                <div className="flex gap-2">
                    <Select value={r.status} onChange={(v) => save({ status: v })} options={[['open', 'Open'], ['watch', 'Watch'], ['closed', 'Closed']]} className={cn(inputCls, 'w-28')} />
                    <Select value={r.risk} onChange={(v) => save({ risk: v })} options={RISKS} className={cn(inputCls, 'w-28')} />
                </div>
            </div>
            <ErrorBanner message={error} />
            <div role="tablist" className="flex gap-1 border-b border-border">
                {(['summary', 'timeline', 'shares'] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('px-3 py-2 text-sm -mb-px border-b-2 capitalize', tab === k ? 'border-primary text-foreground font-medium' : 'border-transparent text-muted-foreground')}>{k}</button>)}
            </div>
            {tab === 'summary' && <Summary r={r} save={save} reload={load} />}
            {tab === 'timeline' && <Chronology learnerId={r.learner_id} />}
            {tab === 'shares' && <Shares r={r} run={step.run} onChange={load} />}
        </div>
    );
}

function Summary({ r, save, reload }: { r: any; save: (i: Record<string, unknown>) => void; reload: () => void }) {
    const [edit, setEdit] = useState<null | { assessment: string; protective_factors: string; support_plan: string; review_on: string }>(null);
    const [action, setAction] = useState('');
    const [error, setError] = useState<string | null>(null);
    const addAction = async () => { try { await gql(`mutation($r:ID!,$i:JSON!){ addBinderRecordAction(record_id:$r, input:$i) }`, { r: r.id, i: { text: action } }); setAction(''); reload(); } catch (e: any) { setError(e.message); } };
    const toggle = async (id: string) => { try { await gql(`mutation($id:ID!){ toggleBinderRecordAction(id:$id) }`, { id }); reload(); } catch (e: any) { setError(e.message); } };
    return (
        <div className="grid md:grid-cols-3 gap-4">
            <section className={cn(cardCls, 'p-4 space-y-3 md:col-span-2')}>
                {!edit ? (
                    <>
                        {[['Summary', r.assessment], ['Protective factors', r.protective_factors], ['Support plan', r.support_plan]].map(([h, v]) => (
                            <div key={h}><h3 className="text-xs font-semibold text-muted-foreground">{h}</h3><p className="text-sm text-foreground whitespace-pre-wrap">{v || '—'}</p></div>
                        ))}
                        <p className="text-xs text-muted-foreground">Review {r.review_on ? fmtDay(r.review_on) : 'not set'}</p>
                        <button onClick={() => setEdit({ assessment: r.assessment ?? '', protective_factors: r.protective_factors ?? '', support_plan: r.support_plan ?? '', review_on: r.review_on?.slice(0, 10) ?? '' })} className={btnGhost}>Edit</button>
                    </>
                ) : (
                    <>
                        <Field label="Summary"><textarea rows={3} value={edit.assessment} onChange={(e) => setEdit({ ...edit, assessment: e.target.value })} className={inputCls} /></Field>
                        <Field label="Protective factors"><textarea rows={2} value={edit.protective_factors} onChange={(e) => setEdit({ ...edit, protective_factors: e.target.value })} className={inputCls} /></Field>
                        <Field label="Support plan"><textarea rows={3} value={edit.support_plan} onChange={(e) => setEdit({ ...edit, support_plan: e.target.value })} className={inputCls} /></Field>
                        <Field label="Review on" className="max-w-xs"><input type="date" value={edit.review_on} onChange={(e) => setEdit({ ...edit, review_on: e.target.value })} className={inputCls} /></Field>
                        <div className="flex gap-2"><button onClick={() => { save({ ...edit, review_on: edit.review_on || null, protective_factors: edit.protective_factors || null, support_plan: edit.support_plan || null }); setEdit(null); }} className={btnPrimary}><Check className="w-3 h-3" /> Save</button><button onClick={() => setEdit(null)} className={btnGhost}>Cancel</button></div>
                    </>
                )}
            </section>
            <section className={cn(cardCls, 'p-4 space-y-2')}>
                <h3 className="text-xs font-semibold text-muted-foreground">Actions</h3>
                <ErrorBanner message={error} />
                {r.actions.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
                {r.actions.map((a: any) => <label key={a.id} className="flex items-start gap-2 text-sm text-foreground"><input type="checkbox" checked={!!a.done_at} onChange={() => toggle(a.id)} className="mt-1" /><span className={cn(a.done_at && 'line-through text-muted-foreground')}>{a.text}{a.due_on && <span className="text-xs text-muted-foreground"> · due {fmtDay(a.due_on)}</span>}</span></label>)}
                <div className="flex gap-2"><input aria-label="New action" value={action} onChange={(e) => setAction(e.target.value)} placeholder="Call the guardian" className={inputCls} /><button onClick={addAction} disabled={!action.trim()} className={btnGhost}><Plus className="w-3 h-3" /></button></div>
            </section>
        </div>
    );
}

export function Chronology({ learnerId }: { learnerId: string }) {
    const [d, setD] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`query($l:ID!){ binderChronology(learner_id:$l) }`, { l: learnerId }).then((r) => setD(r.binderChronology)).catch((e) => setError(e.message)); }, [learnerId]);
    if (!d) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const tone: Record<string, string> = { concern: 'bg-destructive', flag: 'bg-destructive', record: 'bg-primary', score: 'bg-warning', checkin: 'bg-warning', observation: 'bg-muted-foreground' };
    return (
        <section aria-label="Timeline" className={cn(cardCls, 'p-4 space-y-3')}>
            <p className="text-xs text-muted-foreground">One timeline from every source. Restricted: this view is logged.</p>
            {d.pattern && <p className="rounded-lg bg-warning/10 text-sm text-foreground px-3 py-2 flex gap-2"><AlertTriangle className="w-4 h-4 text-warning shrink-0" /><span>{d.pattern} <b>A reason to look closer, not a conclusion.</b></span></p>}
            {d.items.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : (
                <ol className="space-y-2">
                    {d.items.map((x: any, i: number) => (
                        <li key={i} className="flex gap-3">
                            <span className={cn('mt-1.5 w-2 h-2 rounded-full shrink-0', tone[x.kind] ?? 'bg-muted-foreground')} />
                            <span className="flex-1">
                                <span className="block text-sm text-foreground">{x.title}</span>
                                <span className="block text-xs text-muted-foreground">{fmtDay(x.at)}{x.by && ` · ${x.by}`}{x.detail && ` · ${x.detail}`}</span>
                            </span>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
}

function Shares({ r, run, onChange }: { r: any; run: <T>(fn: () => Promise<T>) => Promise<T>; onChange: () => void }) {
    const [f, setF] = useState({ basis: 'policy', parent_concern: false, include_env: false, reason: '' });
    const [error, setError] = useState<string | null>(null);
    const authorize = async () => {
        setError(null);
        try { await run(() => gql(`mutation($r:ID!,$i:JSON!){ authorizeBinderShare(record_id:$r, input:$i) }`, { r: r.id, i: { ...f, step: r.next_step } })); setF({ basis: 'policy', parent_concern: false, include_env: false, reason: '' }); onChange(); } catch (e: any) { if (e.message !== 'Cancelled') setError(e.message); }
    };
    return (
        <section aria-label="Sharing" className={cn(cardCls, 'p-4 space-y-3')}>
            <div className="flex items-center gap-2" aria-label="Sharing route">
                {STEPS.map(([k, l], i) => {
                    const done = r.shares.some((s: any) => s.step === k);
                    return <span key={k} className="flex items-center gap-2"><span className={cn('w-7 h-7 rounded-full grid place-items-center text-xs font-bold', done ? 'bg-success text-white' : k === r.next_step ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{done ? '✓' : i + 1}</span><span className="text-sm text-foreground">{l}</span>{i < 2 && <span className="w-6 h-0.5 bg-border" />}</span>;
                })}
            </div>
            <ul className="text-xs text-muted-foreground space-y-0.5">{r.shares.map((s: any) => <li key={s.step}>{label(STEPS, s.step)}: {label(BASES, s.basis)} · by {s.by}, {new Date(s.at).toLocaleString()} · “{s.reason}”{s.parent_concern && ' · parent may be the concern'}</li>)}</ul>
            {r.next_step ? (
                <div className="space-y-2 rounded-lg border border-border p-3">
                    <h3 className="text-sm font-semibold text-foreground">Authorize the next step: {label(STEPS, r.next_step)}</h3>
                    <p className="text-xs text-muted-foreground">One step only. The reason is required and logged.</p>
                    <Field label="Basis for sharing"><Select value={f.basis} onChange={(v) => setF({ ...f, basis: v })} options={BASES} /></Field>
                    <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={f.parent_concern} onChange={(e) => setF({ ...f, parent_concern: e.target.checked })} /> A parent or carer may be the source of concern <span className="text-xs text-muted-foreground">(hands the decision to the safeguarding lead)</span></label>
                    <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={f.include_env} onChange={(e) => setF({ ...f, include_env: e.target.checked })} /> Include the environmental checklist <span className="text-xs text-muted-foreground">(not by default)</span></label>
                    <Field label="Reason *"><textarea rows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className={inputCls} /></Field>
                    <ErrorBanner message={error} />
                    <button onClick={authorize} disabled={!f.reason.trim()} className={btnPrimary}>Authorize · logged</button>
                </div>
            ) : <p className="text-sm text-muted-foreground">Shared along the whole route.</p>}
        </section>
    );
}

/** #22: the safeguarding lead only, reason first, a re-check, 30 minutes, every view logged, reviewed after. */
function EmergencyAccess({ recordId, message, onOpen }: { recordId: string; message: string; onOpen: () => void }) {
    const [reason, setReason] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [learner, setLearner] = useState<string | null>(null);
    const step = useStepUp();
    useEffect(() => { gql(`{ binderCaseload }`).then((d) => setLearner(d.binderCaseload.rows.find((x: Row) => x.id === recordId)?.learner_id ?? null)).catch(() => {}); }, [recordId]);
    const start = async () => {
        setError(null);
        try { await step.run(() => gql(`mutation($i:JSON!){ startBinderBreakGlass(input:$i) }`, { i: { learner_id: learner, reason } })); onOpen(); } catch (e: any) { if (e.message !== 'Cancelled') setError(e.message); }
    };
    return (
        <section aria-label="Emergency access" className={cn(cardCls, 'p-4 space-y-3 border-destructive/50')}>
            {step.dialog}
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2"><Lock className="w-4 h-4 text-destructive" /> Emergency access</h2>
            <p className="text-sm text-muted-foreground">{message}</p>
            <ul className="text-xs text-muted-foreground space-y-0.5">
                <li className="flex items-center gap-1.5"><Clock className="w-3 h-3" /> Ends after 30 minutes</li>
                <li>Every view is logged as emergency access</li>
                <li>Reviewed by the principal or an administrator within 24 hours</li>
            </ul>
            <Field label="Reason (required)"><textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Flag escalated, counselor on leave. Need guardian contacts and the support plan to act today." className={inputCls} /></Field>
            <ErrorBanner message={error} />
            <button onClick={start} disabled={reason.trim().length < 20 || !learner} className={cn(btnPrimary, 'bg-destructive hover:bg-destructive/90')}>Open record · logged</button>
        </section>
    );
}
