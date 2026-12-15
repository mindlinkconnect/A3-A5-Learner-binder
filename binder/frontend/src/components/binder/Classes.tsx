// /binder/classes (backend binder/service.ts): the school's classes, their staff and roster (mockup #98-99).
// Managers set classes up and pick learners and staff; teachers see the classes they run and log from Observations.
import { useEffect, useState } from 'react';
import { GraduationCap, Loader2, Plus, Pencil, Check, X, Users } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader, StatusBadge } from '@tracker/ui/components/erp/_shared.tsx';
import { LEVELS, Field, Select, cardCls, optionLabel, useLocations, useMembers, type Option } from './shared';

type ClassRow = { id: string; name: string; level_code: string | null; description: string | null; location_id: string | null; is_active: boolean; learner_count: number; staff_names: string[] };
type ClassFull = ClassRow & { staff: { user_id: string; name: string }[]; learners: { learner_id: string; name: string }[] };

export function BinderClasses() {
    const [open, setOpen] = useState<string | null>(() => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('class')));
    const pick = (id: string | null) => { setOpen(id); window.history.replaceState(null, '', id ? `?class=${id}` : window.location.pathname); };
    return (
        <div className="p-6 max-w-5xl space-y-4">
            <PageHeader icon={<GraduationCap className="w-5 h-5 text-primary" />} title="Classes" subtitle="Classes, their staff and learners. Staff of a class log its learners under Observations" />
            {open ? <ClassDetail id={open} onClose={() => pick(null)} /> : <ClassList onOpen={pick} />}
        </div>
    );
}

function ClassList({ onOpen }: { onOpen: (id: string) => void }) {
    const [rows, setRows] = useState<ClassRow[] | null>(null);
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`{ binderClasses }`).then((d) => setRows(d.binderClasses)).catch((e) => setError(e.message)); }, []);
    return (
        <section className="space-y-3">
            {!creating && <button onClick={() => setCreating(true)} className={btnPrimary}><Plus className="w-3 h-3" /> New class</button>}
            {creating && <ClassForm onSaved={(c) => onOpen(c.id)} onCancel={() => setCreating(false)} />}
            <ErrorBanner message={error} />
            {!rows ? (!error && <Loader2 className="w-5 h-5 animate-spin text-primary" />) : rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">No classes yet. A manager sets them up and adds staff; staff see the classes they run.</p>
            ) : (
                <ul className="grid sm:grid-cols-2 gap-3">
                    {rows.map((c) => (
                        <li key={c.id}>
                            <button onClick={() => onOpen(c.id)} className={cn(cardCls, 'w-full text-left p-4 hover:bg-muted/50 space-y-1', !c.is_active && 'opacity-60')}>
                                <span className="flex items-center gap-2 text-sm font-medium text-foreground">{c.name} {!c.is_active && <StatusBadge value="inactive" />}</span>
                                <span className="block text-xs text-muted-foreground">{c.level_code ? `${optionLabel(LEVELS, c.level_code)} · ` : ''}{c.learner_count} learner{c.learner_count === 1 ? '' : 's'}</span>
                                {c.staff_names.length > 0 && <span className="block text-xs text-muted-foreground truncate">Staff: {c.staff_names.join(', ')}</span>}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

function ClassForm({ initial, onSaved, onCancel }: { initial?: ClassRow; onSaved: (c: ClassFull) => void; onCancel: () => void }) {
    const locations = useLocations();
    const [f, setF] = useState({ name: initial?.name ?? '', level_code: initial?.level_code ?? '', description: initial?.description ?? '', location_id: initial?.location_id ?? '', is_active: initial?.is_active ?? true });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const save = async () => {
        setBusy(true); setError(null);
        try {
            const d = await gql(`mutation($id:ID,$i:JSON!){ saveBinderClass(id:$id, input:$i) }`,
                { id: initial?.id ?? null, i: { ...f, level_code: f.level_code || null, description: f.description.trim() || null, location_id: f.location_id || null } });
            onSaved(d.saveBinderClass);
        } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    return (
        <div className={cn(cardCls, 'p-4 space-y-3 border-primary/40')}>
            <div className="grid sm:grid-cols-3 gap-3">
                <Field label="Name *" className="sm:col-span-2"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} placeholder="Grade 2 Maple" /></Field>
                <Field label="Level"><Select value={f.level_code} onChange={(v) => setF({ ...f, level_code: v })} options={LEVELS} empty="— None —" /></Field>
                <Field label="School / site"><Select value={f.location_id} onChange={(v) => setF({ ...f, location_id: v })} options={locations} empty="— None —" /></Field>
                <Field label="Description" className="sm:col-span-2"><input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={inputCls} /></Field>
                {initial && <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} /> Running</label>}
            </div>
            <ErrorBanner message={error} />
            <div className="flex gap-2">
                <button onClick={save} disabled={busy || !f.name.trim()} className={btnPrimary}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Save</button>
                <button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button>
            </div>
            <p className="text-xs text-muted-foreground">Managers set up classes. Staff of a class may log its learners' observations and read their A³ scores.</p>
        </div>
    );
}

function ClassDetail({ id, onClose }: { id: string; onClose: () => void }) {
    const [c, setC] = useState<ClassFull | null>(null);
    const [editing, setEditing] = useState<'details' | 'people' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($id:ID!){ binderClass(id:$id) }`, { id }).then((d) => setC(d.binderClass)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [id]);
    if (!c) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    return (
        <section className="space-y-4">
            <button onClick={onClose} className="text-xs text-muted-foreground hover:text-foreground">← All classes</button>
            <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                    <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">{c.name} {!c.is_active && <StatusBadge value="inactive" />}</h2>
                    <p className="text-xs text-muted-foreground">{[c.level_code && optionLabel(LEVELS, c.level_code), c.description].filter(Boolean).join(' · ')}</p>
                    <p className="text-xs text-muted-foreground">Staff: {c.staff.map((s) => s.name).join(', ') || 'none yet'}</p>
                </div>
                {!editing && <div className="flex gap-1">
                    <button onClick={() => setEditing('details')} className={btnGhost}><Pencil className="w-3 h-3" /> Edit</button>
                    <button onClick={() => setEditing('people')} className={btnGhost}><Users className="w-3 h-3" /> Learners & staff</button>
                </div>}
            </div>
            {editing === 'details' && <ClassForm initial={c} onSaved={(x) => { setC(x); setEditing(null); }} onCancel={() => setEditing(null)} />}
            {editing === 'people' && <People cls={c} onSaved={(x) => { setC(x); setEditing(null); }} onCancel={() => setEditing(null)} />}
            <ErrorBanner message={error} />
            <ul aria-label="Learners" className={cn(cardCls, 'p-4 space-y-1')}>
                {c.learners.length === 0 && <p className="text-sm text-muted-foreground">No learners yet.</p>}
                {c.learners.map((s) => <li key={s.learner_id}><a href={`/binder/learners/${s.learner_id}`} className="text-sm text-primary hover:underline">{s.name}</a></li>)}
            </ul>
        </section>
    );
}

/** Managers pick the learners and the staff. */
function People({ cls, onSaved, onCancel }: { cls: ClassFull; onSaved: (c: ClassFull) => void; onCancel: () => void }) {
    const members = useMembers();
    const [learners, setLearners] = useState<Option[] | null>(null);
    const [picked, setPicked] = useState(cls.learners.map((s) => s.learner_id));
    const [staff, setStaff] = useState(cls.staff.map((s) => s.user_id));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`{ binderLearners(status:"active") }`).then((d) => setLearners(d.binderLearners.map((s: any): Option => [s.id, `${s.preferred_name || s.first_name} ${s.last_name}`]))).catch((e) => setError(e.message)); }, []);
    const toggle = (list: string[], set: (v: string[]) => void, v: string, on: boolean) => set(on ? [...list, v] : list.filter((x) => x !== v));
    const save = async () => {
        setBusy(true); setError(null);
        try {
            await gql(`mutation($id:ID!,$s:[ID!]!){ setBinderClassLearners(id:$id, learner_ids:$s) }`, { id: cls.id, s: picked });
            const d = await gql(`mutation($id:ID!,$u:[ID!]!){ setBinderClassStaff(id:$id, user_ids:$u) }`, { id: cls.id, u: staff });
            onSaved(d.setBinderClassStaff);
        } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    return (
        <div className={cn(cardCls, 'p-4 space-y-3 border-primary/40')}>
            <div className="grid sm:grid-cols-2 gap-4">
                <fieldset className="space-y-1 max-h-64 overflow-y-auto">
                    <legend className="text-xs text-muted-foreground mb-1">Learners</legend>
                    {!learners && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
                    {(learners ?? []).map(([sid, name]) => <label key={sid} className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={picked.includes(sid)} onChange={(e) => toggle(picked, setPicked, sid, e.target.checked)} /> {name}</label>)}
                </fieldset>
                <fieldset className="space-y-1 max-h-64 overflow-y-auto">
                    <legend className="text-xs text-muted-foreground mb-1">Staff</legend>
                    {members.map(([uid, name]) => <label key={uid} className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={staff.includes(uid)} onChange={(e) => toggle(staff, setStaff, uid, e.target.checked)} /> {name}</label>)}
                </fieldset>
            </div>
            <ErrorBanner message={error} />
            <div className="flex gap-2">
                <button onClick={save} disabled={busy} className={btnPrimary}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Save</button>
                <button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button>
            </div>
        </div>
    );
}
