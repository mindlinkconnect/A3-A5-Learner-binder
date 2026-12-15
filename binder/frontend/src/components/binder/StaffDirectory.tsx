// Staff (mockup #52, #82; backend binder/staff.ts): the school's staff with their classes, school roles and 2-step
// status; inviting a new person with one role, its scope and dates; adding a homeroom; access reviews (S2.6); and the
// audit log (#51). The server decides who may: administrators edit, managers read, the lead and DPO read the audit.
import { useEffect, useId, useState } from 'react';
import { Loader2, Plus, Mail, Check, X, ShieldCheck, ShieldAlert, Download, House } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { api } from '@tracker/ui/lib/api.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, Select, cardCls, fmtDay, initials, type Option } from './shared';
import { useStepUp } from '@tracker/ui/components/auth/StepUp.tsx';

const ROLE_LABEL: Record<string, string> = { safeguarding_lead: 'Safeguarding lead', backup_lead: 'Backup lead', counselor: 'Guidance', dpo: 'Data protection officer', curriculum_lead: 'Curriculum lead' };
export const INVITE_KINDS: Option[] = [['homeroom', 'Homeroom'], ['guidance', 'Guidance'], ['safeguarding_lead', 'Safeguarding lead'], ['hr', 'HR'], ['admin', 'Admin']];
const todayStr = () => new Date().toISOString().slice(0, 10);
const useClasses = () => {
    const [o, setO] = useState<Option[]>([]);
    useEffect(() => { gql(`{ binderClasses }`).then((r) => setO(r.binderClasses.filter((c: any) => c.is_active).map((c: any): Option => [c.id, c.name]))).catch(() => {}); }, []);
    return o;
};

export function StaffDirectory() {
    const [d, setD] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [inviting, setInviting] = useState(false);
    const [open, setOpen] = useState<string | null>(null);
    const step = useStepUp();
    const load = () => gql(`{ binderStaff }`).then((r) => setD(r.binderStaff)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const act = async (q: string, key: string, v: Record<string, unknown>, ask?: string, stepUp = false) => {
        if (ask && !confirm(ask)) return;
        setError(null);
        try { const r = await (stepUp ? step.run(() => gql(q, v)) : gql(q, v)); setD(r[key]); } catch (e: any) { if (e.message !== 'Cancelled') setError(e.message); }
    };
    if (!d) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    return (
        <div className="space-y-4">
            {step.dialog}
            <ErrorBanner message={error} />
            {d.reviews_due > 0 && <p role="status" className="rounded-lg bg-warning/10 p-3 text-sm text-foreground"><ShieldAlert className="inline w-4 h-4 text-warning" /> {d.reviews_due} restricted role{d.reviews_due === 1 ? '' : 's'} due for an access review: confirm each person still needs it, or end it.</p>}
            {d.can_edit && <JoinRequests onApproved={load} />}
            <section aria-label="Staff" className={cn(cardCls, 'p-4 space-y-3')}>
                <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold text-foreground">Staff <span className="text-muted-foreground font-normal">· {d.staff.length}</span></h2>{d.can_edit && !inviting && <button onClick={() => setInviting(true)} className={btnPrimary}><Plus className="w-3 h-3" /> Invite</button>}</div>
                {inviting && <InviteForm onDone={(x) => { setInviting(false); setD(x); }} onCancel={() => setInviting(false)} />}
                <ul className="divide-y divide-border">{d.staff.map((s: any) => (
                    <li key={s.id} className="py-2 space-y-2">
                        <button onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id} className="w-full text-left flex items-center gap-3">
                            <span className="w-8 h-8 rounded-full bg-muted grid place-items-center text-xs font-semibold text-foreground shrink-0">{initials(s.name)}</span>
                            <span className="flex-1"><span className="block text-sm text-foreground">{s.name}</span><span className="block text-xs text-muted-foreground">{[...s.classes.map((c: any) => `Homeroom · ${c.name}`), ...s.roles.map((r: any) => ROLE_LABEL[r.role] ?? r.role), s.tier].filter(Boolean).join(' · ')}</span></span>
                            <span className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0', s.two_fa ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning')}>{s.two_fa ? '2-step' : 'No 2-step'}</span>
                        </button>
                        {open === s.id && <Assignments s={s} canEdit={d.can_edit} act={act} />}
                    </li>
                ))}</ul>
                {d.invites.length > 0 && <div className="text-xs text-muted-foreground"><b className="text-foreground">Invited, not yet joined:</b> {d.invites.map((i: any) => `${i.name} (${INVITE_KINDS.find(([k]) => k === i.kind)?.[1]}${i.class_name ? ` · ${i.class_name}` : ''}, until ${fmtDay(i.expires_at)})`).join('; ')}</div>}
            </section>
            {d.can_edit && (
                <section aria-label="2-step rule" className={cn(cardCls, 'p-4 flex items-center justify-between gap-3 flex-wrap')}>
                    <span className="text-sm text-foreground"><ShieldCheck className="inline w-4 h-4 text-primary" /> Restricted roles need 2-step sign-in: <b>{d.two_fa_rule ? 'on' : 'off'}</b><span className="block text-xs text-muted-foreground">{d.two_fa_rule ? "Guidance, safeguarding and DPO roles count only while their holder has 2-step on." : 'Off: restricted roles work without 2-step sign-in. Keep this on for a real school.'}</span></span>
                    <button onClick={() => act(`mutation($on:Boolean!){ setBinderRoleTwoFaRule(on:$on) }`, 'setBinderRoleTwoFaRule', { on: !d.two_fa_rule }, d.two_fa_rule ? 'Turn the 2-step rule off? Restricted roles would work without 2-step sign-in.' : undefined, true)} className={btnGhost}>{d.two_fa_rule ? 'Turn off' : 'Turn on'}</button>
                </section>
            )}
        </div>
    );
}

function Assignments({ s, canEdit, act }: { s: any; canEdit: boolean; act: (q: string, key: string, v: Record<string, unknown>, ask?: string, stepUp?: boolean) => void }) {
    const classes = useClasses();
    const [f, setF] = useState({ class_id: '', starts_on: todayStr(), ends_on: '' });
    return (
        <div className="ml-11 rounded-lg bg-muted/40 p-3 space-y-2 text-sm">
            <p className="text-xs text-muted-foreground">{s.email}</p>
            {s.classes.map((c: any) => <p key={c.id} className="flex justify-between items-center"><span className="text-foreground"><House className="inline w-3.5 h-3.5" /> HOMEROOM · {c.name}</span>{canEdit && <button onClick={() => act(`mutation($u:ID!,$c:ID!){ endBinderHomeroom(user_id:$u, class_id:$c) }`, 'endBinderHomeroom', { u: s.id, c: c.id }, `End ${s.name}'s homeroom in ${c.name} today?`)} className={btnGhost}>End</button>}</p>)}
            {s.assignments.filter((a: any) => !a.applied).map((a: any) => <p key={a.id} className="text-xs text-warning">Homeroom · {a.class_name} from {fmtDay(a.starts_on)}{a.ends_on && ` until ${fmtDay(a.ends_on)}`}</p>)}
            {s.assignments.filter((a: any) => a.applied && a.ends_on).map((a: any) => <p key={a.id} className="text-xs text-muted-foreground">{a.class_name} until {fmtDay(a.ends_on)}</p>)}
            {s.roles.map((r: any) => (
                <div key={r.id} className="flex justify-between items-center gap-2 flex-wrap">
                    <span className="text-foreground">{(ROLE_LABEL[r.role] ?? r.role).toUpperCase()} · school{r.starts_on && ` · from ${fmtDay(r.starts_on)}`}{r.ends_on && ` · until ${fmtDay(r.ends_on)}`}
                        {r.waiting_two_fa && <span className="block text-xs text-warning">Waiting for 2-step sign-in: this role doesn't open anything until it's on</span>}
                        {r.review_due && <span className="block text-xs text-warning">Access review due{r.reviewed_at ? ` (last ${fmtDay(r.reviewed_at)})` : ''}</span>}</span>
                    {canEdit && r.review_due && <span className="flex gap-1"><button onClick={() => act(`mutation($id:ID!){ reviewBinderStaffRole(id:$id, keep:true) }`, 'reviewBinderStaffRole', { id: r.id }, undefined, true)} className={btnGhost}><Check className="w-3 h-3" /> Still needed</button><button onClick={() => act(`mutation($id:ID!){ reviewBinderStaffRole(id:$id, keep:false) }`, 'reviewBinderStaffRole', { id: r.id }, `End ${s.name}'s ${ROLE_LABEL[r.role]} role?`, true)} className={btnGhost}><X className="w-3 h-3" /> End it</button></span>}
                </div>
            ))}
            {canEdit && <div className="flex items-end gap-2 flex-wrap pt-1">
                <Field label="Add homeroom" className="w-48"><Select value={f.class_id} onChange={(v) => setF({ ...f, class_id: v })} options={classes} empty="— Class —" /></Field>
                <Field label="From" className="w-40"><input type="date" value={f.starts_on} onChange={(e) => setF({ ...f, starts_on: e.target.value })} className={inputCls} /></Field>
                <Field label="Until (optional)" className="w-40"><input type="date" value={f.ends_on} onChange={(e) => setF({ ...f, ends_on: e.target.value })} className={inputCls} /></Field>
                <button onClick={() => act(`mutation($i:JSON!){ assignBinderHomeroom(input:$i) }`, 'assignBinderHomeroom', { i: { user_id: s.id, ...f, ends_on: f.ends_on || null } })} disabled={!f.class_id} className={btnPrimary}><Plus className="w-3 h-3" /> Add</button>
            </div>}
            {canEdit && <p className="text-xs text-muted-foreground">School roles (guidance, safeguarding, DPO) are given on the School roles tab, with a re-check.</p>}
        </div>
    );
}

function InviteForm({ onDone, onCancel }: { onDone: (d: any) => void; onCancel: () => void }) {
    const classes = useClasses();
    const [f, setF] = useState({ name: '', email: '', kind: 'homeroom', class_id: '', starts_on: todayStr(), ends_on: '' });
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const send = async () => { setBusy(true); setError(null); try { onDone((await gql(`mutation($i:JSON!){ inviteBinderStaff(input:$i) }`, { i: { ...f, ends_on: f.ends_on || null } })).inviteBinderStaff); } catch (e: any) { setError(e.message); } finally { setBusy(false); } };
    return (
        <div className="rounded-lg border border-primary/40 p-3 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} /></Field>
                <Field label="School email"><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={inputCls} /></Field>
            </div>
            <RoleFields f={f} setF={(x) => setF({ ...f, ...x })} classes={classes} />
            <p className="text-xs text-muted-foreground">Guidance, safeguarding, HR and admin roles must turn on 2-step sign-in. The invite link expires after 7 days.</p>
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={send} disabled={busy || !f.name.trim() || !f.email.trim() || (f.kind === 'homeroom' && !f.class_id)} className={btnPrimary}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Mail className="w-3 h-3" />} Send invite</button><button onClick={onCancel} className={btnGhost}>Cancel</button></div>
        </div>
    );
}

type RoleChoice = { kind: string; class_id: string; starts_on: string; ends_on: string };
/** The role an invite or an approved request gives: its kind, the class for a homeroom, and the dates. */
function RoleFields({ f, setF, classes }: { f: RoleChoice; setF: (f: Partial<RoleChoice>) => void; classes: Option[] }) {
    const name = useId();
    return (<>
        <fieldset className="flex gap-2 flex-wrap"><legend className="text-xs text-muted-foreground mb-1">Role</legend>{INVITE_KINDS.map(([k, l]) => <label key={k} className={cn('cursor-pointer rounded-lg border px-3 py-1.5 text-sm', f.kind === k ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground')}><input type="radio" name={name} className="sr-only" checked={f.kind === k} onChange={() => setF({ kind: k })} />{l}</label>)}</fieldset>
        <div className="grid sm:grid-cols-3 gap-3">
            {f.kind === 'homeroom' && <Field label="Class"><Select value={f.class_id} onChange={(v) => setF({ class_id: v })} options={classes} empty="— Pick —" /></Field>}
            <Field label="From"><input type="date" value={f.starts_on} onChange={(e) => setF({ starts_on: e.target.value })} className={inputCls} /></Field>
            <Field label="Until (optional)"><input type="date" value={f.ends_on} onChange={(e) => setF({ ends_on: e.target.value })} className={inputCls} /></Field>
        </div>
    </>);
}

/** People who asked to join through the school's sign-in link (Sites); approving gives the same choices as an invite. */
function JoinRequests({ onApproved }: { onApproved: () => void }) {
    const classes = useClasses();
    const [rows, setRows] = useState<any[]>([]);
    const [open, setOpen] = useState<string | null>(null);
    const [f, setF] = useState<RoleChoice>({ kind: 'homeroom', class_id: '', starts_on: todayStr(), ends_on: '' });
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const load = () => gql(`{ binderJoinRequests { id name email site_name created_at } }`).then((r) => setRows(r.binderJoinRequests)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const run = async (q: string, v: Record<string, unknown>) => {
        setBusy(true); setError(null);
        try { await gql(q, v); setOpen(null); await load(); return true; } catch (e: any) { setError(e.message); return false; } finally { setBusy(false); }
    };
    const approve = async (id: string) => { if (await run(`mutation($id:ID!,$i:JSON!){ approveBinderJoinRequest(id:$id, input:$i) }`, { id, i: { ...f, ends_on: f.ends_on || null } })) onApproved(); };
    const reject = (r: any) => confirm(`Turn down ${r.name}'s request to join? They'll get an email.`) && run(`mutation($id:ID!){ rejectBinderJoinRequest(id:$id) }`, { id: r.id });
    if (!rows.length && !error) return null;
    return (
        <section aria-label="Requests to join" className={cn(cardCls, 'p-4 space-y-3')}>
            <h2 className="text-sm font-semibold text-foreground">Requests to join <span className="text-muted-foreground font-normal">· {rows.length}</span></h2>
            <ErrorBanner message={error} />
            <ul className="divide-y divide-border">{rows.map((r) => (
                <li key={r.id} className="py-2 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-sm text-foreground">{r.name} <span className="text-xs text-muted-foreground">· {r.email}{r.site_name && ` · via ${r.site_name}`} · {fmtDay(r.created_at)}</span></span>
                        {open !== r.id && <span className="flex gap-2"><button onClick={() => setOpen(r.id)} className={btnPrimary}><Check className="w-3 h-3" /> Approve</button><button onClick={() => reject(r)} disabled={busy} className={btnGhost}><X className="w-3 h-3" /> Reject</button></span>}
                    </div>
                    {open === r.id && (
                        <div className="rounded-lg border border-primary/40 p-3 space-y-3">
                            <RoleFields f={f} setF={(x) => setF({ ...f, ...x })} classes={classes} />
                            <div className="flex gap-2"><button onClick={() => approve(r.id)} disabled={busy || (f.kind === 'homeroom' && !f.class_id)} className={btnPrimary}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Approve {r.name}</button><button onClick={() => setOpen(null)} className={btnGhost}>Cancel</button></div>
                        </div>
                    )}
                </li>
            ))}</ul>
        </section>
    );
}

// ================= audit log (#51) =================
const FILTERS: Option[] = [['', 'All'], ['view', 'View'], ['share', 'Share'], ['export', 'Export'], ['break_glass', 'Break-glass'], ['role', 'Roles']];
const ICON: Record<string, string> = { view: '👁', share: '↗', export: '⤓', print: '⤓', break_glass: '🔓', role_grant: '⇄', role_revoke: '⇄', create: '＋', update: '✎', delete: '✕', archive: '🗄', sign: '✍' };
/** `quiet`: render nothing for someone who can't read the audit (the Records page shows it to the lead and the DPO). */
export function AuditLog({ quiet = false }: { quiet?: boolean }) {
    const [filter, setFilter] = useState('');
    const [rows, setRows] = useState<any[] | null>(null);
    const [more, setMore] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const load = (before?: string) => gql(`query($f:String,$b:String){ binderAudit(filter:$f, before:$b) }`, { f: filter || null, b: before ?? null }).then((r) => { setRows((x) => (before ? [...(x ?? []), ...r.binderAudit] : r.binderAudit)); setMore(r.binderAudit.length === 100); }).catch((e) => setError(e.message));
    useEffect(() => { setRows(null); load(); }, [filter]);
    const exportCsv = async () => {
        try {
            const res = await api.get('/binder-exports/audit', { params: { filter: filter || undefined, format: 'csv' }, responseType: 'blob' });
            const url = URL.createObjectURL(res.data); const a = document.createElement('a'); a.href = url; a.download = 'binder-audit.csv'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
        } catch (e: any) { setError(e?.response?.data instanceof Blob ? JSON.parse(await e.response.data.text()).error : e.message); }
    };
    if (!rows) return error ? (quiet ? null : <ErrorBanner message={error} />) : quiet ? null : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    return (
        <section aria-label="Audit log" className={cn(cardCls, 'p-4 space-y-3')}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-foreground">Audit <span className="text-muted-foreground font-normal">· append-only</span></h2>
                <button onClick={exportCsv} className={btnGhost}><Download className="w-3 h-3" /> Export</button>
            </div>
            <div role="tablist" aria-label="Filter" className="flex gap-1 flex-wrap">{FILTERS.map(([k, l]) => <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={cn('px-2.5 py-1 rounded-full text-xs border', filter === k ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground')}>{l}</button>)}</div>
            <ErrorBanner message={error} />
            {rows.length === 0 ? <p className="text-sm text-muted-foreground">Nothing here yet.</p> : <ul className="divide-y divide-border">{rows.map((r) => (
                <li key={r.id} className="py-1.5 text-sm flex gap-2">
                    <span aria-hidden className="w-5 text-center">{ICON[r.action] ?? '·'}</span>
                    <span className="flex-1"><b className={cn('text-xs', r.action === 'break_glass' ? 'text-destructive' : 'text-foreground')}>{r.action.toUpperCase()}</b> <span className="text-foreground">· {r.actor_name || 'System'}</span><span className="block text-xs text-muted-foreground">{r.target_label} · {new Date(r.created_at).toLocaleString()}</span></span>
                </li>
            ))}</ul>}
            {more && <button onClick={() => load(rows.at(-1)?.created_at)} className={btnGhost}>Older entries</button>}
            <p className="text-xs text-muted-foreground">Entries can't be edited or deleted. Exports are watermarked with your name and logged.</p>
        </section>
    );
}

// ================= accepting a staff invite (public) =================
async function publicGql(query: string, variables: Record<string, unknown>) {
    const r = await api.post('/graphql', { query, variables });
    if (r.data.errors) throw new Error(r.data.errors[0]?.message);
    return r.data.data;
}
export function StaffInvite() {
    const code = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('code')?.trim() ?? '' : '';
    const [p, setP] = useState<any>(null);
    const [f, setF] = useState({ password: '', agree: false });
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState<string | null>(code ? null : 'No invite code in this link.');
    useEffect(() => { if (code) publicGql(`query($c:String!){ binderStaffInvitePreview(code:$c) }`, { c: code }).then((d) => setP(d.binderStaffInvitePreview)).catch((e) => setError(e.message)); }, [code]);
    const accept = async () => { setBusy(true); setError(null); try { await publicGql(`mutation($c:String!,$i:JSON!){ acceptBinderStaffInvite(code:$c, input:$i) }`, { c: code, i: f }); setDone(true); } catch (e: any) { setError(e.message); } finally { setBusy(false); } };
    return (
        <div className="w-full max-w-md p-8 bg-card border border-border shadow-2xl rounded-3xl space-y-4">
            <h1 className="text-2xl font-bold tracking-tight text-foreground text-center">{done ? "You're in" : p ? `Join ${p.company_name}` : "You've been invited"}</h1>
            {p && !done && <p className="text-sm text-muted-foreground text-center">{p.name} · {p.email} · {INVITE_KINDS.find(([k]) => k === p.kind)?.[1]}{p.class_name && ` · ${p.class_name}`} from {fmtDay(p.starts_on)}</p>}
            {error && <p role="alert" className="text-sm text-destructive text-center">{error}</p>}
            {done ? <>
                {p?.needs_two_fa && <p className="text-sm text-foreground">Your role needs 2-step sign-in. After you log in, turn it on in your account: the role opens nothing until you do.</p>}
                <a href="/login" className={cn(btnPrimary, 'w-full justify-center')}>Log in</a>
            </> : p && (
                <div className="space-y-3">
                    {p.has_account ? <p className="text-sm text-foreground">You already have an account with {p.email}. Accept, then log in with your usual password.</p>
                        : <Field label="Choose a password"><input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" className={inputCls} /></Field>}
                    <label className="flex gap-2 text-sm text-foreground"><input type="checkbox" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} /> I agree to the terms of use and the school's confidentiality rules for learner records.</label>
                    <button onClick={accept} disabled={busy || !f.agree} className={cn(btnPrimary, 'w-full justify-center')}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Accept invite</button>
                </div>
            )}
        </div>
    );
}
