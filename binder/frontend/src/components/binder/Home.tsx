// /binder (backend binder/progress.ts home): the teacher's day from the mockup (#1): the quarter's theme and week,
// one tap to log, who in each class is logged today, and who needs a closer look (#24). Managers also see the
// school's counts for the quarter (#5): per level and band, never a learner's own scores.
import { useEffect, useState } from 'react';
import { Loader2, Plus, Check, AlertTriangle, ArrowDown, Clock, Hand, Flag, ShieldAlert } from 'lucide-react';
import { ConcernForm } from './Concern';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, btnGhost, ErrorBanner } from '@tracker/ui/components/erp/_shared.tsx';
import { BANDS, BAND_BG, DIMENSIONS, LEVELS, cardCls, initials, optionLabel } from './shared';

type Reason = { kind: 'gap'; days: number | null } | { kind: 'drop'; dimension: string; from: number; to: number } | { kind: 'feelings'; count: number } | { kind: 'plan'; goals: string[] };
type Summary = { label: string; rule_set_version: number; casa: { learners: number; work_cycles: number }; levels: { level: string | null; learners: number; with_scores: number; bands: Record<string, Record<string, number>> }[]; classes_missing: { class_id: string; name: string; missing: number }[] };
type HomeData = {
    first_name: string | null;
    term: { id: string; label: string; theme: string | null; locked: boolean; week: number; weeks: number; prev_label: string | null } | null;
    classes: { id: string; name: string; learners: { learner_id: string; name: string; logged: { subject: string | null; at: string } | null }[] }[];
    attention: { learner_id: string; name: string; reasons: Reason[] }[];
    overview: { summary: Summary; coverage: { logged: number; total: number }; safeguarding?: { open_records: number; open_flags: number; concerns_30d: number; unreviewed_emergency_access: number } } | null;
    talk: { id: string; learner_id: string; name: string; mood: string; at: string }[];
};
const MOOD_FACE: Record<string, string> = { happy: '😀', okay: '🙂', worried: '😟', sad: '😢', angry: '😠', tired: '😴' };

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const Avatar = ({ name }: { name: string }) => <span className="w-8 h-8 rounded-full bg-primary/10 text-primary text-xs font-semibold grid place-items-center shrink-0" aria-hidden="true">{initials(name)}</span>;

type Hit = { kind: 'learner' | 'evidence' | 'lesson' | 'standard'; id: string; title: string; detail: string; link: string };
const HIT_GROUPS = [['learner', 'Learners'], ['evidence', 'Evidence'], ['lesson', 'Lessons'], ['standard', 'Standards']] as const;
/** #38 Search learners, evidence, lessons and standards: the server returns only what this account may open. */
function Search() {
    const [q, setQ] = useState('');
    const [hits, setHits] = useState<Hit[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        const term = q.trim();
        if (term.length < 2) { setHits(null); return; }
        let live = true;
        // Waits for a pause in typing so each letter isn't a request.
        const t = setTimeout(() => gql(`query($q:String!){ binderSearch(q:$q) }`, { q: term }).then((d) => { if (live) { setHits(d.binderSearch); setError(null); } }).catch((e) => live && setError(e.message)), 300);
        return () => { live = false; clearTimeout(t); };
    }, [q]);
    return (
        <section aria-label="Search" className="space-y-2">
            <input type="search" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Search learners, evidence, lessons, standards…" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" />
            <ErrorBanner message={error} />
            {hits && (
                <div className={cn(cardCls, 'p-3 space-y-2')}>
                    {hits.length === 0 ? <p className="text-sm text-muted-foreground">Nothing found for "{q.trim()}".</p> : HIT_GROUPS.filter(([k]) => hits.some((h) => h.kind === k)).map(([k, l]) => (
                        <div key={k}>
                            <h3 className="text-xs font-semibold text-muted-foreground">{l}</h3>
                            <ul>{hits.filter((h) => h.kind === k).map((h) => <li key={h.id}><a href={h.link} className="block rounded px-2 py-1 hover:bg-muted"><span className="text-sm text-foreground">{h.title}</span> <span className="text-xs text-muted-foreground">· {h.detail}</span></a></li>)}</ul>
                        </div>
                    ))}
                    <p className="text-[11px] text-muted-foreground">🔒 Only your own classes appear. Restricted records are never searchable.</p>
                </div>
            )}
        </section>
    );
}

export function BinderHome() {
    const [d, setD] = useState<HomeData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [concern, setConcern] = useState(false);
    const load = () => gql(`{ binderHome }`).then((r) => setD(r.binderHome)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const answered = async (id: string) => {
        try { await gql(`mutation($id:ID!){ handleBinderTalk(id:$id) }`, { id }); load(); } catch (e: any) { setError(e.message); }
    };
    if (!d) return <div className="p-6">{error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />}</div>;
    const all = d.classes.flatMap((c) => c.learners);
    const logged = all.filter((l) => l.logged).length;
    return (
        <div className="p-6 max-w-6xl space-y-4">
            <Tour kind={d.classes.length ? 'teacher' : d.overview ? 'admin' : 'teacher'} />
            <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                    <h1 className="text-xl font-bold text-foreground">{greeting()}{d.first_name && `, ${d.first_name}`}</h1>
                    <p className="text-sm text-muted-foreground">{d.classes.map((c) => c.name).join(' · ') || 'Your day at a glance'}</p>
                </div>
                {all.length > 0 && !concern && <button onClick={() => setConcern(true)} className={cn(btnGhost, 'text-destructive')}><Flag className="w-3 h-3" /> Log a concern</button>}
            </div>
            <Search />
            {concern && <ConcernForm learners={all.map((l) => [l.learner_id, l.name] as const)} onClose={() => setConcern(false)} />}
            <FlagBanner />
            {d.talk.length > 0 && (
                <section aria-label="Asked to talk" className="rounded-xl border border-warning/50 bg-warning/10 p-4 space-y-2">
                    <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5"><Hand className="w-4 h-4 text-warning" /> Asked to talk to a grown-up</h2>
                    <p className="text-xs text-muted-foreground">From Kid mode check-ins. Only you see these. Find the learner today, then mark it done.</p>
                    <ul>
                        {d.talk.map((t) => (
                            <li key={t.id} className="flex items-center gap-3 py-2 border-t border-warning/30 first:border-t-0">
                                <span className="text-2xl" aria-label={`Feeling ${t.mood}`}>{MOOD_FACE[t.mood] ?? '🙂'}</span>
                                <span className="flex-1 min-w-0">
                                    <a href={`/binder/learners/${t.learner_id}`} className="block text-sm font-medium text-foreground hover:underline">{t.name}</a>
                                    <span className="block text-xs text-muted-foreground">{new Date(t.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>
                                </span>
                                <button onClick={() => answered(t.id)} className={btnGhost}><Check className="w-3 h-3" /> I've talked with them</button>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            <section aria-label="This quarter" className="rounded-xl bg-primary text-primary-foreground p-5 flex items-end justify-between gap-4 flex-wrap">
                {d.term ? (
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">{d.term.label}{d.term.theme && ` · Theme · ${d.term.theme}`}</p>
                        <p className="text-lg font-bold mt-1">{d.term.locked ? 'This quarter is closed' : `Week ${d.term.week} of ${d.term.weeks}`}</p>
                    </div>
                ) : <p className="text-sm">No quarter covers today. An administrator sets quarters up under Quarters.</p>}
                {d.classes.length > 0 && !d.term?.locked && (
                    <a href="/binder/observations" className="inline-flex items-center gap-1.5 rounded-lg bg-primary-foreground text-primary text-sm font-semibold px-4 py-2 hover:opacity-90"><Plus className="w-4 h-4" /> Log observation · ~2 min</a>
                )}
            </section>
            <div className="grid lg:grid-cols-5 gap-4 items-start">
                <div className="lg:col-span-3 space-y-4">
                    {d.classes.length === 0 ? (!d.overview && (
                        <p className={cn(cardCls, 'p-4 text-sm text-muted-foreground')}>
                            {d.attention.length ? "You aren't on a class's staff. The learners whose care team you're on are under Learners." : "You aren't on a class's staff or a learner's care team yet. A manager adds you under Classes or on a learner's page."}
                        </p>
                    )) : d.classes.map((c) => (
                        <section key={c.id} aria-label={`Today in ${c.name}`} className={cn(cardCls, 'p-4')}>
                            <div className="flex items-center justify-between mb-1">
                                <h2 className="text-sm font-semibold text-foreground">Today's learners · {c.name}</h2>
                                <span className="text-xs text-muted-foreground">{c.learners.filter((l) => l.logged).length} of {c.learners.length} logged</span>
                            </div>
                            {c.learners.length === 0 && <p className="text-sm text-muted-foreground py-2">No learners in this class yet.</p>}
                            <ul>
                                {c.learners.map((l) => (
                                    <li key={l.learner_id} className="flex items-center gap-3 py-2 border-t border-border first:border-t-0">
                                        <Avatar name={l.name} />
                                        <span className="flex-1 min-w-0">
                                            <a href={`/binder/learners/${l.learner_id}`} className="block text-sm font-medium text-foreground hover:underline truncate">{l.name}</a>
                                            <span className="block text-xs text-muted-foreground">{l.logged ? `Logged ${time(l.logged.at)}${l.logged.subject ? ` · ${l.logged.subject}` : ''}` : 'Not yet logged'}</span>
                                        </span>
                                        {l.logged ? <Check className="w-4 h-4 text-success" aria-label="Logged today" /> : <span className="text-muted-foreground" aria-hidden="true">—</span>}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ))}
                    {d.overview && <Overview {...d.overview} />}
                </div>
                <section aria-label="Needs attention" className={cn(cardCls, 'lg:col-span-2 p-4')}>
                    <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5"><AlertTriangle className="w-4 h-4 text-warning" /> Needs attention</h2>
                    <p className="text-xs text-muted-foreground mb-2">A reason to look closer, not a conclusion.</p>
                    {d.attention.length === 0 ? <p className="text-sm text-muted-foreground py-2">Nobody right now. {all.length > 0 && `${logged} of ${all.length} logged today.`}</p> : (
                        <ul>
                            {d.attention.map((a) => (
                                <li key={a.learner_id} className="flex items-start gap-3 py-2 border-t border-border first:border-t-0">
                                    <Avatar name={a.name} />
                                    <span className="flex-1 min-w-0">
                                        <a href={`/binder/learners/${a.learner_id}`} className="block text-sm font-medium text-foreground hover:underline">{a.name}</a>
                                        {a.reasons.map((r, i) => (
                                            <span key={i} className={cn('flex items-center gap-1 text-xs', r.kind === 'gap' ? 'text-warning' : 'text-destructive')}>
                                                {r.kind === 'gap'
                                                    ? <><Clock className="w-3 h-3" /> {r.days == null ? 'Never observed' : `No observation in ${r.days} days`}</>
                                                    : r.kind === 'plan'
                                                        ? <><AlertTriangle className="w-3 h-3" /> Plan goal needs attention: {r.goals.join(', ')}</>
                                                    : r.kind === 'feelings'
                                                        ? <><Hand className="w-3 h-3" /> Checked in worried, sad or angry {r.count} times this week</>
                                                        : <><ArrowDown className="w-3 h-3" /> {optionLabel(DIMENSIONS, r.dimension)} {r.from} → {r.to}{d.term?.prev_label && ` since ${d.term.prev_label}`}</>}
                                            </span>
                                        ))}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </div>
    );
}

/** The school's counts for the quarter (managers): per level, never added across levels, never a learner's own scores. */
/** First run (#94): three short cards, different per role, shown once on this device. */
const TOUR: Record<'teacher' | 'admin', [string, string][]> = {
    teacher: [['⏱ Log in a minute', "Tap a learner, change only what's different, and save."], ['👀 Your class at a glance', 'Today shows who is logged, who needs a closer look, and what is waiting for you.'], ['🚩 Concerns never wait', 'Log a concern from any learner. It goes to the safeguarding lead at once, never as a draft.']],
    admin: [['# Counts, not children', "You see totals by level and band. A learner's record opens only to their teachers and care team."], ['🔐 Two people close a quarter', 'One asks after the preview, a second person locks it.'], ['👥 Staff & roles', 'Invite staff, give roles with dates, and review restricted access.']],
};
export function Tour({ kind }: { kind: 'teacher' | 'admin' }) {
    const [step, setStep] = useState<number | null>(() => { try { return localStorage.getItem('binder-tour-done') ? null : 0; } catch { return null; } });
    if (step == null) return null;
    const done = () => { try { localStorage.setItem('binder-tour-done', '1'); } catch { /* shows again next time */ } setStep(null); };
    const cards = TOUR[kind];
    const [title, body] = cards[step];
    return (
        <section aria-label="Welcome tour" className="rounded-xl border border-primary/40 bg-primary/5 p-4 space-y-2">
            <div className="flex items-start justify-between gap-2"><h2 className="text-base font-semibold text-foreground">{title}</h2><button onClick={done} className="text-xs text-muted-foreground hover:text-foreground">Skip</button></div>
            <p className="text-sm text-foreground">{body}</p>
            <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{step + 1} of {cards.length}</span>
                <button onClick={() => (step < cards.length - 1 ? setStep(step + 1) : done())} className={btnGhost}>{step < cards.length - 1 ? 'Next' : 'Start'}</button>
            </div>
        </section>
    );
}

function Overview({ summary, coverage, safeguarding }: NonNullable<HomeData['overview']>) {
    const pct = coverage.total ? Math.round((coverage.logged / coverage.total) * 100) : null;
    return (
        <section aria-label="School overview" className={cn(cardCls, 'p-4 space-y-4')}>
            <div>
                <h2 className="text-sm font-semibold text-foreground">School overview · {summary.label}</h2>
                <p className="text-xs text-muted-foreground">Counts only. A learner's own scores are open to their teachers and care team.</p>
            </div>
            {safeguarding && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3" aria-label="Safeguarding counts">
                    {([['open_records', 'Open safeguarding records'], ['open_flags', 'Open safety flags'], ['concerns_30d', 'Concerns in 30 days'], ['unreviewed_emergency_access', 'Emergency access to review']] as const).map(([k, l]) => (
                        <div key={k} className={cn('rounded-lg border p-3', k === 'open_flags' && safeguarding[k] > 0 ? 'border-destructive/60' : 'border-border')}><b className="block text-2xl font-bold text-foreground">{safeguarding[k]}</b><span className="text-xs text-muted-foreground">{l}</span></div>
                    ))}
                </div>
            )}
            <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-border p-3"><b className="block text-2xl font-bold text-foreground">{pct == null ? '—' : `${pct}%`}</b><span className="text-xs text-muted-foreground">Observation coverage this week</span></div>
                <div className="rounded-lg border border-border p-3"><b className="block text-2xl font-bold text-foreground">{summary.classes_missing.length}</b><span className="text-xs text-muted-foreground">Classes with learners not yet logged</span></div>
                <div className="rounded-lg border border-border p-3"><b className="block text-2xl font-bold text-foreground">v{summary.rule_set_version}</b><span className="text-xs text-muted-foreground">Scoring rules in use</span></div>
            </div>
            {summary.levels.map((l) => (
                <div key={l.level ?? 'none'} className="space-y-2">
                    <h3 className="text-xs font-semibold text-foreground">{l.level ? optionLabel(LEVELS, l.level) : 'No level set'} <span className="font-normal text-muted-foreground">· {l.with_scores} of {l.learners} learners scored</span></h3>
                    {DIMENSIONS.map(([dim, label]) => {
                        const counts = BANDS.map(([b]) => l.bands[dim][b]);
                        const n = counts.reduce((a, b) => a + b, 0);
                        return (
                            <div key={dim} className="flex items-center gap-3 text-xs">
                                <span className="w-20 text-muted-foreground">{label}</span>
                                <div className="flex-1 flex h-2.5 rounded-full overflow-hidden bg-muted" role="img" aria-label={`${label}: ${BANDS.map(([, bl], i) => `${counts[i]} ${bl}`).join(', ')}`}>
                                    {n > 0 && BANDS.map(([b], i) => counts[i] > 0 && <div key={b} className={BAND_BG[b]} style={{ width: `${(counts[i] / n) * 100}%` }} />)}
                                </div>
                                <span className="w-28 text-right text-muted-foreground tabular-nums">{counts.join(' · ')}</span>
                            </div>
                        );
                    })}
                </div>
            ))}
            {summary.casa.learners > 0 && <p className="text-xs text-muted-foreground"><b className="text-foreground font-semibold">Casa</b> · {summary.casa.learners} learners, {summary.casa.work_cycles} work cycles this quarter (its own record, no bands)</p>}
            {summary.levels.length > 0 && (
                <p className="flex gap-4 text-xs text-muted-foreground">{BANDS.map(([b, label]) => <span key={b} className="flex items-center gap-1.5"><i className={cn('w-2.5 h-2.5 rounded-full', BAND_BG[b])} />{label}</span>)}</p>
            )}
        </section>
    );
}

/** Open safety flags for Guidance and the safeguarding lead, with the clock (mockup #4). Nothing for anyone else. */
function FlagBanner() {
    const [flags, setFlags] = useState<{ id: string; reference: string; learner_name: string; ack_due_at: string; acknowledged_at: string | null }[]>([]);
    const [now, setNow] = useState(Date.now());
    useEffect(() => { gql(`{ binderFlags }`).then((d) => setFlags(d.binderFlags ?? [])).catch(() => {}); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
    const open = flags.filter((f) => !f.acknowledged_at);
    if (!flags.length) return null;
    const first = open[0];
    const left = first ? Math.max(0, +new Date(first.ack_due_at) - now) : 0;
    return (
        <a href="/binder/records" className={cn('block rounded-xl p-4', open.length ? 'bg-destructive text-white' : 'border border-warning/60 bg-warning/10 text-foreground')}>
            <p className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"><ShieldAlert className="w-3.5 h-3.5" /> {open.length ? `Safety flag ${first.reference} · not acknowledged` : `${flags.length} safety flag${flags.length === 1 ? '' : 's'} still open`}</p>
            {first && <p className="text-lg font-bold">{first.learner_name} needs follow-up · {Math.floor(left / 3.6e6)}:{String(Math.floor(left / 6e4) % 60).padStart(2, '0')}:{String(Math.floor(left / 1000) % 60).padStart(2, '0')} left</p>}
            <p className="text-xs opacity-90">Open Records to acknowledge it and work through the steps.</p>
        </a>
    );
}

