// An ILC learner's individual plan (mockup #12; backend binder/plan.ts). Goals per strand, each measured against
// itself by dated checks. Where a goal stands comes from a rule (mastered, on track, needs attention, no data), not AI.
// Never compared with General Education.
import { useEffect, useState } from 'react';
import { Loader2, Plus, Check, X, Pencil, Trash2, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, StatusBadge } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, Select, cardCls, dayInput, fmtDay, type Option } from './shared';

type Goal = {
    id: string; title: string; strand: string | null; status: string; baseline: number | null; target: number; mastery_consecutive: number;
    standing: string; last_checked_on: string | null;
    progress: { latest: number | null; average: number | null; trend: 'up' | 'down' | 'flat' | null; met_streak: number; mastered: boolean; count: number };
    checks: { id: string; checked_on: string; value: number; note: string | null; by: string; mine: boolean }[];
};
type Plan = { id: string; title: string; starts_on: string; ends_on: string | null; status: string; goals: Goal[] };
const STANDING: Record<string, [string, string]> = {
    mastered: ['Mastered', 'bg-success/15 text-success'], on_track: ['On track', 'bg-primary/10 text-primary'],
    needs_attention: ['Needs attention', 'bg-warning/15 text-warning'], no_data: ['No data', 'bg-muted text-muted-foreground'],
    met: ['Met', 'bg-success/15 text-success'], discontinued: ['Discontinued', 'bg-muted text-muted-foreground'],
};
const PLAN_STATUSES: Option[] = [['active', 'Active'], ['draft', 'Draft'], ['ended', 'Ended']];
const GOAL_STATUSES: Option[] = [['active', 'Active'], ['met', 'Met'], ['discontinued', 'Discontinued']];
const today = () => { const d = new Date(); return new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

export function PlanTab({ learnerId }: { learnerId: string }) {
    const [d, setD] = useState<{ ilc: boolean; plans: Plan[] } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [closed, setClosed] = useState(false);
    const [newPlan, setNewPlan] = useState(false);
    const load = () => gql(`query($l:ID!){ binderPlans(learner_id:$l) }`, { l: learnerId }).then((r) => setD(r.binderPlans)).catch((e) => (e.message === 'Learner not found' ? setClosed(true) : setError(e.message)));
    useEffect(() => { load(); }, [learnerId]);
    if (closed) return <p className="text-sm text-muted-foreground">Open to this learner's teachers and care team.</p>;
    if (!d) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    if (!d.ilc && !d.plans.length) return <p className="text-sm text-muted-foreground">Individual plans are for ILC learners.</p>;
    const active = d.plans.filter((p) => p.status !== 'ended'), ended = d.plans.filter((p) => p.status === 'ended');
    return (
        <div className="space-y-4">
            <ErrorBanner message={error} />
            <p className="text-xs text-muted-foreground">Measured against their own plan only. Never compared with General Education averages.</p>
            {active.length === 0 && !newPlan && <p className="text-sm text-muted-foreground">No active plan.</p>}
            {!newPlan && !active.some((p) => p.status === 'active') && <button onClick={() => setNewPlan(true)} className={btnPrimary}><Plus className="w-3 h-3" /> New plan</button>}
            {newPlan && <PlanForm learnerId={learnerId} onDone={() => { setNewPlan(false); load(); }} onCancel={() => setNewPlan(false)} />}
            {active.map((p) => <PlanCard key={p.id} learnerId={learnerId} plan={p} onChange={load} />)}
            {ended.length > 0 && (
                <details className={cn(cardCls, 'p-4')}>
                    <summary className="text-sm font-semibold text-foreground cursor-pointer">Earlier plans · {ended.length}</summary>
                    <div className="space-y-4 mt-3">{ended.map((p) => <PlanCard key={p.id} learnerId={learnerId} plan={p} onChange={load} />)}</div>
                </details>
            )}
        </div>
    );
}

function PlanForm({ learnerId, plan, onDone, onCancel }: { learnerId: string; plan?: Plan; onDone: () => void; onCancel: () => void }) {
    const [f, setF] = useState({ title: plan?.title ?? '', starts_on: plan ? dayInput(plan.starts_on) : today(), ends_on: dayInput(plan?.ends_on), status: plan?.status ?? 'active' });
    const [error, setError] = useState<string | null>(null);
    const save = async () => {
        try { await gql(`mutation($l:ID!,$id:ID,$i:JSON!){ saveBinderPlan(learner_id:$l, id:$id, input:$i) }`, { l: learnerId, id: plan?.id ?? null, i: { ...f, ends_on: f.ends_on || null } }); onDone(); } catch (e: any) { setError(e.message); }
    };
    return (
        <div className={cn(cardCls, 'p-4 space-y-3 border-primary/40')}>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Field label="Plan *" className="col-span-2"><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Individual plan 2026-2027" className={inputCls} /></Field>
                <Field label="Starts *"><input type="date" value={f.starts_on} onChange={(e) => setF({ ...f, starts_on: e.target.value })} className={inputCls} /></Field>
                <Field label="Ends"><input type="date" value={f.ends_on} onChange={(e) => setF({ ...f, ends_on: e.target.value })} className={inputCls} /></Field>
                <Field label="Status"><Select value={f.status} onChange={(v) => setF({ ...f, status: v })} options={PLAN_STATUSES} /></Field>
            </div>
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={save} className={btnPrimary}><Check className="w-3 h-3" /> Save</button><button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button></div>
        </div>
    );
}

function PlanCard({ learnerId, plan, onChange }: { learnerId: string; plan: Plan; onChange: () => void }) {
    const [editing, setEditing] = useState(false);
    const [adding, setAdding] = useState(false);
    return (
        <section aria-label={plan.title} className={cn(cardCls, 'p-4 space-y-3')}>
            <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                    <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">{plan.title} <StatusBadge value={plan.status} /></h2>
                    <p className="text-xs text-muted-foreground">{fmtDay(plan.starts_on)}{plan.ends_on ? ` to ${fmtDay(plan.ends_on)}` : ''} · own pace</p>
                </div>
                {!editing && <button onClick={() => setEditing(true)} className={btnGhost}><Pencil className="w-3 h-3" /> Edit plan</button>}
            </div>
            {editing && <PlanForm learnerId={learnerId} plan={plan} onDone={() => { setEditing(false); onChange(); }} onCancel={() => setEditing(false)} />}
            {plan.goals.length === 0 && <p className="text-sm text-muted-foreground">No goals yet.</p>}
            <div className="space-y-3">{plan.goals.map((g) => <GoalCard key={g.id} planId={plan.id} goal={g} onChange={onChange} />)}</div>
            {!adding ? <button onClick={() => setAdding(true)} className={btnGhost}><Plus className="w-3 h-3" /> Add goal</button>
                : <GoalForm planId={plan.id} onDone={() => { setAdding(false); onChange(); }} onCancel={() => setAdding(false)} />}
        </section>
    );
}

function GoalForm({ planId, goal, onDone, onCancel }: { planId: string; goal?: Goal; onDone: () => void; onCancel: () => void }) {
    const [f, setF] = useState({ title: goal?.title ?? '', strand: goal?.strand ?? '', baseline: goal?.baseline?.toString() ?? '', target: goal?.target?.toString() ?? '', mastery_consecutive: String(goal?.mastery_consecutive ?? 3), status: goal?.status ?? 'active' });
    const [error, setError] = useState<string | null>(null);
    const save = async () => {
        try {
            await gql(`mutation($p:ID!,$id:ID,$i:JSON!){ saveBinderPlanGoal(plan_id:$p, id:$id, input:$i) }`, { p: planId, id: goal?.id ?? null, i: { ...f, baseline: f.baseline === '' ? null : Number(f.baseline), target: f.target === '' ? null : Number(f.target), mastery_consecutive: Number(f.mastery_consecutive) } });
            onDone();
        } catch (e: any) { setError(e.message); }
    };
    return (
        <div className="rounded-lg border border-primary/40 p-3 space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                <Field label="Goal *" className="col-span-2"><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Reads CVC words" className={inputCls} /></Field>
                <Field label="Strand"><input value={f.strand} onChange={(e) => setF({ ...f, strand: e.target.value })} placeholder="Literacy" className={inputCls} /></Field>
                <Field label="Baseline %"><input type="number" min="0" max="100" value={f.baseline} onChange={(e) => setF({ ...f, baseline: e.target.value })} className={inputCls} /></Field>
                <Field label="Target % *"><input type="number" min="0" max="100" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} className={inputCls} /></Field>
                <Field label="Mastered after"><Select value={f.mastery_consecutive} onChange={(v) => setF({ ...f, mastery_consecutive: v })} options={[1, 2, 3, 4, 5].map((n) => [String(n), `${n} in a row`] as const)} /></Field>
                {goal && <Field label="Status"><Select value={f.status} onChange={(v) => setF({ ...f, status: v })} options={GOAL_STATUSES} /></Field>}
            </div>
            <p className="text-xs text-muted-foreground">A target below the baseline means lower is better (for example, fewer meltdowns).</p>
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={save} className={btnPrimary}><Check className="w-3 h-3" /> Save goal</button><button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button></div>
        </div>
    );
}

function GoalCard({ planId, goal: g, onChange }: { planId: string; goal: Goal; onChange: () => void }) {
    const [editing, setEditing] = useState(false);
    const [value, setValue] = useState('');
    const [on, setOn] = useState(today);
    const [error, setError] = useState<string | null>(null);
    const [label, tone] = STANDING[g.standing] ?? [g.standing, 'bg-muted text-muted-foreground'];
    const p = g.progress;
    const record = async () => {
        try { await gql(`mutation($g:ID!,$i:JSON!){ recordBinderPlanCheck(goal_id:$g, input:$i) }`, { g: g.id, i: { value: Number(value), checked_on: on } }); setValue(''); setError(null); onChange(); } catch (e: any) { setError(e.message); }
    };
    const remove = async (id: string) => {
        if (!confirm('Remove this check?')) return;
        try { await gql(`mutation($id:ID!){ deleteBinderPlanCheck(id:$id) }`, { id }); onChange(); } catch (e: any) { setError(e.message); }
    };
    if (editing) return <GoalForm planId={planId} goal={g} onDone={() => { setEditing(false); onChange(); }} onCancel={() => setEditing(false)} />;
    const Trend = p.trend === 'up' ? TrendingUp : p.trend === 'down' ? TrendingDown : Minus;
    return (
        <article aria-label={g.title} className="rounded-lg border border-border p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
                <div>
                    <b className="block text-sm text-foreground">{g.title}</b>
                    <span className="text-xs text-muted-foreground">{[g.strand, g.baseline != null ? `baseline ${g.baseline}% → target ${g.target}%` : `target ${g.target}%`].filter(Boolean).join(' · ')}</span>
                </div>
                <span className="flex items-center gap-2">
                    <span className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-full', tone)}>{label}</span>
                    <button onClick={() => setEditing(true)} aria-label={`Edit ${g.title}`} className="text-muted-foreground hover:text-foreground"><Pencil className="w-3.5 h-3.5" /></button>
                </span>
            </div>
            <div className="relative h-2.5 rounded-full bg-muted" role="img" aria-label={`Latest ${p.latest ?? 'none'} percent, target ${g.target} percent`}>
                <div className="h-full rounded-full bg-primary" style={{ width: `${p.latest ?? 0}%` }} />
                <span className="absolute -top-1 h-4.5 w-0.5 bg-foreground" style={{ left: `${g.target}%` }} title={`Target ${g.target}%`} />
            </div>
            <p className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap">
                {p.count ? <>Latest {p.latest}% · average {p.average}% <Trend className="w-3 h-3" aria-label={`Trend ${p.trend ?? 'none'}`} /> · </> : null}
                {g.mastery_consecutive} check{g.mastery_consecutive === 1 ? '' : 's'} in a row at {g.target}% = mastered{p.met_streak > 0 && !p.mastered && ` (${p.met_streak} so far)`}
                {g.last_checked_on && ` · last checked ${fmtDay(g.last_checked_on)}`}
            </p>
            {g.checks.length > 0 && (
                <div className="flex items-end gap-1 h-10" aria-hidden="true">
                    {g.checks.slice(-16).map((c) => <div key={c.id} title={`${fmtDay(c.checked_on)}: ${c.value}%`} className={cn('flex-1 max-w-4 rounded-t', c.value >= g.target === (g.baseline == null || g.target >= g.baseline) ? 'bg-success' : 'bg-primary/60')} style={{ height: `${Math.max(c.value, 3)}%` }} />)}
                </div>
            )}
            {g.status === 'active' && (
                <div className="flex items-end gap-2 flex-wrap">
                    <Field label="Score %" className="w-24"><input type="number" min="0" max="100" value={value} onChange={(e) => setValue(e.target.value)} className={inputCls} /></Field>
                    <Field label="Date" className="w-40"><input type="date" value={on} max={today()} onChange={(e) => setOn(e.target.value)} className={inputCls} /></Field>
                    <button onClick={record} disabled={value === ''} className={btnGhost}><Plus className="w-3 h-3" /> Record check</button>
                </div>
            )}
            <ErrorBanner message={error} />
            {g.checks.length > 0 && (
                <details>
                    <summary className="text-xs text-muted-foreground cursor-pointer">{g.checks.length} check{g.checks.length === 1 ? '' : 's'}</summary>
                    <ul className="mt-1 text-xs text-muted-foreground space-y-0.5">
                        {[...g.checks].reverse().map((c) => (
                            <li key={c.id} className="flex items-center gap-2">{fmtDay(c.checked_on)}: {c.value}% · {c.by}{c.note && ` · ${c.note}`}
                                {c.mine && <button onClick={() => remove(c.id)} aria-label="Remove check" className="hover:text-destructive"><Trash2 className="w-3 h-3" /></button>}</li>
                        ))}
                    </ul>
                </details>
            )}
        </article>
    );
}
