// A learner's profile (mockup #10, #13, #23, #118; backend profiles.ts). Restricted. Locked until a full school year of
// evidence, with a way to raise a concern right away. The suggestion is a prompt only; staff assign, a second person
// co-signs. Review meetings record decisions and owned actions; an AI summary shows the words each line came from.
import { useEffect, useState } from 'react';
import { Loader2, Lock, Check, Sparkles, Plus, X } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, Select, cardCls, fmtDay, useMembers } from './shared';

export function ProfileTab({ learnerId, onConcern }: { learnerId: string; onConcern: () => void }) {
    const [p, setP] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [assigning, setAssigning] = useState(false);
    const load = () => gql(`query($l:ID!){ binderProfile(learner_id:$l) }`, { l: learnerId }).then((d) => setP(d.binderProfile)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [learnerId]);
    if (!p) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const cosign = async (id: string) => { try { await gql(`mutation($id:ID!){ cosignBinderProfile(id:$id) }`, { id }); load(); } catch (e: any) { setError(e.message); } };
    const current = p.profiles.find((x: any) => x.cosigned_at);
    const pending = p.profiles.filter((x: any) => !x.cosigned_at);
    return (
        <div className="space-y-4">
            <ErrorBanner message={error} />
            {p.locked ? (
                <section aria-label="Profile locked" className={cn(cardCls, 'p-4 space-y-2')}>
                    <h2 className="text-sm font-semibold text-foreground flex items-center gap-2"><Lock className="w-4 h-4" /> Learner profile · from {fmtDay(p.unlock_on)}</h2>
                    <p className="text-sm text-muted-foreground">A profile needs one full school year of evidence. So far: {p.evidence.months} of 12 months · {p.evidence.observations} observations.</p>
                    <div className="rounded-lg bg-destructive/10 p-3 flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-sm text-foreground">Worried about {p.learner_name.split(' ')[0]} today? Concerns never wait for the year-end review.</span>
                        <button onClick={onConcern} className={btnPrimary}>Log a concern now</button>
                    </div>
                </section>
            ) : (
                <section aria-label="Profile review" className={cn(cardCls, 'p-4 space-y-3')}>
                    <h2 className="text-sm font-semibold text-foreground">Profile</h2>
                    {current ? <p className="text-sm text-foreground"><b>{current.personality}</b>{current.secondary && ` · secondary ${current.secondary}`}{current.safeguarding && ` · ${current.safeguarding}`} <span className="text-xs text-muted-foreground">· signed by {current.assigned_by} and {current.cosigned_by}{current.next_review_on && ` · next review ${fmtDay(current.next_review_on)}`}</span></p> : <p className="text-sm text-muted-foreground">No profile yet.</p>}
                    {!p.consent.ok && <p role="status" className="rounded-lg border border-warning/50 px-3 py-2 text-sm text-foreground">{p.consent.status === 'withdrawn' ? 'The family withdrew learner profile consent.' : p.consent.status === 'sent' ? "Waiting for the family's learner profile consent." : 'The family has not been asked for learner profile consent yet: send it from the consent register on the MLCAT page.'} No profile can be assigned or co-signed until it is signed.</p>}
                    {p.suggestion?.personalities.length > 0 && <p className="rounded-lg bg-muted px-3 py-2 text-sm text-foreground">Suggested (a prompt only): <b>{p.suggestion.personalities.join(', ')}</b>, from the latest quarter's A³ bands. Staff decide.</p>}
                    {pending.map((x: any) => (
                        <div key={x.id} className="rounded-lg border border-warning/50 p-3 text-sm flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-foreground">{x.personality}{x.safeguarding && ` · ${x.safeguarding}`} <span className="text-xs text-muted-foreground">· assigned by {x.assigned_by}, waiting for a second signature</span></span>
                            {!x.mine && p.consent.ok && <button onClick={() => cosign(x.id)} className={btnPrimary}><Check className="w-3 h-3" /> Co-sign</button>}
                        </div>
                    ))}
                    {!p.consent.ok ? null : !assigning ? <button onClick={() => setAssigning(true)} className={btnGhost}><Plus className="w-3 h-3" /> Review and assign</button> : <AssignForm learnerId={learnerId} p={p} onDone={() => { setAssigning(false); load(); }} onCancel={() => setAssigning(false)} />}
                </section>
            )}
            <Meetings learnerId={learnerId} />
            <p className="text-xs text-muted-foreground">Personalities describe a learner for planning. They are never a diagnosis and are never shown to learners.</p>
        </div>
    );
}

function AssignForm({ learnerId, p, onDone, onCancel }: { learnerId: string; p: any; onDone: () => void; onCancel: () => void }) {
    const names = p.personalities.map((x: any) => [x.name, x.name] as const);
    const [f, setF] = useState({ personality: p.suggestion?.personalities[0] ?? '', secondary: '', safeguarding: '', environment: [] as string[], next_review_on: '' });
    const [error, setError] = useState<string | null>(null);
    const linked = p.personalities.find((x: any) => x.name === f.personality)?.safeguarding;
    const save = async () => { try { await gql(`mutation($l:ID!,$i:JSON!){ assignBinderProfile(learner_id:$l, input:$i) }`, { l: learnerId, i: { ...f, secondary: f.secondary || null, safeguarding: f.safeguarding || null, next_review_on: f.next_review_on || null } }); onDone(); } catch (e: any) { setError(e.message); } };
    return (
        <div className="rounded-lg border border-primary/40 p-3 space-y-3">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Field label="Primary *"><Select value={f.personality} onChange={(v) => setF({ ...f, personality: v })} options={names} empty="— Pick —" /></Field>
                <Field label="Secondary"><Select value={f.secondary} onChange={(v) => setF({ ...f, secondary: v })} options={names} empty="— None —" /></Field>
                <Field label="Safeguarding profile"><Select value={f.safeguarding} onChange={(v) => setF({ ...f, safeguarding: v })} options={p.safeguarding_profiles.map((s: string) => [s, s] as const)} empty={linked ? `— (most often: ${linked}) —` : '— None —'} /></Field>
                <Field label="Next review"><input type="date" value={f.next_review_on} onChange={(e) => setF({ ...f, next_review_on: e.target.value })} className={inputCls} /></Field>
            </div>
            <fieldset className="space-y-1">
                <legend className="text-xs font-semibold text-foreground">Environment check · fix what the school controls first</legend>
                {p.environment_checks.map((c: string) => <label key={c} className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={f.environment.includes(c)} onChange={(e) => setF({ ...f, environment: e.target.checked ? [...f.environment, c] : f.environment.filter((x) => x !== c) })} /> {c}</label>)}
                <p className="text-xs text-muted-foreground">These describe gaps in the environment, never faults in the child.</p>
            </fieldset>
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={save} disabled={!f.personality} className={btnPrimary}><Check className="w-3 h-3" /> Assign · needs a co-sign</button><button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button></div>
        </div>
    );
}

function Meetings({ learnerId }: { learnerId: string }) {
    const [rows, setRows] = useState<any[] | null>(null);
    const [adding, setAdding] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($l:ID!){ binderMeetings(learner_id:$l) }`, { l: learnerId }).then((d) => setRows(d.binderMeetings)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [learnerId]);
    const act = async (q: string, id: string) => { try { await gql(q, { id }); setError(null); load(); } catch (e: any) { setError(e.message); } };
    return (
        <section aria-label="Review meetings" className={cn(cardCls, 'p-4 space-y-3')}>
            <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-foreground">Review meetings</h2>{!adding && <button onClick={() => setAdding(true)} className={btnGhost}><Plus className="w-3 h-3" /> New meeting</button>}</div>
            <ErrorBanner message={error} />
            {adding && <MeetingForm learnerId={learnerId} onDone={() => { setAdding(false); load(); }} onCancel={() => setAdding(false)} />}
            {rows?.length === 0 && !adding && <p className="text-sm text-muted-foreground">None yet.</p>}
            {rows?.map((m) => (
                <article key={m.id} className="border-t border-border pt-2 space-y-1.5">
                    <p className="text-xs text-muted-foreground">{fmtDay(m.held_on)} · {m.attendees.map((a: any) => a.name).join(', ')}{m.approved_at ? ` · approved by ${m.approved_by}` : ' · draft'}{m.ai && ' · summary drafted with AI'}</p>
                    {m.decisions.length > 0 && <div><h3 className="text-xs font-semibold text-foreground">Decided</h3><ul className="list-disc pl-5 text-sm text-foreground">{m.decisions.map((d: any, i: number) => <li key={i}>{d.text}{d.quote && <span className="block text-xs text-muted-foreground">Source: “{d.quote}”</span>}</li>)}</ul></div>}
                    {m.actions.length > 0 && <div><h3 className="text-xs font-semibold text-foreground">Actions</h3><ul className="list-disc pl-5 text-sm text-foreground">{m.actions.map((x: any, i: number) => <li key={i}>{x.text}{x.owner && ` · ${x.owner}`}{x.quote && <span className="block text-xs text-muted-foreground">Source: “{x.quote}”</span>}</li>)}</ul></div>}
                    <details><summary className="text-xs text-muted-foreground cursor-pointer">Meeting notes</summary><p className="text-sm text-foreground whitespace-pre-wrap mt-1">{m.notes}</p></details>
                    {!m.approved_at && (
                        <div className="flex gap-2">
                            <button onClick={() => act(`mutation($id:ID!){ summarizeBinderMeeting(id:$id) }`, m.id)} className={btnGhost}><Sparkles className="w-3 h-3" /> Draft decisions with AI</button>
                            <button onClick={() => act(`mutation($id:ID!){ approveBinderMeeting(id:$id) }`, m.id)} className={btnPrimary}><Check className="w-3 h-3" /> Approve</button>
                        </div>
                    )}
                    {m.ai && <p className="text-xs text-muted-foreground">Only these notes were used: no MLCAT results, no other learners, no older records. Check each line against its source before approving.</p>}
                </article>
            ))}
        </section>
    );
}

function MeetingForm({ learnerId, onDone, onCancel }: { learnerId: string; onDone: () => void; onCancel: () => void }) {
    const members = useMembers();
    const [f, setF] = useState({ held_on: new Date().toISOString().slice(0, 10), attendees: [] as string[], notes: '', decision: '', action: '', owner: '' });
    const [error, setError] = useState<string | null>(null);
    const save = async () => {
        try {
            await gql(`mutation($l:ID!,$i:JSON!){ saveBinderMeeting(learner_id:$l, input:$i) }`, { l: learnerId, i: {
                held_on: f.held_on, attendees: f.attendees, notes: f.notes,
                decisions: f.decision.trim() ? [{ text: f.decision.trim() }] : [], actions: f.action.trim() ? [{ text: f.action.trim(), owner_id: f.owner || null }] : [],
            } });
            onDone();
        } catch (e: any) { setError(e.message); }
    };
    return (
        <div className="rounded-lg border border-primary/40 p-3 space-y-3">
            <Field label="Held on" className="max-w-xs"><input type="date" value={f.held_on} onChange={(e) => setF({ ...f, held_on: e.target.value })} className={inputCls} /></Field>
            <fieldset className="space-y-1 max-h-32 overflow-y-auto"><legend className="text-xs text-muted-foreground">Who was there (you are added)</legend>{members.map(([id, name]) => <label key={id} className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={f.attendees.includes(id)} onChange={(e) => setF({ ...f, attendees: e.target.checked ? [...f.attendees, id] : f.attendees.filter((x) => x !== id) })} /> {name}</label>)}</fieldset>
            <Field label="Notes (typed or dictated) *"><textarea rows={4} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className={inputCls} /></Field>
            <div className="grid sm:grid-cols-3 gap-3">
                <Field label="A decision"><input value={f.decision} onChange={(e) => setF({ ...f, decision: e.target.value })} className={inputCls} /></Field>
                <Field label="An action"><input value={f.action} onChange={(e) => setF({ ...f, action: e.target.value })} className={inputCls} /></Field>
                <Field label="Owner"><Select value={f.owner} onChange={(v) => setF({ ...f, owner: v })} options={members.filter(([id]) => f.attendees.includes(id))} empty="— None —" /></Field>
            </div>
            <p className="text-xs text-muted-foreground">Or save the notes and let AI draft the decisions; every line will show the words it came from.</p>
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={save} disabled={!f.notes.trim()} className={btnPrimary}><Check className="w-3 h-3" /> Save</button><button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button></div>
        </div>
    );
}
