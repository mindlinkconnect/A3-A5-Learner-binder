// /binder/staff (backend safeguarding.ts): school roles that ranks don't give (safeguarding lead, backup, counselor),
// granted by an administrator with a re-check and never to themselves; emergency-access reviews by someone else; and
// who sees what (mockup #18), the access table OLPMC signs off.
import { useEffect, useState } from 'react';
import { UserCog, Loader2, Plus, Trash2, Check } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, Select, cardCls, fmtDay, useMembers, type Option } from './shared';
import { useStepUp } from '@tracker/ui/components/auth/StepUp.tsx';
import { StaffDirectory, AuditLog } from './StaffDirectory';

const ROLES: Option[] = [['safeguarding_lead', 'Safeguarding lead'], ['backup_lead', 'Backup safeguarding lead'], ['counselor', 'Guidance counselor'], ['dpo', 'Data protection officer'], ['curriculum_lead', 'Curriculum lead']];
// #18: the five panels by role. ● full · ◐ strategies only · 🔒 by authorization · # counts · ○ none
const MATRIX: [string, string, string, string, string][] = [
    ['Strengths (A³)', '●', '●', '●', '#'], ['Approach', '●', '●', '●', '#'], ['Mastery', '●', '●', '●', '#'],
    ['Wellbeing', '◐', '●', '🔒', '#'], ['Home & context', '○', '●', '🔒', '○'], ['Profile', '●', '●', '🔒', '#'], ['Safeguarding records', '○', '●', '○', '#'],
];

export function BinderStaff() {
    const [roles, setRoles] = useState<any[] | null>(null);
    const [f, setF] = useState({ user_id: '', role: 'counselor', starts_on: '', ends_on: '' });
    const [tab, setTab] = useState(() => (typeof window === 'undefined' ? 'staff' : new URLSearchParams(window.location.search).get('tab') ?? 'staff'));
    const pick = (k: string) => { setTab(k); window.history.replaceState(null, '', `?tab=${k}`); };
    const [error, setError] = useState<string | null>(null);
    const members = useMembers();
    const step = useStepUp();
    const load = () => gql(`{ binderStaffRoles }`).then((d) => setRoles(d.binderStaffRoles)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const act = async (q: string, v: Record<string, unknown>) => {
        setError(null);
        try { await step.run(() => gql(q, v)); load(); } catch (e: any) { if (e.message !== 'Cancelled') setError(e.message); }
    };
    return (
        <div className="p-6 max-w-5xl space-y-4">
            {step.dialog}
            <PageHeader icon={<UserCog className="w-5 h-5 text-primary" />} title="Staff & roles" subtitle="Invite staff and give each person roles with a scope and dates; school roles, access reviews, the audit log and who sees what" />
            <div role="tablist" className="flex gap-1 border-b border-border">{[['staff', 'Staff'], ['roles', 'School roles'], ['audit', 'Audit'], ['security', 'Emergency access & senders']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => pick(k)} className={cn('px-3 py-2 text-sm -mb-px border-b-2', tab === k ? 'border-primary text-foreground font-medium' : 'border-transparent text-muted-foreground')}>{l}</button>)}</div>
            {tab === 'staff' && <StaffDirectory />}
            {tab === 'audit' && <AuditLog />}
            {tab === 'roles' && <section aria-label="School roles" className={cn(cardCls, 'p-4 space-y-3')}>
                <h2 className="text-sm font-semibold text-foreground">School roles</h2>
                <p className="text-xs text-muted-foreground">Ranks don't open learner records; these roles do. You can't give one to yourself, and every change asks you to confirm it's you.</p>
                <ErrorBanner message={error} />
                {!roles ? (!error && <Loader2 className="w-4 h-4 animate-spin text-primary" />) : roles.length === 0 ? <p className="text-sm text-muted-foreground">Nobody yet. Name a safeguarding lead and a backup first: concerns and safety flags go to them.</p> : (
                    <ul>{roles.map((r) => <li key={r.id} className="flex items-center justify-between py-1.5 border-t border-border first:border-t-0 text-sm"><span className="text-foreground">{r.name} <span className="text-xs text-muted-foreground">· {ROLES.find(([k]) => k === r.role)?.[1]}{r.starts_on && ` · from ${fmtDay(r.starts_on)}`}{r.ends_on && ` · until ${fmtDay(r.ends_on)}`} · given by {r.granted_by} {fmtDay(r.created_at)}</span></span><button onClick={() => act(`mutation($id:ID!){ revokeBinderStaffRole(id:$id) }`, { id: r.id })} aria-label={`Remove ${r.name}`} className={btnGhost}><Trash2 className="w-3 h-3" /></button></li>)}</ul>
                )}
                <div className="flex items-end gap-2 flex-wrap">
                    <Field label="Person" className="w-56"><Select value={f.user_id} onChange={(v) => setF({ ...f, user_id: v })} options={members} empty="— Pick —" /></Field>
                    <Field label="Role" className="w-56"><Select value={f.role} onChange={(v) => setF({ ...f, role: v })} options={ROLES} /></Field>
                    <Field label="From (optional)" className="w-40"><input type="date" value={f.starts_on} onChange={(e) => setF({ ...f, starts_on: e.target.value })} className={inputCls} /></Field>
                    <Field label="Until (optional)" className="w-40"><input type="date" value={f.ends_on} onChange={(e) => setF({ ...f, ends_on: e.target.value })} className={inputCls} /></Field>
                    <button onClick={() => act(`mutation($i:JSON!){ grantBinderStaffRole(input:$i) }`, { i: { ...f, starts_on: f.starts_on || null, ends_on: f.ends_on || null } })} disabled={!f.user_id} className={btnPrimary}><Plus className="w-3 h-3" /> Give role</button>
                </div>
                <p className="text-xs text-muted-foreground">Restricted roles can't be saved for someone without 2-step sign-in while the school's 2-step rule is on.</p>
            </section>}
            {tab === 'security' && <><Reviews />
            <Senders run={step.run} />
            <section aria-label="Who sees what" className={cn(cardCls, 'p-4 space-y-2 overflow-x-auto')}>
                <h2 className="text-sm font-semibold text-foreground">Who sees what</h2>
                <table className="text-sm w-full">
                    <thead><tr className="text-left text-xs text-muted-foreground"><th className="font-normal py-1">Panel</th><th className="font-normal">Teacher</th><th className="font-normal">Guidance</th><th className="font-normal">Parent</th><th className="font-normal">Admin</th></tr></thead>
                    <tbody>{MATRIX.map(([p, ...c]) => <tr key={p} className="border-t border-border text-foreground"><td className="py-1.5">{p}</td>{c.map((x, i) => <td key={i}>{x}</td>)}</tr>)}</tbody>
                </table>
                <p className="text-xs text-muted-foreground">● full · ◐ strategies only · 🔒 by authorization · # counts only · ○ none. Open item: OLPMC to confirm the panel rules (Curriculum §9.6).</p>
            </section></>}
        </div>
    );
}

/** Emergency access is reviewed by someone other than whoever used it, within 24 hours (#22). */
function Reviews() {
    const [rows, setRows] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`{ binderBreakGlassReviews }`).then((d) => setRows(d.binderBreakGlassReviews)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const review = async (id: string) => {
        const note = prompt('Your review (was it justified, what follows?)');
        if (!note) return;
        try { await gql(`mutation($id:ID!,$n:String!){ reviewBinderBreakGlass(id:$id, note:$n) }`, { id, n: note }); load(); } catch (e: any) { setError(e.message); }
    };
    if (!rows) return error ? null : <Loader2 className="w-4 h-4 animate-spin text-primary" />;
    return (
        <section aria-label="Emergency access reviews" className={cn(cardCls, 'p-4 space-y-2')}>
            <h2 className="text-sm font-semibold text-foreground">Emergency access reviews</h2>
            <ErrorBanner message={error} />
            {rows.length === 0 ? <p className="text-sm text-muted-foreground">No emergency access has been used.</p> : rows.map((r) => (
                <div key={r.id} className="border-t border-border first:border-t-0 py-2 text-sm flex items-start justify-between gap-2">
                    <span><span className="text-foreground">{r.by} · {r.learner_name} · {new Date(r.started_at).toLocaleString()}</span><span className="block text-xs text-muted-foreground">“{r.reason}”{r.reviewed_at && ` · reviewed by ${r.reviewed_by}: ${r.review_note}`}</span></span>
                    {!r.reviewed_at && (r.mine ? <span className="text-xs text-muted-foreground">Someone else reviews this</span> : <button onClick={() => review(r.id)} className={cn(btnGhost, r.overdue && 'text-destructive')}><Check className="w-3 h-3" /> Review{r.overdue && ' (overdue)'}</button>)}
                </div>
            ))}
        </section>
    );
}

/** Who may send MLCAT results (S4.7): a key id and a secret shown once; requests are signed and checked. */
function Senders({ run }: { run: <T>(fn: () => Promise<T>) => Promise<T> }) {
    const [rows, setRows] = useState<any[] | null>(null);
    const [f, setF] = useState({ name: 'MLC screening platform', allowed_ips: '' });
    const [shown, setShown] = useState<{ key_id: string; secret: string } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`{ binderMlcatClients }`).then((d) => setRows(d.binderMlcatClients)).catch(() => setRows(null));
    useEffect(() => { load(); }, []);
    if (!rows) return null;
    const create = async () => { setError(null); try { setShown((await run(() => gql(`mutation($i:JSON!){ createBinderMlcatClient(input:$i) }`, { i: { ...f, allowed_ips: f.allowed_ips || null } }))).createBinderMlcatClient); load(); } catch (e: any) { if (e.message !== 'Cancelled') setError(e.message); } };
    const revoke = async (id: string) => { setError(null); try { await run(() => gql(`mutation($id:ID!){ revokeBinderMlcatClient(id:$id) }`, { id })); load(); } catch (e: any) { if (e.message !== 'Cancelled') setError(e.message); } };
    return (
        <section aria-label="MLCAT senders" className={cn(cardCls, 'p-4 space-y-2')}>
            <h2 className="text-sm font-semibold text-foreground">MLCAT senders</h2>
            <p className="text-xs text-muted-foreground">Results arrive at <code>POST /mlcat/results</code>, signed with HMAC-SHA256 over "timestamp.body" (headers X-Mlcat-Key, X-Mlcat-Timestamp, X-Mlcat-Signature), within 5 minutes. Provisional until MLC confirms the integration contract.</p>
            <ErrorBanner message={error} />
            {rows.map((c) => <div key={c.id} className="flex items-center justify-between text-sm border-t border-border first:border-t-0 py-1.5"><span className={cn('text-foreground', c.revoked_at && 'line-through text-muted-foreground')}>{c.name} <span className="text-xs text-muted-foreground">· {c.key_id}{c.allowed_ips && ` · from ${c.allowed_ips}`}{c.last_used_at && ` · last used ${fmtDay(c.last_used_at)}`}</span></span>{!c.revoked_at && <button onClick={() => revoke(c.id)} className={btnGhost}><Trash2 className="w-3 h-3" /> Revoke</button>}</div>)}
            {shown && <div className="rounded-lg bg-warning/10 p-3 text-xs space-y-1"><p className="text-foreground font-semibold">Copy the secret now. It won't be shown again.</p><p className="font-mono break-all text-foreground">Key: {shown.key_id}<br />Secret: {shown.secret}</p></div>}
            <div className="flex items-end gap-2 flex-wrap">
                <Field label="Name" className="w-56"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} /></Field>
                <Field label="Allowed IPs (comma-separated, optional)" className="w-72"><input value={f.allowed_ips} onChange={(e) => setF({ ...f, allowed_ips: e.target.value })} className={inputCls} /></Field>
                <button onClick={create} disabled={!f.name.trim()} className={btnPrimary}><Plus className="w-3 h-3" /> Add sender</button>
            </div>
        </section>
    );
}

