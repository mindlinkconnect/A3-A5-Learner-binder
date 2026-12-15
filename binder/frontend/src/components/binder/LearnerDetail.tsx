// A learner's page (mockup #3): the A³ profile — the three scores for each quarter with their band, the average on
// each criterion, and the observation log behind them — plus the record and care team for managers.
// Scores and the log are open to the learner's teachers and care team only; administrators who aren't on the team
// still manage the record here and see totals on the Quarters page instead.
import { GuardiansTab } from './FamilyStaff';
import { EnrollmentTab, useEnrollment } from './Enrollment';
import { useEffect, useState } from 'react';
import { Loader2, Plus, Trash2, Lock, Pencil, Check, X, Flag } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, btnPrimary, btnGhost, ErrorBanner, StatusBadge } from '@tracker/ui/components/erp/_shared.tsx';
import { BAND_BG, BandPill, CARE_ROLES, DIMENSIONS, LEVELS, Field, ScoreRing, Select, cardCls, dayInput, fmtDay, keyLabel, optionLabel, useBinderRules, useMembers, type BinderRules } from './shared';
import { LEARNER_FORM, LearnerFields } from './Learners';
import { ObservationForm } from './Observations';
import { VoiceSection } from './Voice';
import { ApproachTab, MasteryTab } from './LearnerTabs';
import { CasaProgress } from './Casa';
import { PlanTab } from './Plan';
import { PortfolioTab } from './Portfolio';
import { criterionText } from './ClassNote';
import { ConcernForm } from './Concern';
import { GuidancePanel, HomeContextPanel } from './Guidance';
import { ProfileTab } from './Profile';
import { MlcatTab } from './Mlcat';

type Score = { score_pct: number; band: string; entries: number; criteria_avg: number[] | null } | null;
type Term = { id: string; label: string; theme: string | null; locked: boolean; entries: number; scores: Record<string, Score> };
type A3 = { rules: Pick<BinderRules, 'criteria' | 'bands' | 'scale_max' | 'academic_weights'>; version: number; terms: Term[] };
type Entry = { id: string; observed_on: string; subject: string | null; kind: string; observations: Record<string, string> | null; ratings: Record<string, number[]> | null; points: number | null; total: number | null; note: string | null; by: string; mine: boolean; quote: string | null; criterion: string | null };
type Learner = {
    id: string; first_name: string; last_name: string; preferred_name: string | null; learner_number: string | null;
    date_of_birth: string | null; level_code: string | null; grade_label: string | null; status: string; location_id: string | null; location_name: string | null;
    care_team: { user_id: string; name: string; role: string }[]; classes: { id: string; name: string }[];
};
/** What each dimension describes (mockup #3). */
const ABOUT: Record<string, string> = { aptitude: 'Where they are strong', attitude: 'How they approach learning' };
/** A fall of this many points since the last quarter is flagged for a closer look (same as the Today page). */
const DROP_POINTS = 10;
/** The mockup's learner tabs (#3, #78, #79, #80). Wellbeing here is the teacher's view: their own voice, never results. */
const TABS: [string, string][] = [['strengths', 'Strengths'], ['approach', 'Approach'], ['mastery', 'Mastery'], ['portfolio', 'Portfolio'], ['wellbeing', 'Wellbeing'], ['family', 'Family']];
/** ILC learners also have their individual plan (#12). */
const ILC_TABS: [string, string][] = [...TABS.slice(0, 3), ['plan', 'Plan'], ...TABS.slice(3)];
/** Casa has its own record (#30): progress by area and lesson stage, no A3 bands. */
const CASA_TABS: [string, string][] = [['strengths', 'Progress'], ['portfolio', 'Portfolio'], ['wellbeing', 'Wellbeing'], ['family', 'Family']];
/** Restricted tabs for Guidance (#81, #10): the server refuses them to anyone else. */
const GUIDANCE_TABS: [string, string][] = [['home', '🔒 Home'], ['profile', '🔒 Profile'], ['mlcat', '🔒 MLCAT']];

export function BinderLearnerDetail({ learnerId }: { learnerId: string }) {
    const [learner, setLearner] = useState<Learner | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState<'record' | 'team' | null>(null);
    const [concern, setConcern] = useState(false);
    // Guidance (the learner's counselor, a record owner) also gets the Home and Profile tabs; the server decides.
    const [guidance, setGuidance] = useState(false);
    // The school office (rank 80) also gets Enrollment (#101); the server decides.
    const enrollment = useEnrollment(learnerId);
    useEffect(() => { gql(`query($l:ID!){ binderWellbeing(learner_id:$l) }`, { l: learnerId }).then((d) => setGuidance(!!d.binderWellbeing?.counselor)).catch(() => {}); }, [learnerId]);
    const [tab, setTab] = useState<string>(() => (typeof window === 'undefined' ? 'strengths' : new URLSearchParams(window.location.search).get('tab') ?? 'strengths'));
    const pick = (k: string) => { setTab(k); window.history.replaceState(null, '', `?tab=${k}`); };
    const load = () => gql(`query($id:ID!){ binderLearner(id:$id) }`, { id: learnerId }).then((d) => setLearner(d.binderLearner)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [learnerId]);
    if (!learner) return <div className="p-6">{error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />}</div>;
    const name = `${learner.preferred_name || learner.first_name} ${learner.last_name}`;
    return (
        <div className="p-6 max-w-5xl space-y-4">
            <a href="/binder/learners" className="text-xs text-muted-foreground hover:text-foreground">← All learners</a>
            <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                    <h1 className="text-lg font-semibold text-foreground flex items-center gap-2">{name} <StatusBadge value={learner.status} /></h1>
                    <p className="text-xs text-muted-foreground">
                        {[learner.level_code && optionLabel(LEVELS, learner.level_code), learner.grade_label, learner.learner_number, learner.location_name,
                            learner.date_of_birth && `Born ${fmtDay(learner.date_of_birth)}`].filter(Boolean).join(' · ') || 'No details yet'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        Classes: {learner.classes.map((c) => c.name).join(', ') || 'none yet'} · Care team: {learner.care_team.map((m) => `${m.name} (${optionLabel(CARE_ROLES, m.role)})`).join(', ') || 'none yet'}
                    </p>
                </div>
                {!editing && <div className="flex gap-1">
                    <button onClick={() => setConcern(true)} className={cn(btnGhost, 'text-destructive')}><Flag className="w-3 h-3" /> Log a concern</button>
                    <button onClick={() => setEditing('record')} className={btnGhost}><Pencil className="w-3 h-3" /> Edit record</button>
                    <button onClick={() => setEditing('team')} className={btnGhost}><Plus className="w-3 h-3" /> Care team</button>
                </div>}
            </div>
            {editing === 'record' && <RecordForm learner={learner} onDone={() => { setEditing(null); load(); }} onCancel={() => setEditing(null)} />}
            {editing === 'team' && <TeamForm learner={learner} onDone={() => { setEditing(null); load(); }} onCancel={() => setEditing(null)} />}
            <div role="tablist" aria-label="Learner" className="flex gap-1 border-b border-border">
                {[...(learner.level_code === 'CASA' ? CASA_TABS : learner.level_code === 'ILC' ? ILC_TABS : TABS), ...(guidance ? GUIDANCE_TABS : []), ...(enrollment ? [['enrollment', 'Enrollment'] as [string, string]] : [])].map(([k, l]) => (
                    <button key={k} role="tab" aria-selected={tab === k} onClick={() => pick(k)}
                        className={cn('px-3 py-2 text-sm -mb-px border-b-2', tab === k ? 'border-primary text-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>{l}</button>
                ))}
            </div>
            {tab === 'strengths' && (learner.level_code === 'CASA' ? <CasaProgress learnerId={learnerId} /> : <A3Section learnerId={learnerId} />)}
            {tab === 'approach' && learner.level_code !== 'CASA' && <ApproachTab learnerId={learnerId} />}
            {tab === 'mastery' && learner.level_code !== 'CASA' && <MasteryTab learnerId={learnerId} />}
            {tab === 'plan' && <PlanTab learnerId={learnerId} />}
            {tab === 'portfolio' && <PortfolioTab learnerId={learnerId} />}
            {concern && <ConcernForm learnerId={learnerId} onClose={() => setConcern(false)} />}
            {tab === 'wellbeing' && <><GuidancePanel learnerId={learnerId} onConcern={() => setConcern(true)} /><VoiceSection learnerId={learnerId} /></>}
            {tab === 'family' && <GuardiansTab learnerId={learnerId} />}
            {tab === 'enrollment' && enrollment && <EnrollmentTab learnerId={learnerId} d={enrollment} />}
            {tab === 'home' && guidance && <HomeContextPanel learnerId={learnerId} />}
            {tab === 'profile' && guidance && <ProfileTab learnerId={learnerId} onConcern={() => setConcern(true)} />}
            {tab === 'mlcat' && guidance && <MlcatTab learnerId={learnerId} />}
        </div>
    );
}

/** Editing the record is the school office's work (rank 80 in the service). */
function RecordForm({ learner, onDone, onCancel }: { learner: Learner; onDone: () => void; onCancel: () => void }) {
    const [form, setForm] = useState({
        ...LEARNER_FORM, first_name: learner.first_name, last_name: learner.last_name, preferred_name: learner.preferred_name ?? '',
        learner_number: learner.learner_number ?? '', date_of_birth: dayInput(learner.date_of_birth), level_code: learner.level_code ?? '',
        grade_label: learner.grade_label ?? '', location_id: learner.location_id ?? '',
    });
    const [status, setStatus] = useState(learner.status);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const save = async () => {
        setBusy(true); setError(null);
        try {
            const { location_id, ...rest } = form;
            await gql(`mutation($id:ID,$i:JSON!){ saveBinderLearner(id:$id, input:$i) }`, { id: learner.id, i: { ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v.trim() || null])), location_id: location_id || null, status } });
            onDone();
        } catch (e: any) { setError(e.message); setBusy(false); }
    };
    return (
        <div className={cn(cardCls, 'p-4 space-y-3 border-primary/40')}>
            <LearnerFields form={form} set={(k, v) => setForm((f) => ({ ...f, [k]: v }))} />
            <Field label="Record" className="max-w-40"><Select value={status} onChange={setStatus} options={[['active', 'Active'], ['inactive', 'Inactive']]} /></Field>
            <ErrorBanner message={error} />
            <div className="flex gap-2">
                <button onClick={save} disabled={busy} className={btnPrimary}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Save</button>
                <button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button>
            </div>
        </div>
    );
}

/** Who supports this learner (rank 80 in the service). Observations and A³ open to these people and class staff only. */
function TeamForm({ learner, onDone, onCancel }: { learner: Learner; onDone: () => void; onCancel: () => void }) {
    const members = useMembers();
    const [rows, setRows] = useState(learner.care_team.map((m) => ({ user_id: m.user_id, role: m.role })));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const save = async () => {
        setBusy(true); setError(null);
        try {
            await gql(`mutation($l:ID!,$m:JSON!){ setBinderCareTeam(learner_id:$l, members:$m) }`, { l: learner.id, m: rows.filter((r) => r.user_id) });
            onDone();
        } catch (e: any) { setError(e.message); setBusy(false); }
    };
    const set = (i: number, patch: Partial<{ user_id: string; role: string }>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    return (
        <div className={cn(cardCls, 'p-4 space-y-3 border-primary/40')}>
            <h2 className="text-sm font-semibold text-foreground">Care team</h2>
            {rows.map((r, i) => (
                <div key={i} className="flex items-end gap-2 flex-wrap">
                    <Field label="Member" className="w-56"><Select value={r.user_id} onChange={(v) => set(i, { user_id: v })} options={members} empty="— Pick —" /></Field>
                    <Field label="Role" className="w-40"><Select value={r.role} onChange={(v) => set(i, { role: v })} options={CARE_ROLES} /></Field>
                    <button onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} aria-label={`Remove member ${i + 1}`} className={btnGhost}><Trash2 className="w-3 h-3" /></button>
                </div>
            ))}
            <button onClick={() => setRows((rs) => [...rs, { user_id: '', role: 'teacher' }])} className={btnGhost}><Plus className="w-3 h-3" /> Add member</button>
            <ErrorBanner message={error} />
            <div className="flex gap-2">
                <button onClick={save} disabled={busy} className={btnPrimary}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Save</button>
                <button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button>
            </div>
        </div>
    );
}

export function A3Section({ learnerId }: { learnerId: string }) {
    const { rules } = useBinderRules();
    const [data, setData] = useState<A3 | null>(null);
    const [log, setLog] = useState<Entry[]>([]);
    const [adding, setAdding] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [closed, setClosed] = useState(false);
    const load = () => gql(`query($s:ID!){ binderA3(learner_id:$s) binderObservations(learner_id:$s) }`, { s: learnerId })
        .then((d) => { setData(d.binderA3); setLog(d.binderObservations); })
        .catch((e) => (e.message === 'Learner not found' ? setClosed(true) : setError(e.message)));
    useEffect(() => { load(); }, [learnerId]);
    const remove = async (id: string) => {
        if (!confirm('Remove this entry? It stops counting toward the quarter.')) return;
        try { await gql(`mutation($i:ID!){ deleteBinderObservation(id:$i) }`, { i: id }); load(); } catch (e: any) { setError(e.message); }
    };
    if (closed) return <p className="text-sm text-muted-foreground">A³ scores and observations are open to this learner's teachers and care team. Administrators see totals per level on the Quarters page.</p>;
    if (!data) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    // The quarter to lead with: the latest one that has entries, else the latest.
    const current = [...data.terms].reverse().find((t) => t.entries > 0) ?? data.terms[data.terms.length - 1];
    const before = current ? data.terms.slice(0, data.terms.indexOf(current)).reverse().find((t) => DIMENSIONS.some(([d]) => t.scores[d])) : undefined;
    const drops = DIMENSIONS.map(([d, label]) => ({ d, label, from: before?.scores[d]?.score_pct, to: current?.scores[d]?.score_pct }))
        .filter((x): x is { d: string; label: string; from: number; to: number } => x.from != null && x.to != null && x.from - x.to >= DROP_POINTS);
    const w = data.rules.academic_weights;
    return (
        <div className="space-y-4">
            <ErrorBanner message={error} />
            {!current ? <p className="text-sm text-muted-foreground">No quarters are set up yet. An administrator adds them on the Quarters page; entries logged before then count once their quarter exists.</p> : (
                <section aria-label={`Scores for ${current.label}`} className={cn(cardCls, 'p-4 space-y-3')}>
                    <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 flex-wrap">
                        A³ · {current.label}{current.theme && <span className="text-muted-foreground font-normal">· {current.theme}</span>}
                        <span className="text-muted-foreground font-normal">· Rules v{data.version}</span>
                        {current.locked && <Lock className="w-3 h-3 text-muted-foreground" aria-label="Closed" />}
                    </h2>
                    <div className="grid md:grid-cols-3 gap-4">
                        {DIMENSIONS.map(([dim, label]) => {
                            const s = current.scores[dim];
                            const max = data.rules.criteria[dim].length * data.rules.scale_max;
                            const sum = s?.criteria_avg ? Math.round(s.criteria_avg.reduce((a, b) => a + b, 0) * 100) / 100 : null;
                            return (
                                <div key={dim} className="rounded-lg border border-border p-3 space-y-2">
                                    <div className="flex items-center gap-3">
                                        <ScoreRing pct={s?.score_pct ?? null} band={s?.band} label={label} />
                                        <div className="flex-1 min-w-0">
                                            <b className="block text-sm text-foreground">{label}</b>
                                            <span className="block text-xs text-muted-foreground">
                                                {dim === 'academic' ? `${Math.round(w.formative * 100)}% formative · ${Math.round(w.summative * 100)}% summative` : ABOUT[dim]}
                                                {sum != null && dim !== 'academic' && ` · ${sum}/${max}`}
                                            </span>
                                        </div>
                                        {s ? <BandPill band={s.band} /> : <span className="text-xs text-muted-foreground">No entries yet</span>}
                                    </div>
                                    {s && <p className="text-xs text-muted-foreground">{s.score_pct}% · from {s.entries} entr{s.entries === 1 ? 'y' : 'ies'}</p>}
                                    {s?.criteria_avg && (
                                        <ul className="text-xs text-muted-foreground space-y-0.5">
                                            {data.rules.criteria[dim].map((c, i) => <li key={c} className="flex justify-between gap-2"><span>{c}</span><span className="tabular-nums">{s.criteria_avg![i]} / {data.rules.scale_max}</span></li>)}
                                        </ul>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                    {drops.map((x) => (
                        <p key={x.d} className="flex items-center gap-2 text-xs text-destructive"><Flag className="w-3.5 h-3.5 shrink-0" /> {x.label} fell {Math.round(x.from)} → {Math.round(x.to)} since {before!.label}. Worth a closer look with the counselor.</p>
                    ))}
                    <p className="text-xs text-muted-foreground">Proficient from {data.rules.bands.proficient_min_pct}%, Approaching from {data.rules.bands.approaching_min_pct}%. Scores describe learning this quarter. They never assign a profile; trained staff do, and learners never see them.</p>
                </section>
            )}
            {data.terms.length > 1 && <Trend terms={data.terms} initial={drops[0]?.d} />}
            {!adding && <button onClick={() => setAdding(true)} className={btnGhost}><Plus className="w-3 h-3" /> Log observation</button>}
            {adding && rules && <ObservationForm learnerId={learnerId} name="New observation" rules={rules} onSaved={() => { setAdding(false); load(); }} />}
            <section aria-label="Observation log" className={cn(cardCls, 'p-4 space-y-2')}>
                <h2 className="text-sm font-semibold text-foreground">Observation log</h2>
                {log.length === 0 ? <p className="text-sm text-muted-foreground">Nothing logged yet.</p> : log.map((e) => (
                    <article key={e.id} className="border-t border-border pt-2 text-sm">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-foreground">{fmtDay(e.observed_on)}{e.subject && ` · ${e.subject}`} · {keyLabel(e.kind)}<span className="text-muted-foreground"> · {e.by}</span></span>
                            {e.mine && <button onClick={() => remove(e.id)} aria-label="Remove entry" className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>}
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {[...Object.entries(e.observations ?? {}).map(([k, v]) => `${keyLabel(k)}: ${v}`),
                                ...Object.entries(e.ratings ?? {}).map(([d, r]) => `${keyLabel(d)} ${r.join(', ')}`),
                                ...(e.total ? [`Quiz ${e.points} / ${e.total}`] : [])].join(' · ')}
                        </p>
                        {e.note && <p className="text-foreground whitespace-pre-wrap">{e.note}</p>}
                        {(e.criterion || e.quote) && <p className="text-xs text-muted-foreground">{e.criterion && `${criterionText(e.criterion)} · `}{e.quote && `From a class note: “${e.quote}”`}</p>}
                    </article>
                ))}
            </section>
        </div>
    );
}

function Trend({ terms, initial }: { terms: Term[]; initial?: string }) {
    const [dim, setDim] = useState(initial ?? 'attitude');
    return (
        <section aria-label="Trend" className={cn(cardCls, 'p-4 space-y-3')}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-foreground">{optionLabel(DIMENSIONS, dim)} trend</h2>
                <div className="flex gap-1" role="group" aria-label="Dimension">
                    {DIMENSIONS.map(([d, l]) => (
                        <button key={d} type="button" aria-pressed={dim === d} onClick={() => setDim(d)}
                            className={cn('px-2.5 py-1 text-xs rounded-md border', dim === d ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-foreground hover:bg-muted')}>{l}</button>
                    ))}
                </div>
            </div>
            <div className="flex items-end gap-3 h-36">
                {terms.map((t) => {
                    const s = t.scores[dim];
                    return (
                        <div key={t.id} className="flex-1 h-full flex flex-col justify-end items-center gap-1 text-xs">
                            <span className="font-semibold text-foreground tabular-nums">{s ? Math.round(s.score_pct) : ''}</span>
                            <div className={cn('w-full max-w-16 rounded-t-md', s ? BAND_BG[s.band] : 'bg-muted')} style={{ height: s ? `${Math.max(s.score_pct, 4)}%` : '4px' }} title={s ? `${t.label}: ${s.score_pct}%` : `${t.label}: no entries`} />
                            <span className="text-muted-foreground truncate max-w-full">{t.label.split(' ').pop()}</span>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
