// The learner's own voice on their page (backend binder/voice.ts): Kid mode check-ins (#6), weekly goals (#112) and
// stars from classmates (#113). Evidence for attitude and collaboration, never a score or a label. Open to the
// learner's teachers and care team; anyone else sees nothing here.
import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnGhost, ErrorBanner } from '@tracker/ui/components/erp/_shared.tsx';
import { cardCls, fmtDay } from './shared';
import { MOODS, LEARNING, FEELINGS, NEXT_STEPS, PRAISE } from './KidMode';

type VoiceData = {
    checkins: { id: string; mood: string; learning: string | null; wants_talk: boolean; handled_by: string | null; handled_at: string | null; created_at: string }[];
    goals: { id: string; week_of: string; goal: string; feeling: string | null; next_step: string | null }[];
    stars: Record<string, number>;
};
const pick = (list: [string, string, string][], k: string | null) => list.find(([v]) => v === k);
const thisMonday = () => { const d = new Date(); const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); return new Date(+x - ((x.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); };

export function VoiceSection({ learnerId }: { learnerId: string }) {
    const [d, setD] = useState<VoiceData | null>(null);
    const [hidden, setHidden] = useState(false);
    const [goal, setGoal] = useState('');
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($l:ID!){ binderVoice(learner_id:$l) }`, { l: learnerId })
        .then((r) => { setD(r.binderVoice); const g = r.binderVoice.goals.find((x: any) => x.week_of.slice(0, 10) === thisMonday()); setGoal(g?.goal ?? ''); })
        .catch((e) => (e.message === 'Learner not found' ? setHidden(true) : setError(e.message)));
    useEffect(() => { load(); }, [learnerId]);
    if (hidden || !d) return error ? <ErrorBanner message={error} /> : null;
    const saveGoal = async () => {
        try { await gql(`mutation($l:ID!,$g:String!){ setBinderGoal(learner_id:$l, goal:$g) }`, { l: learnerId, g: goal }); setError(null); load(); } catch (e: any) { setError(e.message); }
    };
    const current = d.goals.find((g) => g.week_of.slice(0, 10) === thisMonday());
    const totalStars = Object.values(d.stars).reduce((a, b) => a + b, 0);
    return (
        <section aria-label="Their own voice" className={cn(cardCls, 'p-4 space-y-4')}>
            <div>
                <h2 className="text-sm font-semibold text-foreground">Their own voice</h2>
                <p className="text-xs text-muted-foreground">From Kid mode on the class tablet. Evidence for attitude and collaboration, never a score or a label.</p>
            </div>
            <ErrorBanner message={error} />
            <div className="grid md:grid-cols-3 gap-4">
                <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-foreground">How they've felt · last 8 weeks</h3>
                    {d.checkins.length === 0 ? <p className="text-xs text-muted-foreground">No check-ins yet.</p> : (
                        <>
                            <p className="flex flex-wrap gap-1 text-2xl leading-none" aria-label={`${d.checkins.length} check-ins`}>
                                {[...d.checkins].reverse().map((c) => <span key={c.id} title={`${new Date(c.created_at).toLocaleDateString()}: ${pick(MOODS, c.mood)?.[2]}${c.learning ? `, learning ${pick(LEARNING, c.learning)?.[2].toLowerCase()}` : ''}`}>{pick(MOODS, c.mood)?.[1]}</span>)}
                            </p>
                            <ul className="text-xs text-muted-foreground space-y-0.5">
                                {d.checkins.filter((c) => c.wants_talk).slice(0, 3).map((c) => (
                                    <li key={c.id}>🙋 Asked to talk · {new Date(c.created_at).toLocaleDateString()} · {c.handled_at ? `talked with ${c.handled_by ?? 'staff'}` : <span className="text-warning">not answered yet</span>}</li>
                                ))}
                            </ul>
                        </>
                    )}
                </div>
                <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-foreground">Goal this week</h3>
                    <div className="flex gap-2">
                        <input aria-label="Goal this week" value={goal} maxLength={200} onChange={(e) => setGoal(e.target.value)} placeholder="Set it with them, in their words" className={inputCls} />
                        {goal.trim() && goal !== (current?.goal ?? '') && <button onClick={saveGoal} className={btnGhost}><Check className="w-3 h-3" /> Save</button>}
                    </div>
                    <ul className="text-xs text-muted-foreground space-y-0.5">
                        {d.goals.map((g) => (
                            <li key={g.id}>{fmtDay(g.week_of)}: {g.goal}{g.feeling ? ` · ${pick(FEELINGS, g.feeling)?.[1]} ${pick(FEELINGS, g.feeling)?.[2]}, next: ${pick(NEXT_STEPS, g.next_step)?.[2]}` : ' · not rated yet'}</li>
                        ))}
                    </ul>
                </div>
                <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-foreground">Stars from classmates · last 8 weeks</h3>
                    {totalStars === 0 ? <p className="text-xs text-muted-foreground">None yet.</p> : (
                        <ul className="text-sm text-foreground space-y-0.5">
                            {PRAISE.filter(([k]) => d.stars[k]).map(([k, e, l]) => <li key={k}>{e} {l} <span className="text-muted-foreground">× {d.stars[k]}</span></li>)}
                        </ul>
                    )}
                </div>
            </div>
        </section>
    );
}
