// The school's side of the family app (docs/BINDER-PLAN.md W5; backend binder/family.ts, conferences.ts, forms.ts):
// a learner's guardians and their access (#102), parent-teacher conferences with prep notes (#110, #117), and the data
// protection officer's privacy requests (#66-69).
import { useEffect, useState } from 'react';
import { Loader2, Plus, Pencil, Mail, PauseCircle, PlayCircle, CalendarClock, FileLock, Bell, Check } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, Select, cardCls, fmtDay, keyLabel, type Option } from './shared';
import { useStepUp } from '@tracker/ui/components/auth/StepUp.tsx';

const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

// ================= guardians (#102), a tab on the learner page =================
const RELATIONSHIPS: Option[] = [['mother', 'Mother'], ['father', 'Father'], ['guardian', 'Guardian'], ['grandparent', 'Grandparent'], ['other', 'Other']];
const ACCESS: Option[] = [['full', 'Family app'], ['contact', 'Contact only']];

export function GuardiansTab({ learnerId }: { learnerId: string }) {
    const [d, setD] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState<any>(null);  // {} for a new guardian
    const [pausing, setPausing] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const load = () => gql(`query($l:ID!){ binderGuardians(learner_id:$l) }`, { l: learnerId }).then((r) => setD(r.binderGuardians)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [learnerId]);
    const act = async (q: string, v: Record<string, unknown>, ok?: string) => { setError(null); setNote(null); try { await gql(q, v); if (ok) setNote(ok); load(); } catch (e: any) { setError(e.message); } };
    if (!d) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    return (
        <section aria-label="Family" className={cn(cardCls, 'p-4 space-y-3')}>
            <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Guardians</h2>
                {d.can_edit && !editing && <button onClick={() => setEditing({})} className={btnPrimary}><Plus className="w-3 h-3" /> Add guardian</button>}
            </div>
            <ErrorBanner message={error} />
            {note && <p role="status" className="text-sm text-success"><Check className="inline w-4 h-4" /> {note}</p>}
            {editing && <GuardianForm learnerId={learnerId} g={editing} onDone={() => { setEditing(null); load(); }} onCancel={() => setEditing(null)} />}
            {d.guardians.length === 0 ? <p className="text-sm text-muted-foreground">No guardians recorded.</p> : d.guardians.map((g: any) => (
                <div key={g.id} className={cn('border-t border-border first:border-t-0 pt-2 space-y-1', g.paused_at && 'opacity-80')}>
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                        <span>
                            <span className="block text-sm text-foreground">{g.name} <span className="text-xs text-muted-foreground">· {keyLabel(g.relationship)} · {g.access === 'full' ? 'Family app' : 'Contact only'}{g.language === 'fil' && ' · Filipino'}{!g.can_pick_up && ' · may not pick up'}</span></span>
                            <span className="block text-xs text-muted-foreground">{[g.email, g.phone].filter(Boolean).join(' · ') || 'No contact details'} · {g.paused_at ? `Access paused by ${g.paused_by ?? 'the lead'} · review ${fmtDay(g.pause_review_on)}` : g.has_app ? 'Uses the family app' : g.invited ? 'Invited' : 'Not invited yet'}</span>
                            {g.pause_reason && <span className="block text-xs text-destructive">🔒 Reason (lead only): {g.pause_reason}</span>}
                        </span>
                        <span className="flex gap-1">
                            {d.can_edit && <button onClick={() => setEditing(g)} aria-label={`Edit ${g.name}`} className={btnGhost}><Pencil className="w-3 h-3" /></button>}
                            {d.can_edit && g.access === 'full' && !g.has_app && !g.paused_at && g.email && <button onClick={() => act(`mutation($id:ID!){ inviteBinderGuardian(id:$id) }`, { id: g.id }, `Invite emailed to ${g.email}`)} className={btnGhost}><Mail className="w-3 h-3" /> {g.invited ? 'Resend invite' : 'Invite'}</button>}
                            {d.lead && (g.paused_at
                                ? <button onClick={() => confirm(`Restore ${g.name}'s access?`) && act(`mutation($id:ID!,$i:JSON!){ pauseBinderGuardian(id:$id, input:$i) }`, { id: g.id, i: { pause: false } })} className={btnGhost}><PlayCircle className="w-3 h-3" /> Restore</button>
                                : <button onClick={() => setPausing(g.id)} className={cn(btnGhost, 'text-destructive')}><PauseCircle className="w-3 h-3" /> Pause access</button>)}
                        </span>
                    </div>
                    {pausing === g.id && <PauseForm g={g} onDone={() => { setPausing(null); load(); }} onCancel={() => setPausing(null)} />}
                </div>
            ))}
            <p className="text-xs text-muted-foreground">Only the safeguarding lead can pause a guardian's access, for example while they may be part of a concern. The family sees only that access is paused, never why.</p>
        </section>
    );
}
function GuardianForm({ learnerId, g, onDone, onCancel }: { learnerId: string; g: any; onDone: () => void; onCancel: () => void }) {
    const [f, setF] = useState({ name: g.name ?? '', relationship: g.relationship ?? 'mother', email: g.email ?? '', phone: g.phone ?? '', access: g.access ?? 'full', language: g.language ?? 'en', can_pick_up: g.can_pick_up ?? true });
    const [error, setError] = useState<string | null>(null);
    const save = async () => { try { await gql(`mutation($l:ID!,$id:ID,$i:JSON!){ saveBinderGuardian(learner_id:$l, id:$id, input:$i) }`, { l: learnerId, id: g.id ?? null, i: f }); onDone(); } catch (e: any) { setError(e.message); } };
    return (
        <div className="rounded-lg border border-primary/40 p-3 space-y-3">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <Field label="Name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} /></Field>
                <Field label="Relationship"><Select value={f.relationship} onChange={(v) => setF({ ...f, relationship: v })} options={RELATIONSHIPS} /></Field>
                <Field label="Access"><Select value={f.access} onChange={(v) => setF({ ...f, access: v })} options={ACCESS} /></Field>
                <Field label="Email"><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={inputCls} /></Field>
                <Field label="Phone"><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className={inputCls} /></Field>
                <Field label="Language"><Select value={f.language} onChange={(v) => setF({ ...f, language: v })} options={[['en', 'English'], ['fil', 'Filipino']]} /></Field>
            </div>
            <label className="flex gap-2 text-sm text-foreground"><input type="checkbox" checked={f.can_pick_up} onChange={(e) => setF({ ...f, can_pick_up: e.target.checked })} /> May pick up the child</label>
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={save} disabled={!f.name.trim()} className={btnPrimary}>Save</button><button onClick={onCancel} className={btnGhost}>Cancel</button></div>
        </div>
    );
}
function PauseForm({ g, onDone, onCancel }: { g: any; onDone: () => void; onCancel: () => void }) {
    const [f, setF] = useState({ reason: '', review_on: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) });
    const [error, setError] = useState<string | null>(null);
    const save = async () => { try { await gql(`mutation($id:ID!,$i:JSON!){ pauseBinderGuardian(id:$id, input:$i) }`, { id: g.id, i: f }); onDone(); } catch (e: any) { setError(e.message); } };
    return (
        <div className="rounded-lg border border-destructive/40 p-3 space-y-3">
            <p className="text-xs text-muted-foreground">{g.name} will no longer see the child in the family app, get invites, or book conferences. The reason is sealed and seen only by safeguarding leads.</p>
            <Field label="Reason (lead only)"><textarea value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} rows={2} className={inputCls} /></Field>
            <Field label="Review by" className="w-44"><input type="date" value={f.review_on} onChange={(e) => setF({ ...f, review_on: e.target.value })} className={inputCls} /></Field>
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={save} disabled={!f.reason.trim()} className={cn(btnPrimary, 'bg-destructive')}>Pause access</button><button onClick={onCancel} className={btnGhost}>Cancel</button></div>
        </div>
    );
}

// ================= conferences (#110, #117) =================
export function BinderConferences() {
    const [classes, setClasses] = useState<Option[] | null>(null);
    const [cls, setCls] = useState('');
    const [d, setD] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [prep, setPrep] = useState<string | null>(null);
    useEffect(() => { gql(`{ binderClasses }`).then((r) => { const o = r.binderClasses.filter((c: any) => c.is_active).map((c: any): Option => [c.id, c.name]); setClasses(o); if (o[0]) setCls(o[0][0]); }).catch((e) => setError(e.message)); }, []);
    const load = () => cls && gql(`query($c:ID!){ binderConferences(class_id:$c) }`, { c: cls }).then((r) => { setD(r.binderConferences); setError(null); }).catch((e) => { setD(null); setError(e.message); });
    useEffect(() => { setD(null); setPrep(null); load(); }, [cls]);
    const remind = async () => { try { const r = await gql(`mutation($c:ID!){ remindBinderConferenceFamilies(class_id:$c) }`, { c: cls }); setNote(`Reminded ${r.remindBinderConferenceFamilies} famil${r.remindBinderConferenceFamilies === 1 ? 'y' : 'ies'} in the family app`); } catch (e: any) { setError(e.message); } };
    return (
        <div className="p-6 max-w-5xl space-y-4">
            <PageHeader icon={<CalendarClock className="w-5 h-5 text-primary" />} title="Conferences" subtitle="Open times once; families book in the family app with how they'd like to meet, a topic and a language" />
            {classes && classes.length > 1 && <Field label="Class" className="w-64"><Select value={cls} onChange={setCls} options={classes} /></Field>}
            {classes?.length === 0 && <p className="text-sm text-muted-foreground">You don't teach a class yet.</p>}
            <ErrorBanner message={error} />
            {note && <p role="status" className="text-sm text-success"><Check className="inline w-4 h-4" /> {note}</p>}
            {d && <>
                <div className="grid sm:grid-cols-2 gap-4">
                    <OpenTimes classId={cls} onDone={(n) => { setNote(`${n} time${n === 1 ? '' : 's'} opened`); load(); }} />
                    <section aria-label="Not booked" className={cn(cardCls, 'p-4 space-y-2')}>
                        <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-foreground">{d.booked} of {d.learners} families booked</h2>{d.not_booked.length > 0 && <button onClick={remind} className={btnGhost}><Bell className="w-3 h-3" /> Remind the rest</button>}</div>
                        {d.not_booked.length > 0 && <p className="text-sm text-muted-foreground">Not booked: {d.not_booked.map((x: any) => x.name).join(', ')}</p>}
                    </section>
                </div>
                <section aria-label="Times" className={cn(cardCls, 'p-4 space-y-1')}>
                    <h2 className="text-sm font-semibold text-foreground">Times · {d.class_name}</h2>
                    {d.slots.length === 0 ? <p className="text-sm text-muted-foreground">No times open yet.</p> : d.slots.map((s: any) => (
                        <div key={s.id} className="border-t border-border first:border-t-0 py-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-sm text-foreground">{when(s.starts_at)} · {s.minutes} min{s.room && ` · ${s.room}`} · {s.learner_name ? <b>{s.learner_name}</b> : <span className="text-muted-foreground">free</span>}
                                    {s.family && <span className="text-xs text-muted-foreground"> · {s.family} · {(s.mode ?? '').replace('_', ' ')} · {s.language === 'fil' ? 'Filipino' : 'English'}{s.topic && ` · "${s.topic}"`}</span>}</span>
                                {s.learner_id && <button onClick={() => setPrep(prep === s.id ? null : s.id)} aria-expanded={prep === s.id} className={btnGhost}>Prep notes</button>}
                            </div>
                            {prep === s.id && <PrepNotes id={s.id} />}
                        </div>
                    ))}
                </section>
            </>}
        </div>
    );
}
function OpenTimes({ classId, onDone }: { classId: string; onDone: (n: number) => void }) {
    const [f, setF] = useState({ day: '', from: '15:00', count: '6', minutes: '15', room: '' });
    const [error, setError] = useState<string | null>(null);
    const open = async () => {
        const first = new Date(`${f.day}T${f.from}`);
        const starts = Array.from({ length: Number(f.count) }, (_, i) => new Date(+first + i * Number(f.minutes) * 60_000).toISOString());
        try { const r = await gql(`mutation($c:ID!,$i:JSON!){ openBinderConferenceSlots(class_id:$c, input:$i) }`, { c: classId, i: { starts, minutes: Number(f.minutes), room: f.room || null } }); setError(null); onDone(r.openBinderConferenceSlots); } catch (e: any) { setError(e.message); }
    };
    return (
        <section aria-label="Open times" className={cn(cardCls, 'p-4 space-y-3')}>
            <h2 className="text-sm font-semibold text-foreground">Open times</h2>
            <div className="grid grid-cols-2 gap-3">
                <Field label="Day"><input type="date" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} className={inputCls} /></Field>
                <Field label="From"><input type="time" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} className={inputCls} /></Field>
                <Field label="How many"><input type="number" min={1} max={30} value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} className={inputCls} /></Field>
                <Field label="Minutes each"><Select value={f.minutes} onChange={(v) => setF({ ...f, minutes: v })} options={[['10', '10'], ['15', '15'], ['20', '20'], ['30', '30']]} /></Field>
            </div>
            <Field label="Room (optional)"><input value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} className={inputCls} /></Field>
            <ErrorBanner message={error} />
            <button onClick={open} disabled={!f.day || !f.from} className={btnPrimary}><Plus className="w-3 h-3" /> Open {f.count} times</button>
        </section>
    );
}
/** #117: built from what the family has already seen; nothing restricted, and what not to discuss. */
function PrepNotes({ id }: { id: string }) {
    const [p, setP] = useState<any>(null);
    const [notes, setNotes] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    useEffect(() => { gql(`query($id:ID!){ binderConferencePrep(id:$id) }`, { id }).then((r) => { setP(r.binderConferencePrep); setNotes(r.binderConferencePrep.notes ?? ''); }).catch((e) => setError(e.message)); }, [id]);
    const save = async () => { try { await gql(`mutation($id:ID!,$n:String!){ saveBinderConferenceNotes(id:$id, notes:$n) }`, { id, n: notes }); setSaved(true); } catch (e: any) { setError(e.message); } };
    if (!p) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-4 h-4 animate-spin text-primary" />;
    return (
        <div className="mt-2 rounded-lg bg-muted/40 p-3 space-y-2 text-sm text-foreground">
            <p><b>{p.learner_name}</b> with {p.family} · {p.language === 'fil' ? 'Filipino' : 'English'} · {(p.mode ?? '').replace('_', ' ')}{p.topic && <> · they'd like to talk about: "{p.topic}"</>}</p>
            {p.quarter && <p>{p.quarter}: strongest in <b>{keyLabel(p.strength ?? '—')}</b>{p.growing && <>, growing in <b>{keyLabel(p.growing)}</b></>}.</p>}
            {p.portfolio.length > 0 && <p>Shared portfolio: {p.portfolio.map((x: any) => x.title).join(', ')}</p>}
            <ul className="space-y-0.5">{p.shared.map((x: any) => <li key={x.what} className={x.yes ? 'text-success' : 'text-muted-foreground'}>{x.yes ? '✓' : '✕'} {x.what}</li>)}</ul>
            <p className="text-xs text-muted-foreground">Ask: {p.ask.join(' · ')}</p>
            <Field label="Your notes"><textarea value={notes} onChange={(e) => { setNotes(e.target.value); setSaved(false); }} rows={3} className={inputCls} /></Field>
            <ErrorBanner message={error} />
            <button onClick={save} className={btnGhost}>{saved ? <><Check className="w-3 h-3" /> Saved</> : 'Save notes'}</button>
        </div>
    );
}

// ================= privacy requests, for the DPO (#66-69) =================
const KIND_LABEL: Record<string, string> = { copy: 'Copy of records', correction: 'Correction', deletion: 'Deletion' };
const STATUSES: Option[] = [['received', 'Received'], ['preparing', 'Preparing'], ['ready', 'Ready'], ['done', 'Done'], ['refused', 'Refused'], ['cancelled', 'Cancelled']];

export function BinderPrivacyRequests() {
    const [rows, setRows] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`{ binderPrivacyRequests }`).then((r) => setRows(r.binderPrivacyRequests)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    return (
        <div className="p-6 max-w-5xl space-y-4">
            <PageHeader icon={<FileLock className="w-5 h-5 text-primary" />} title="Privacy requests" subtitle="Families' requests for a copy, a correction or a deletion. Answer within 15 working days (Data Privacy Act of 2012)" />
            <Retention />
            <ErrorBanner message={error} />
            {!rows ? !error && <Loader2 className="w-5 h-5 animate-spin text-primary" /> : rows.length === 0 ? <p className="text-sm text-muted-foreground">No requests.</p> : rows.map((r) => <RequestCard key={r.id} r={r} onDone={load} />)}
        </div>
    );
}
// ================= retention, for the DPO (S5.3) =================
const asText = (v: number | null | undefined) => (v == null ? '' : String(v));
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** How long each kind of record is kept after a learner leaves. Saving needs a check of what it removes first. */
function Retention() {
    const [d, setD] = useState<any>(null);
    const [draft, setDraft] = useState<Record<string, string>>({});
    const [preview, setPreview] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const step = useStepUp();
    const take = (r: any) => { setD(r); setDraft(Object.fromEntries(r.kinds.map((k: any) => [k.kind, asText(r.saved[k.kind])]))); setPreview(null); };
    useEffect(() => { gql(`{ binderRetention }`).then((r) => take(r.binderRetention)).catch((e) => setError(e.message)); }, []);
    if (!d) return error ? <ErrorBanner message={error} /> : null;
    const changed = d.kinds.some((k: any) => (draft[k.kind] ?? '') !== asText(d.saved[k.kind]));
    const check = async () => { setError(null); try { setPreview((await gql(`query($p:JSON){ binderRetention(periods:$p) }`, { p: draft })).binderRetention); } catch (e: any) { setError(e.message); } };
    const save = async () => { setError(null); try { take((await step.run(() => gql(`mutation($p:JSON!){ saveBinderRetention(periods:$p) }`, { p: draft }))).saveBinderRetention); } catch (e: any) { if (e.message !== 'Cancelled') setError(e.message); } };
    const shown = preview ?? d;
    const due = (k: any) => (k.years == null ? 'Kept' : k.records ? `${plural(k.records, 'record')} of ${plural(k.learners, 'learner')} past this` : 'Nothing past this now');
    const total = shown.kinds.reduce((n: number, k: any) => n + k.records, 0);
    return (
        <section aria-label="How long records are kept" className={cn(cardCls, 'p-4 space-y-3')}>
            <h2 className="text-sm font-semibold text-foreground">How long records are kept</h2>
            <p className="text-xs text-muted-foreground">Whole years from the day a learner leaves the school (or their record is archived). Empty keeps that kind until you set a period. Past it, records are removed for good, files included, within a few hours; the audit log is kept. Once every kind is past, the learner's record goes too.</p>
            {d.kinds.map((k: any) => (
                <div key={k.kind} className="grid sm:grid-cols-[1fr_7rem_14rem] gap-2 items-center">
                    <label htmlFor={`ret-${k.kind}`} className="text-sm text-foreground">{k.label}</label>
                    <input id={`ret-${k.kind}`} inputMode="numeric" placeholder="Kept" value={draft[k.kind] ?? ''} onChange={(e) => { setDraft({ ...draft, [k.kind]: e.target.value.replace(/\D/g, '') }); setPreview(null); }} aria-describedby={`ret-${k.kind}-due`} className={inputCls} />
                    <span id={`ret-${k.kind}-due`} className="text-xs text-muted-foreground">{due(shown.kinds.find((x: any) => x.kind === k.kind))}</span>
                </div>
            ))}
            {preview && (
                <p role="status" className={cn('rounded-lg px-3 py-2 text-sm', total || preview.whole_records ? 'bg-destructive/10 text-foreground' : 'bg-muted text-foreground')}>
                    {total || preview.whole_records ? `Saving this removes ${plural(total, 'record')}${preview.whole_records ? ` and ${plural(preview.whole_records, 'learner record')}` : ''} for good within a few hours.` : 'Saving this removes nothing now.'}
                </p>
            )}
            <div className="flex gap-2 flex-wrap">
                <button onClick={check} disabled={!changed} className={btnGhost}>Check what this removes</button>
                <button onClick={save} disabled={!changed || !preview} className={btnPrimary}><Check className="w-3 h-3" /> Save</button>
            </div>
            <ErrorBanner message={error} />
            {step.dialog}
        </section>
    );
}

function RequestCard({ r, onDone }: { r: any; onDone: () => void }) {
    const [status, setStatus] = useState(r.status);
    const [message, setMessage] = useState('');
    const [error, setError] = useState<string | null>(null);
    const save = async () => { try { await gql(`mutation($id:ID!,$i:JSON!){ updateBinderPrivacyRequest(id:$id, input:$i) }`, { id: r.id, i: { status, message: message || null } }); setMessage(''); onDone(); } catch (e: any) { setError(e.message); } };
    const det = r.details ?? {};
    return (
        <section aria-label={`${KIND_LABEL[r.kind]} for ${r.learner_name}`} className={cn(cardCls, 'p-4 space-y-2', r.overdue && 'border-destructive/50')}>
            <div className="flex items-start justify-between gap-2 flex-wrap">
                <span><b className="text-sm text-foreground">{KIND_LABEL[r.kind] ?? r.kind} · {r.learner_name}</b><span className="block text-xs text-muted-foreground">From {r.family} · identity re-checked {fmtDay(r.identity_at)} · sent {fmtDay(r.created_at)}</span></span>
                <span className={cn('text-xs font-medium', r.overdue ? 'text-destructive' : 'text-muted-foreground')}>{r.overdue ? 'Overdue · ' : ''}due {fmtDay(r.due_on)}</span>
            </div>
            <p className="text-sm text-foreground">
                {r.kind === 'copy' && <>Include: {(det.include ?? []).map(keyLabel).join(', ') || '—'} · {String(det.format ?? '').toUpperCase()}</>}
                {r.kind === 'correction' && <>{det.record}: {det.wrong}{det.correct && <> → "{det.correct}"</>}</>}
                {r.kind === 'deletion' && <>Delete: {(det.items ?? []).map(keyLabel).join(', ') || '—'}{det.note && <> · {det.note}</>}</>}
            </p>
            {(r.messages ?? []).map((m: any, i: number) => <p key={i} className="text-sm rounded bg-muted px-2 py-1 text-foreground"><span className="text-xs text-muted-foreground">{m.from === 'dpo' ? 'You' : 'Family'} · {fmtDay(m.at)}: </span>{m.text}</p>)}
            <div className="flex gap-2 items-end flex-wrap">
                <Field label="Status" className="w-40"><Select value={status} onChange={setStatus} options={STATUSES} /></Field>
                <Field label="Message to the family" className="flex-1 min-w-48"><input value={message} onChange={(e) => setMessage(e.target.value)} className={inputCls} /></Field>
                <button onClick={save} disabled={status === r.status && !message.trim()} className={btnPrimary}>Update</button>
            </div>
            <ErrorBanner message={error} />
        </section>
    );
}
