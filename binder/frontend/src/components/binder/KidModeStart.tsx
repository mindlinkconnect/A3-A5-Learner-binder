// /binder/kid (backend binder/voice.ts): a class teacher sets this week's goals (#112) and starts Kid mode on this
// tablet (#41). Starting signs the staff account out of this device, so the tablet then holds only the Kid mode token:
// children can't reach any staff screen. Leaving Kid mode needs the PIN set here.
import { useEffect, useState } from 'react';
import { Smile, Loader2, Play, Square, Check } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, Select, cardCls } from './shared';
import { KID_TOKEN_KEY, FEELINGS, NEXT_STEPS } from './KidMode';
import { clearAuthCookie } from '@tracker/ui/lib/auth-cookie.ts';
import { useAuthStore } from '@tracker/ui/store/useAuthStore.ts';

type ClassRow = { id: string; name: string; is_active: boolean };
type GoalRow = { learner_id: string; name: string; goal: string | null; feeling: string | null; next_step: string | null };
const label = (list: [string, string, string][], k: string | null) => { const x = list.find(([v]) => v === k); return x ? `${x[1]} ${x[2]}` : null; };

export function BinderKidModeStart() {
    const [classes, setClasses] = useState<ClassRow[] | null>(null);
    const [classId, setClassId] = useState('');
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        gql(`{ binderClasses }`).then((d) => {
            const mine = (d.binderClasses as ClassRow[]).filter((c) => c.is_active);
            setClasses(mine);
            if (mine.length === 1) setClassId(mine[0].id);
        }).catch((e) => setError(e.message));
    }, []);
    return (
        <div className="p-6 max-w-4xl space-y-4">
            <PageHeader icon={<Smile className="w-5 h-5 text-primary" />} title="Kid mode" subtitle="Learners check in, rate their weekly goal and tell how their group worked, on the class tablet. They never see scores" />
            <ErrorBanner message={error} />
            {!classes ? (!error && <Loader2 className="w-5 h-5 animate-spin text-primary" />) : classes.length === 0 ? (
                <p className="text-sm text-muted-foreground">You aren't on the staff of a class. Kid mode is opened by a class's teacher on the class tablet.</p>
            ) : (
                <>
                    <Field label="Class" className="max-w-xs"><Select value={classId} onChange={setClassId} options={classes.map((c) => [c.id, c.name] as const)} empty="— Pick a class —" /></Field>
                    {classId && <><Goals classId={classId} /><Start classId={classId} name={classes.find((c) => c.id === classId)?.name ?? ''} /></>}
                </>
            )}
        </div>
    );
}

/** This week's goal for each learner, set with them in kid words, and how they said it went. */
function Goals({ classId }: { classId: string }) {
    const [rows, setRows] = useState<GoalRow[] | null>(null);
    const [draft, setDraft] = useState<Record<string, string>>({});
    const [saved, setSaved] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($c:ID!){ binderWeekGoals(class_id:$c) }`, { c: classId }).then((d) => setRows(d.binderWeekGoals)).catch((e) => setError(e.message));
    useEffect(() => { setRows(null); setDraft({}); load(); }, [classId]);
    const save = async (r: GoalRow) => {
        try {
            await gql(`mutation($l:ID!,$g:String!){ setBinderGoal(learner_id:$l, goal:$g) }`, { l: r.learner_id, g: draft[r.learner_id] ?? r.goal ?? '' });
            setSaved(r.learner_id); setDraft(({ [r.learner_id]: _, ...rest }) => rest); load();
        } catch (e: any) { setError(e.message); }
    };
    if (!rows) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    return (
        <section aria-label="Goals this week" className={cn(cardCls, 'p-4 space-y-2')}>
            <h2 className="text-sm font-semibold text-foreground">Goals this week</h2>
            <p className="text-xs text-muted-foreground">Set each goal with the learner, in their words ("I will read one page by myself"). They rate it in Kid mode; it counts as their own voice, not a score.</p>
            <ErrorBanner message={error} />
            {rows.length === 0 && <p className="text-sm text-muted-foreground">This class has no learners yet.</p>}
            <ul>
                {rows.map((r) => {
                    const value = draft[r.learner_id] ?? r.goal ?? '';
                    return (
                        <li key={r.learner_id} className="flex items-center gap-3 py-2 border-t border-border first:border-t-0 flex-wrap">
                            <span className="w-40 text-sm font-medium text-foreground">{r.name}</span>
                            <input aria-label={`Goal for ${r.name}`} value={value} maxLength={200} placeholder="No goal yet" onChange={(e) => setDraft({ ...draft, [r.learner_id]: e.target.value })} className={cn(inputCls, 'flex-1 min-w-48')} />
                            {draft[r.learner_id] !== undefined && value.trim() && <button onClick={() => save(r)} className={btnGhost}><Check className="w-3 h-3" /> Save</button>}
                            {saved === r.learner_id && draft[r.learner_id] === undefined && <span className="text-xs text-success">Saved</span>}
                            {r.feeling && <span className="text-xs text-muted-foreground">They said: {label(FEELINGS, r.feeling)} · next: {label(NEXT_STEPS, r.next_step)}</span>}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

/** Start Kid mode on this device, or end it on every tablet of the class (e.g. a forgotten PIN). */
function Start({ classId, name }: { classId: string; name: string }) {
    const [pin, setPin] = useState('');
    const [again, setAgain] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const start = async () => {
        if (!/^\d{4,6}$/.test(pin)) return setError('The PIN must be 4 to 6 digits');
        if (pin !== again) return setError("The two PINs don't match");
        if (!confirm(`Start Kid mode for ${name} on this device? You'll be signed out here; sign in again after leaving Kid mode with your PIN.`)) return;
        setBusy(true); setError(null);
        try {
            const d = await gql(`mutation($c:ID!,$p:String!){ startBinderKidMode(class_id:$c, pin:$p) }`, { c: classId, p: pin });
            try { localStorage.setItem(KID_TOKEN_KEY, d.startBinderKidMode.token); } catch { throw new Error('This browser blocks storage, so Kid mode cannot run here'); }
            // The staff account leaves this device (server session, cookie and stored token): a child can reach nothing but Kid mode.
            await gql(`mutation { logout }`).catch(() => {});
            await clearAuthCookie();
            useAuthStore.getState().logout();
            window.location.href = '/kid';
        } catch (e: any) { setError(e.message); setBusy(false); }
    };
    const endAll = async () => {
        if (!confirm(`End Kid mode on every tablet of ${name}?`)) return;
        try { const d = await gql(`mutation($c:ID!){ endBinderKidModes(class_id:$c) }`, { c: classId }); setNote(`Ended on ${d.endBinderKidModes} tablet${d.endBinderKidModes === 1 ? '' : 's'}.`); } catch (e: any) { setError(e.message); }
    };
    return (
        <section aria-label="Start Kid mode" className={cn(cardCls, 'p-4 space-y-3')}>
            <h2 className="text-sm font-semibold text-foreground">Start Kid mode on this tablet</h2>
            <p className="text-xs text-muted-foreground">Learners see only first names and last initials of {name}. Nothing they enter is shown back as a score. A "talk to a grown-up" goes privately to their counselor, or to you if they have none. The tablet returns to the names after a minute idle.</p>
            <div className="grid grid-cols-2 gap-3 max-w-sm">
                <Field label="PIN to leave (4–6 digits)"><input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} className={inputCls} /></Field>
                <Field label="PIN again"><input type="password" inputMode="numeric" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value.replace(/\D/g, '').slice(0, 6))} className={inputCls} /></Field>
            </div>
            <ErrorBanner message={error} />
            {note && <p className="text-xs text-success">{note}</p>}
            <div className="flex gap-2 flex-wrap">
                <button onClick={start} disabled={busy} className={btnPrimary}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />} Start Kid mode</button>
                <button onClick={endAll} className={btnGhost}><Square className="w-3 h-3" /> End Kid mode on all of this class's tablets</button>
            </div>
        </section>
    );
}
