// CE modules (mockup #20, #48, #89; backend binder/ce.ts): a teacher's own modules with evidence and approvals; for HR
// and supervisors (rank 80), the school's progress, each teacher's detail with coaching notes, and the module titles.
import { useEffect, useRef, useState } from 'react';
import { Award, Loader2, Paperclip, Check, X, Lock, Plus, Pencil } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { api } from '@tracker/ui/lib/api.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, Select, cardCls, fmtDay, initials, type Option } from './shared';

const CELL: Record<string, string> = { approved: 'bg-success text-white', submitted: 'bg-primary/70 text-white', in_progress: 'bg-warning/70 text-white', returned: 'bg-destructive/70 text-white' };
const STATUS: Record<string, string> = { approved: 'Approved', submitted: 'Waiting for approval', in_progress: 'In progress', returned: 'Returned' };
const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function Grid({ total, statuses }: { total: number; statuses: Record<number, string | null> }) {
    return (
        <div className="flex flex-wrap gap-1" aria-label="Modules">{Array.from({ length: total }, (_, i) => i + 1).map((n) => (
            <span key={n} title={`Module ${n}: ${STATUS[statuses[n] ?? ''] ?? 'Not started'}`} className={cn('w-7 h-7 rounded grid place-items-center text-[11px]', statuses[n] ? CELL[statuses[n]!] : 'bg-muted text-muted-foreground')}>{n}</span>
        ))}</div>
    );
}

export function BinderCe() {
    const [hr, setHr] = useState<any>(null);
    const [tab, setTab] = useState('mine');
    useEffect(() => { gql(`{ binderCe }`).then((r) => { setHr(r.binderCe); setTab('school'); }).catch(() => setHr(false)); }, []);
    return (
        <div className="p-6 max-w-5xl space-y-4">
            <PageHeader icon={<Award className="w-5 h-5 text-primary" />} title="CE modules" subtitle="Continuing education: completions need evidence, and coaching notes from practice observations sit next to the ticks" />
            {hr && <div role="tablist" className="flex gap-1 border-b border-border">{[['school', 'School'], ['titles', 'Module titles'], ['mine', 'My modules']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('px-3 py-2 text-sm -mb-px border-b-2', tab === k ? 'border-primary text-foreground font-medium' : 'border-transparent text-muted-foreground')}>{l}</button>)}</div>}
            {hr === null ? <Loader2 className="w-5 h-5 animate-spin text-primary" /> : tab === 'school' ? <School d={hr} /> : tab === 'titles' ? <Titles d={hr} onSaved={setHr} /> : <Mine />}
        </div>
    );
}

// ================= #48: my modules =================
function Mine() {
    const [d, setD] = useState<any>(null);
    const [all, setAll] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`{ binderCeTeacher }`).then((r) => setD(r.binderCeTeacher)).catch((e) => setError(e.message)); }, []);
    if (!d) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const current = d.modules.find((m: any) => m.unlocked && m.status !== 'approved');
    const done = d.modules.filter((m: any) => m.status === 'approved').reverse();
    const lockedFrom = d.modules.find((m: any) => !m.unlocked)?.number;
    const pct = Math.round((d.approved / d.total) * 100);
    return (
        <div className="space-y-4">
            <section aria-label="Progress" className={cn(cardCls, 'p-4 flex items-center justify-between gap-3 flex-wrap')}>
                <span><b className="text-2xl font-bold text-foreground">{d.approved}/{d.total}</b><span className="block text-xs text-muted-foreground">School average {d.school_pct}%</span></span>
                <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full', pct >= d.school_pct ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning')}>{pct >= d.school_pct ? 'On track' : 'Behind the school average'}</span>
            </section>
            {current && <CurrentModule m={current} onChange={setD} />}
            {done.length > 0 && <section aria-label="Approved" className={cn(cardCls, 'divide-y divide-border')}>{(all ? done : done.slice(0, 3)).map((m: any) => <p key={m.number} className="p-3 text-sm flex justify-between"><span className="text-foreground">Module {m.number}{m.title && ` · ${m.title}`}<span className="block text-xs text-muted-foreground">Approved{m.decided_by && ` by ${m.decided_by}`} · {fmtDay(m.decided_at)}</span></span><Check className="w-4 h-4 text-success" /></p>)}{done.length > 3 && <button onClick={() => setAll(!all)} className="w-full p-2 text-xs text-primary hover:underline">{all ? 'Show fewer' : `Show all ${done.length} approved`}</button>}</section>}
            {lockedFrom && <p className="text-sm text-muted-foreground"><Lock className="inline w-3.5 h-3.5" /> Modules {lockedFrom}–{d.total} open in order</p>}
            <Coaching d={d} />
        </div>
    );
}
function CurrentModule({ m, onChange }: { m: any; onChange: (d: any) => void }) {
    const [f, setF] = useState({ percent: m.percent, note: m.note ?? '' });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const file = useRef<HTMLInputElement>(null);
    const locked = m.status === 'submitted';
    const run = async (fn: () => Promise<any>) => { setBusy(true); setError(null); try { const d = await fn(); if (d) onChange(d); } catch (e: any) { setError(e?.response?.data?.error ?? e.message); } finally { setBusy(false); } };
    const upload = (picked: File) => run(async () => {
        const t = await gql(`mutation($n:Int!,$i:JSON!){ startBinderCeUpload(number:$n, input:$i) }`, { n: m.number, i: { file_name: picked.name, mime_type: picked.type || null, size: picked.size } });
        await api.post(t.startBinderCeUpload.url, picked, { headers: { 'Content-Type': 'application/octet-stream' } });
        return (await gql(`{ binderCeTeacher }`)).binderCeTeacher;
    });
    return (
        <section aria-label={`Module ${m.number}`} className={cn(cardCls, 'p-4 space-y-3')}>
            <div className="flex items-start justify-between gap-2"><h2 className="text-sm font-semibold text-foreground">Module {m.number} · {STATUS[m.status] ?? 'Not started'}<span className="block text-xs font-normal text-muted-foreground">{m.title ?? 'Title pending from OLPMC'}</span></h2><b className="text-foreground">{f.percent}%</b></div>
            {m.description && <p className="text-sm text-foreground">{m.description}</p>}
            {m.status === 'returned' && m.decision_note && <p className="rounded-lg bg-destructive/10 p-2 text-sm text-foreground">Returned{m.decided_by && ` by ${m.decided_by}`}: {m.decision_note}</p>}
            <Field label="Progress"><input type="range" min={0} max={100} step={10} value={f.percent} disabled={locked} onChange={(e) => setF({ ...f, percent: Number(e.target.value) })} className="w-full accent-primary" /></Field>
            <Field label="What you did (evidence note)"><textarea value={f.note} disabled={locked} onChange={(e) => setF({ ...f, note: e.target.value })} rows={3} className={inputCls} /></Field>
            {m.files.length > 0 && <ul className="text-sm space-y-0.5">{m.files.map((x: any) => <li key={x.id}><a href={`${String(api.defaults.baseURL ?? '').replace(/\/+$/, '')}${x.url}`} target="_blank" rel="noopener" className="text-primary hover:underline">📎 {x.file_name}</a></li>)}</ul>}
            <ErrorBanner message={error} />
            {locked ? <p className="text-sm text-muted-foreground">Submitted {fmtDay(m.submitted_at)}. Your supervisor approves it.</p> : (
                <div className="flex gap-2 flex-wrap">
                    <input ref={file} type="file" className="sr-only" aria-label="Evidence file" accept="image/*,application/pdf,video/*,audio/*" onChange={(e) => { const x = e.target.files?.[0]; if (x) upload(x); e.target.value = ''; }} />
                    <button onClick={() => file.current?.click()} disabled={busy} className={btnGhost}><Paperclip className="w-3 h-3" /> Upload evidence</button>
                    <button onClick={() => run(async () => (await gql(`mutation($n:Int!,$i:JSON!){ saveBinderCeProgress(number:$n, input:$i) }`, { n: m.number, i: f })).saveBinderCeProgress)} disabled={busy} className={btnGhost}>Save</button>
                    <button onClick={() => run(async () => { await gql(`mutation($n:Int!,$i:JSON!){ saveBinderCeProgress(number:$n, input:$i) }`, { n: m.number, i: f }); return (await gql(`mutation($n:Int!){ submitBinderCeModule(number:$n) }`, { n: m.number })).submitBinderCeModule; })} disabled={busy} className={btnPrimary}>{busy && <Loader2 className="w-3 h-3 animate-spin" />} Submit for approval</button>
                </div>
            )}
        </section>
    );
}
function Coaching({ d }: { d: any }) {
    if (!d.notes.length && !d.next_observation) return null;
    return (
        <section aria-label="Coaching notes" className={cn(cardCls, 'p-4 space-y-2')}>
            <h2 className="text-sm font-semibold text-foreground">Coaching notes</h2>
            {d.notes.map((n: any) => <p key={n.id} className="text-sm text-foreground">🗒 "{n.body}"<span className="block text-xs text-muted-foreground">{n.kind === 'practice_observation' ? 'Practice observation' : 'Note'} · {n.author} · {fmtDay(n.on)}</span></p>)}
            {d.next_observation && <p className="text-sm text-foreground border-t border-border pt-2">Next practice observation: <b>{when(d.next_observation.on)}</b> · {d.next_observation.author}<span className="block text-xs text-muted-foreground">{d.next_observation.body}</span></p>}
        </section>
    );
}

// ================= #20: the school, #89: one teacher =================
function School({ d }: { d: any }) {
    const [open, setOpen] = useState<string | null>(null);
    if (open) return <TeacherDetail userId={open} onBack={() => setOpen(null)} />;
    return (
        <section aria-label="School" className={cn(cardCls, 'p-4 space-y-3')}>
            <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold text-foreground">CE modules 1–{d.modules.length} <span className="text-muted-foreground font-normal">· school-wide {d.school_pct}%</span></h2>{d.awaiting > 0 && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">{d.awaiting} waiting for approval</span>}</div>
            <ul className="divide-y divide-border">{d.teachers.map((t: any) => (
                <li key={t.user_id}><button onClick={() => setOpen(t.user_id)} className="w-full text-left py-2 flex items-center gap-3 hover:bg-muted/40 rounded">
                    <span className="w-8 h-8 rounded-full bg-muted grid place-items-center text-xs font-semibold text-foreground shrink-0">{initials(t.name)}</span>
                    <span className="flex-1"><span className="block text-sm text-foreground">{t.name}</span><span className="block text-xs text-muted-foreground">{t.classes.join(', ') || 'No class'}{t.submitted.length > 0 && ` · module ${t.submitted.join(', ')} waiting for approval`}</span></span>
                    <b className="text-lg text-foreground">{t.approved}<span className="text-xs text-muted-foreground font-normal">/{d.modules.length}</span></b>
                </button></li>
            ))}</ul>
            <p className="text-xs text-muted-foreground">■ done with evidence · ■ waiting for approval · ■ in progress. Module titles are pending from OLPMC.</p>
        </section>
    );
}
const NOTE_KINDS: Option[] = [['practice_observation', 'Practice observation'], ['note', 'Note'], ['planned', 'Plan the next observation']];
function TeacherDetail({ userId, onBack }: { userId: string; onBack: () => void }) {
    const [d, setD] = useState<any>(null);
    const [f, setF] = useState({ kind: 'practice_observation', body: '', on: '' });
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`query($u:ID){ binderCeTeacher(user_id:$u) }`, { u: userId }).then((r) => setD(r.binderCeTeacher)).catch((e) => setError(e.message)); }, [userId]);
    const run = async (q: string, key: string, v: Record<string, unknown>) => { setError(null); try { setD((await gql(q, v))[key]); return true; } catch (e: any) { setError(e.message); return false; } };
    if (!d) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const waiting = d.modules.filter((m: any) => m.status === 'submitted');
    return (
        <section aria-label={d.name} className={cn(cardCls, 'p-4 space-y-4')}>
            <button onClick={onBack} className="text-xs text-muted-foreground hover:text-foreground">← CE modules</button>
            <div className="flex items-center justify-between"><h2 className="text-base font-semibold text-foreground">{d.name}</h2><b className="text-lg text-foreground">{d.approved} / {d.total}</b></div>
            <Grid total={d.total} statuses={Object.fromEntries(d.modules.map((m: any) => [m.number, m.status]))} />
            <ErrorBanner message={error} />
            {waiting.map((m: any) => (
                <div key={m.number} className="rounded-lg border border-primary/40 p-3 space-y-2">
                    <p className="text-sm text-foreground"><b>Module {m.number}</b> submitted {fmtDay(m.submitted_at)}{m.note && ` · "${m.note}"`}</p>
                    {m.files.map((x: any) => <a key={x.id} href={`${String(api.defaults.baseURL ?? '').replace(/\/+$/, '')}${x.url}`} target="_blank" rel="noopener" className="block text-sm text-primary hover:underline">📎 {x.file_name}</a>)}
                    {d.can_decide && <div className="flex gap-2">
                        <button onClick={() => run(`mutation($u:ID!,$n:Int!){ decideBinderCeModule(user_id:$u, number:$n, approve:true) }`, 'decideBinderCeModule', { u: userId, n: m.number })} className={btnPrimary}><Check className="w-3 h-3" /> Approve</button>
                        <button onClick={() => { const note = prompt('What should they add or change?'); if (note?.trim()) run(`mutation($u:ID!,$n:Int!,$t:String){ decideBinderCeModule(user_id:$u, number:$n, approve:false, note:$t) }`, 'decideBinderCeModule', { u: userId, n: m.number, t: note.trim() }); }} className={btnGhost}><X className="w-3 h-3" /> Return</button>
                    </div>}
                </div>
            ))}
            <Coaching d={d} />
            {d.can_decide && <div className="rounded-lg bg-muted/40 p-3 space-y-2">
                <div className="grid sm:grid-cols-3 gap-2">
                    <Field label="Kind"><Select value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={NOTE_KINDS} /></Field>
                    <Field label={f.kind === 'planned' ? 'When' : 'Day'}><input type={f.kind === 'planned' ? 'datetime-local' : 'date'} value={f.on} onChange={(e) => setF({ ...f, on: e.target.value })} className={inputCls} /></Field>
                </div>
                <Field label={f.kind === 'planned' ? 'What it will focus on' : 'Coaching note'}><textarea value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} rows={2} className={inputCls} /></Field>
                <button onClick={async () => { if (await run(`mutation($u:ID!,$i:JSON!){ addBinderCoachingNote(teacher_id:$u, input:$i) }`, 'addBinderCoachingNote', { u: userId, i: { ...f, on: f.on ? new Date(f.on).toISOString() : null } })) setF({ ...f, body: '', on: '' }); }} disabled={!f.body.trim() || (f.kind === 'planned' && !f.on)} className={btnPrimary}><Plus className="w-3 h-3" /> Add coaching note</button>
            </div>}
        </section>
    );
}
function Titles({ d, onSaved }: { d: any; onSaved: (d: any) => void }) {
    const [editing, setEditing] = useState<number | null>(null);
    const [f, setF] = useState({ title: '', description: '' });
    const [error, setError] = useState<string | null>(null);
    const save = async (n: number) => { try { onSaved((await gql(`mutation($n:Int!,$i:JSON!){ saveBinderCeModule(number:$n, input:$i) }`, { n, i: f })).saveBinderCeModule); setEditing(null); } catch (e: any) { setError(e.message); } };
    return (
        <section aria-label="Module titles" className={cn(cardCls, 'p-4 space-y-2')}>
            <p className="text-xs text-muted-foreground">HR loads the list. Titles stay pending until OLPMC supplies them.</p>
            <ErrorBanner message={error} />
            <ul className="divide-y divide-border">{d.modules.map((m: any) => (
                <li key={m.number} className="py-1.5">{editing === m.number ? (
                    <div className="space-y-2">
                        <Field label={`Module ${m.number} title`}><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={inputCls} /></Field>
                        <Field label="Description"><input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={inputCls} /></Field>
                        <div className="flex gap-2"><button onClick={() => save(m.number)} className={btnPrimary}>Save</button><button onClick={() => setEditing(null)} className={btnGhost}>Cancel</button></div>
                    </div>
                ) : <p className="flex justify-between items-center text-sm"><span className="text-foreground">{m.number} · {m.title ?? <i className="text-muted-foreground">Title pending</i>}</span><button onClick={() => { setEditing(m.number); setF({ title: m.title ?? '', description: m.description ?? '' }); }} aria-label={`Edit module ${m.number}`} className={btnGhost}><Pencil className="w-3 h-3" /></button></p>}</li>
            ))}</ul>
        </section>
    );
}
