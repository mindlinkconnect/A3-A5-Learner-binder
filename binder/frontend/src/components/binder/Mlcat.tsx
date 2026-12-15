// /binder/mlcat (backend binder/mlcat.ts): the screening schedule and new groups (#50, #83), results to review (#27),
// the referral journey (#15) and the consent register (#107, #65). Consent and age are checked before anyone is added.
import { useEffect, useState } from 'react';
import { ClipboardList, Loader2, Plus, Check, X, AlertTriangle } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, Select, cardCls, fmtDay, type Option } from './shared';

const TABS: Option[] = [['schedule', 'Schedule'], ['results', 'Results'], ['referrals', 'Referrals'], ['consent', 'Consent register']];
const CONSENT_TYPES: Option[] = [['mlcat', 'MLCAT'], ['photos', 'Photos'], ['class_updates', 'Class updates'], ['privacy', 'Privacy'], ['trips', 'Trips'], ['profile', 'Learner profile']];
const STAGES: Option[] = [['teacher_concern', 'Teacher concern'], ['awaiting_consent', 'Awaiting consent'], ['screen_scheduled', 'Screen scheduled'], ['support_plan', 'Support plan'], ['closed', 'Closed']];
const DOMAIN_LABELS: Record<string, string> = { emotional: 'Emotional wellbeing', behavior: 'Behavior & attention', social: 'Social & belonging', home_safety: 'Home & safety context', learning: 'Learning functioning' };
const LEVEL_TONE: Record<string, string> = { typical: 'bg-muted text-muted-foreground', elevated: 'bg-warning/15 text-warning', high: 'bg-destructive/10 text-destructive' };
const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function BinderMlcat() {
    const [tab, setTab] = useState(() => (typeof window === 'undefined' ? 'schedule' : new URLSearchParams(window.location.search).get('tab') ?? 'schedule'));
    const pick = (k: string) => { setTab(k); window.history.replaceState(null, '', `?tab=${k}`); };
    return (
        <div className="p-6 max-w-6xl space-y-4">
            <PageHeader icon={<ClipboardList className="w-5 h-5 text-primary" />} title="MLCAT & consent" subtitle="Screening only with signed consent and from age 6. Results are restricted and never change scores or assign a profile" />
            <div role="tablist" className="flex gap-1 border-b border-border">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => pick(k)} className={cn('px-3 py-2 text-sm -mb-px border-b-2', tab === k ? 'border-primary text-foreground font-medium' : 'border-transparent text-muted-foreground')}>{l}</button>)}</div>
            {tab === 'schedule' && <Schedule />}
            {tab === 'results' && <ToReview />}
            {tab === 'referrals' && <Referrals />}
            {tab === 'consent' && <ConsentRegister />}
        </div>
    );
}

function Schedule() {
    const [d, setD] = useState<any>(null);
    const [adding, setAdding] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`{ binderMlcatSchedule }`).then((r) => setD(r.binderMlcatSchedule)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const status = async (id: string, s: string) => { try { await gql(`mutation($id:ID!,$s:String!){ setBinderScreeningGroupStatus(id:$id, status:$s) }`, { id, s }); load(); } catch (e: any) { setError(e.message); } };
    if (!d) return error ? <p className="text-sm text-muted-foreground">{error}</p> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const tile = (n: string, l: string) => <div className="rounded-lg border border-border p-3"><b className="block text-2xl font-bold text-foreground">{n}</b><span className="text-xs text-muted-foreground">{l}</span></div>;
    return (
        <div className="space-y-4">
            <ErrorBanner message={error} />
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">{tile(`${d.consent.signed} of ${d.consent.eligible}`, 'Eligible learners with consent')}{tile(String(d.results.back), 'Results back (90 days)')}{tile(String(d.results.to_review), 'Results to review')}</div>
            <section aria-label="Groups" className={cn(cardCls, 'p-4 space-y-2')}>
                <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-foreground">Groups</h2>{!adding && <button onClick={() => setAdding(true)} className={btnPrimary}><Plus className="w-3 h-3" /> New group</button>}</div>
                {adding && <NewGroup onDone={() => { setAdding(false); load(); }} onCancel={() => setAdding(false)} />}
                {d.groups.length === 0 ? <p className="text-sm text-muted-foreground">No groups in the last two weeks or coming up.</p> : d.groups.map((g: any) => (
                    <div key={g.id} className={cn('border-t border-border first:border-t-0 py-2 flex items-start justify-between gap-2', g.status === 'cancelled' && 'opacity-50')}>
                        <span>
                            <span className="block text-sm text-foreground">🗓 {when(g.scheduled_at)} · {g.class_name} · {g.learners.length} learner{g.learners.length === 1 ? '' : 's'}{g.room && ` · ${g.room}`} · {g.mode === 'read_aloud' ? 'read-aloud' : 'independent'}</span>
                            <span className="block text-xs text-muted-foreground">{g.learners.join(', ')}{g.removed.length > 0 && ` · removed after consent was withdrawn: ${g.removed.join(', ')}`} · {g.status}</span>
                        </span>
                        {g.status === 'scheduled' && <span className="flex gap-1"><button onClick={() => status(g.id, 'done')} className={btnGhost}><Check className="w-3 h-3" /> Done</button><button onClick={() => status(g.id, 'cancelled')} className={btnGhost}><X className="w-3 h-3" /> Cancel</button></span>}
                    </div>
                ))}
            </section>
            <section aria-label="Not schedulable" className={cn(cardCls, 'p-4 space-y-1')}>
                <h2 className="text-sm font-semibold text-foreground">Not schedulable</h2>
                {d.not_schedulable.length === 0 ? <p className="text-sm text-muted-foreground">Everyone eligible has consent.</p> : d.not_schedulable.map((x: any, i: number) => <p key={i} className="text-sm text-foreground">{x.reason.startsWith('Under') ? '○' : '✕'} {x.name}{x.grade && ` · ${x.grade}`} <span className="text-xs text-muted-foreground">· {x.reason}</span></p>)}
            </section>
        </div>
    );
}

/** #83: only learners with consent and aged 6 can be ticked; read-aloud is the default for ages 6-9. */
function NewGroup({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
    const [classes, setClasses] = useState<Option[]>([]);
    const [f, setF] = useState({ class_id: '', at: '', room: 'Quiet room', mode: 'read_aloud' });
    const [roster, setRoster] = useState<any[] | null>(null);
    const [picked, setPicked] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`{ binderClasses }`).then((d) => setClasses(d.binderClasses.filter((c: any) => c.is_active && c.level_code !== 'CASA').map((c: any): Option => [c.id, c.name]))).catch(() => {}); }, []);
    useEffect(() => {
        setRoster(null); setPicked([]);
        if (f.class_id && f.at) gql(`query($c:ID!,$a:String!){ binderMlcatEligibility(class_id:$c, at:$a) }`, { c: f.class_id, a: new Date(f.at).toISOString() }).then((d) => setRoster(d.binderMlcatEligibility)).catch((e) => setError(e.message));
    }, [f.class_id, f.at]);
    const save = async () => { try { await gql(`mutation($i:JSON!){ createBinderScreeningGroup(input:$i) }`, { i: { class_id: f.class_id, scheduled_at: new Date(f.at).toISOString(), room: f.room, mode: f.mode, learner_ids: picked } }); onDone(); } catch (e: any) { setError(e.message); } };
    return (
        <div className="rounded-lg border border-primary/40 p-3 space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Field label="Class"><Select value={f.class_id} onChange={(v) => setF({ ...f, class_id: v })} options={classes} empty="— Pick —" /></Field>
                <Field label="When"><input type="datetime-local" value={f.at} onChange={(e) => setF({ ...f, at: e.target.value })} className={inputCls} /></Field>
                <Field label="Room"><input value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} className={inputCls} /></Field>
                <Field label="Mode"><Select value={f.mode} onChange={(v) => setF({ ...f, mode: v })} options={[['read_aloud', 'Read-aloud'], ['independent', 'Independent']]} /></Field>
            </div>
            {roster && (
                <fieldset className="space-y-1">
                    <legend className="text-xs text-muted-foreground">Learners (at most 5)</legend>
                    {roster.map((r) => (
                        <label key={r.learner_id} className={cn('flex items-center gap-2 text-sm', r.eligible ? 'text-foreground' : 'text-muted-foreground')}>
                            <input type="checkbox" disabled={!r.eligible || (!picked.includes(r.learner_id) && picked.length >= 5)} checked={picked.includes(r.learner_id)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.learner_id] : picked.filter((x) => x !== r.learner_id))} />
                            {r.name} · {r.eligible ? `consent ✓ · age ${r.age} ✓` : `${r.reason} — can't add`}
                        </label>
                    ))}
                </fieldset>
            )}
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={save} disabled={!picked.length} className={btnPrimary}><Check className="w-3 h-3" /> Schedule group</button><button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button></div>
        </div>
    );
}

function ToReview() {
    const [rows, setRows] = useState<any[] | null>(null);
    const [open, setOpen] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`{ binderMlcatToReview }`).then((d) => setRows(d.binderMlcatToReview)).catch((e) => setError(e.message)); }, []);
    if (!rows) return error ? <p className="text-sm text-muted-foreground">{error}</p> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    if (open) return <div className="space-y-3"><button onClick={() => setOpen(null)} className="text-xs text-muted-foreground">← Results</button><MlcatResults learnerId={open} /></div>;
    return (
        <section aria-label="Results" className={cn(cardCls, 'p-4 space-y-1')}>
            {rows.length === 0 ? <p className="text-sm text-muted-foreground">No results have arrived yet. They come in over the signed MLCAT connection (Staff & roles › MLCAT senders).</p> : rows.map((r) => (
                <button key={r.id} onClick={() => setOpen(r.learner_id)} className="w-full text-left flex items-center justify-between gap-2 py-2 border-t border-border first:border-t-0 hover:bg-muted/40 px-1">
                    <span className="text-sm text-foreground">{r.learner_name} <span className="text-xs text-muted-foreground">· {r.kind} · screened {fmtDay(r.screened_on)}</span></span>
                    <span className="flex gap-1">{r.safety_flag && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-destructive/10 text-destructive">Safety flag</span>}<span className={cn('text-[11px] font-semibold rounded-full px-2 py-0.5', r.reviewed ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning')}>{r.reviewed ? 'Reviewed' : 'To review'}</span></span>
                </button>
            ))}
        </section>
    );
}

/** #27: one learner's results by domain group, the safety flag kept apart, and the pattern prompt. Restricted, logged. */
export function MlcatResults({ learnerId }: { learnerId: string }) {
    const [d, setD] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($l:ID!){ binderMlcatResults(learner_id:$l) }`, { l: learnerId }).then((r) => setD(r.binderMlcatResults)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [learnerId]);
    if (!d) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const review = async (id: string) => { try { await gql(`mutation($id:ID!){ reviewBinderMlcatResult(id:$id) }`, { id }); load(); } catch (e: any) { setError(e.message); } };
    return (
        <div className="space-y-3">
            <ErrorBanner message={error} />
            {d.results.length === 0 && <p className="text-sm text-muted-foreground">No MLCAT results for {d.learner_name}.</p>}
            {d.results.map((r: any) => (
                <section key={r.id} aria-label={`MLCAT ${r.kind}`} className={cn(cardCls, 'p-4 space-y-3')}>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h2 className="text-sm font-semibold text-foreground">{d.learner_name} · {r.kind} · {fmtDay(r.screened_on)} <span className="text-xs text-muted-foreground font-normal">· restricted, received from MLCAT</span></h2>
                        {!r.reviewed_at ? <button onClick={() => review(r.id)} className={btnGhost}><Check className="w-3 h-3" /> Mark reviewed</button> : <span className="text-xs text-muted-foreground">Reviewed by {r.reviewed_by}</span>}
                    </div>
                    <div className={cn('rounded-lg px-3 py-2 text-sm flex justify-between', r.safety_flag ? 'bg-destructive/10 text-destructive' : 'bg-muted text-foreground')}><span>Safety flag <span className="text-xs text-muted-foreground">· separate from the domain results</span></span><b>{r.safety_flag ? 'Triggered' : 'Not triggered'}</b></div>
                    <ul className="space-y-1">
                        {Object.entries(r.domains).map(([k, v]) => (
                            <li key={k} className="flex items-center justify-between gap-2 text-sm">
                                <span className="text-foreground">{DOMAIN_LABELS[k] ?? k} <span className="text-xs text-muted-foreground">→ {d.links[k]}</span></span>
                                <span className={cn('text-[11px] font-semibold rounded-full px-2 py-0.5 capitalize', LEVEL_TONE[v as string])}>{v as string}</span>
                            </li>
                        ))}
                    </ul>
                    {r.pattern && <p className="rounded-lg bg-warning/10 px-3 py-2 text-sm text-foreground flex gap-2"><AlertTriangle className="w-4 h-4 text-warning shrink-0" /><span>{r.pattern} Never assigns a profile or changes scores.</span></p>}
                    <p className="text-xs text-muted-foreground">{r.psychologist_reviewed ? '✓ Reviewed by the MLC supervising psychologist · ' : ''}Domain names pending from MLC · no cut-scores stored. <a href={`/binder/learners/${learnerId}?tab=wellbeing`} className="text-primary hover:underline">Send strategies to the teachers</a></p>
                </section>
            ))}
        </div>
    );
}

function Referrals() {
    const [d, setD] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`{ binderReferrals }`).then((r) => setD(r.binderReferrals)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const move = async (id: string, stage: string) => { try { await gql(`mutation($id:ID!,$s:String!){ setBinderReferralStage(id:$id, stage:$s) }`, { id, s: stage }); load(); } catch (e: any) { setError(e.message); } };
    if (!d) return error ? <p className="text-sm text-muted-foreground">{error}</p> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    return (
        <div className="space-y-3">
            <ErrorBanner message={error} />
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                {d.stages.map((s: any) => <div key={s.stage} className="rounded-lg border border-border p-3"><b className="block text-xl font-bold text-foreground">{s.count}</b><span className="text-xs text-muted-foreground">{STAGES.find(([k]) => k === s.stage)?.[1]}{s.count > 0 && ` · oldest ${s.oldest_days}d`}</span></div>)}
                <div className="rounded-lg border border-border p-3"><b className="block text-xl font-bold text-foreground">{d.closed_this_term}</b><span className="text-xs text-muted-foreground">Closed this term</span></div>
            </div>
            <section aria-label="Open referrals" className={cn(cardCls, 'p-4 space-y-1')}>
                <p className="text-xs text-muted-foreground">Open a referral from a learner's 🔒 MLCAT tab. The teacher gets strategies only, never scores or results.</p>
                {d.rows.length === 0 ? <p className="text-sm text-muted-foreground">No open referrals.</p> : d.rows.map((r: any) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 py-2 border-t border-border first:border-t-0 flex-wrap">
                        <span>
                            <a href={`/binder/learners/${r.learner_id}?tab=mlcat`} className="block text-sm text-foreground hover:underline">{r.learner_name}</a>
                            <span className="block text-xs text-muted-foreground">{r.days} day{r.days === 1 ? '' : 's'} in this step · consent {r.consent ? `${r.consent.status}${r.consent.signed_at ? ` ${fmtDay(r.consent.signed_at)}` : ''}${r.consent.fingerprint ? ` · locked ${r.consent.fingerprint}…` : ''}` : 'not requested'}</span>
                        </span>
                        <Select value={r.stage} onChange={(v) => move(r.id, v)} options={STAGES} className={cn(inputCls, 'w-48')} />
                    </div>
                ))}
            </section>
        </div>
    );
}

function ConsentRegister() {
    const [type, setType] = useState('mlcat');
    const [d, setD] = useState<any>(null);
    const [filter, setFilter] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const load = () => gql(`query($t:String!){ binderConsentRegister(type:$t) }`, { t: type }).then((r) => setD(r.binderConsentRegister)).catch((e) => setError(e.message));
    useEffect(() => { setD(null); load(); }, [type]);
    const act = async (q: string, v: Record<string, unknown>, ok?: (r: any) => string) => { try { const r = await gql(q, v); setError(null); if (ok) setNote(ok(r)); load(); } catch (e: any) { setError(e.message); } };
    const missing = d?.rows.filter((r: any) => r.state === 'missing') ?? [];
    const withdraw = (r: any) => {
        if (!confirm(`Withdraw ${type === 'mlcat' ? 'MLCAT' : type} consent for ${r.name}?\n\n• No new screenings\n• The next scheduled one is cancelled\n• Past results are kept under the school's retention rule (deletion is a separate request)\n• The guidance counselor is told, so support continues other ways\n\nConsent can be given again any time.`)) return;
        act(`mutation($l:ID!,$t:String!){ withdrawBinderConsent(learner_id:$l, type:$t) }`, { l: r.learner_id, t: type }, (x) => `Withdrawn. ${x.withdrawBinderConsent.cancelled} screening${x.withdrawBinderConsent.cancelled === 1 ? '' : 's'} cancelled.`);
    };
    const paper = (r: any) => { const name = prompt(`Record a signed paper form for ${r.name}. The guardian's full name as signed:`); if (name) act(`mutation($l:ID!,$t:String!,$n:String!){ recordBinderPaperConsent(learner_id:$l, type:$t, signed_by:$n) }`, { l: r.learner_id, t: type, n: name }); };
    const STATE: Record<string, [string, string]> = { signed: ['Signed', 'bg-success/15 text-success'], missing: ['Missing', 'bg-warning/15 text-warning'], declined: ['Declined', 'bg-warning/15 text-warning'], withdrawn: ['Withdrawn', 'bg-destructive/10 text-destructive'], not_eligible: ['Not eligible', 'bg-muted text-muted-foreground'] };
    return (
        <div className="space-y-3">
            <div className="flex gap-1">{CONSENT_TYPES.map(([k, l]) => <button key={k} aria-pressed={type === k} onClick={() => setType(k)} className={cn('px-2.5 py-1.5 text-xs rounded-md border', type === k ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-foreground')}>{l}</button>)}</div>
            <ErrorBanner message={error} />
            {note && <p className="text-xs text-success">{note}</p>}
            {!d ? <Loader2 className="w-5 h-5 animate-spin text-primary" /> : (
                <>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {[['signed', 'Signed'], ['missing', 'Missing'], ['withdrawn', 'Withdrawn'], ['not_eligible', `Not eligible (under 6)`]].map(([k, l]) => <button key={k} onClick={() => setFilter(filter === k ? '' : k)} className={cn('rounded-lg border p-3 text-left', filter === k ? 'border-primary' : 'border-border')}><b className="block text-2xl font-bold text-foreground">{d.counts[k]}</b><span className="text-xs text-muted-foreground">{l}</span></button>)}
                    </div>
                    {missing.length > 0 && <button onClick={() => act(`mutation($t:String!,$l:[ID!]!){ sendBinderConsents(type:$t, learner_ids:$l) }`, { t: type, l: missing.map((r: any) => r.learner_id) }, (x) => `${x.sendBinderConsents.sent} sent, ${x.sendBinderConsents.reminded} reminded. Families sign in the family app; until it's live, record paper forms here.`)} className={btnPrimary}>Remind {missing.length} famil{missing.length === 1 ? 'y' : 'ies'}</button>}
                    <section aria-label="Consents" className={cn(cardCls, 'p-4')}>
                        {d.rows.filter((r: any) => !filter || r.state === filter || (filter === 'missing' && r.state === 'declined')).map((r: any) => (
                            <div key={r.learner_id} className="flex items-center justify-between gap-2 py-2 border-t border-border first:border-t-0 flex-wrap">
                                <span>
                                    <span className="block text-sm text-foreground">{r.name}{r.grade && <span className="text-xs text-muted-foreground"> · {r.grade}</span>}</span>
                                    <span className="block text-xs text-muted-foreground">
                                        {r.state === 'signed' ? `Signed ${fmtDay(r.signed_at)} by ${r.signed_by}${r.signed_via === 'paper' ? ' (paper)' : ''}${r.fingerprint ? ` · locked ${r.fingerprint}…` : ''}`
                                            : r.state === 'withdrawn' ? `Withdrawn ${fmtDay(r.withdrawn_at)}` : r.state === 'not_eligible' ? (r.eligible_from ? `Eligible from ${fmtDay(r.eligible_from)}` : 'Birth date missing')
                                                : r.sent_at ? `Sent ${fmtDay(r.sent_at)}${r.reminders ? ` · reminded ${r.reminders}×` : ''}` : 'Not requested yet'}
                                    </span>
                                </span>
                                <span className="flex items-center gap-1">
                                    <span className={cn('text-[11px] font-semibold rounded-full px-2 py-0.5', STATE[r.state]?.[1])}>{STATE[r.state]?.[0]}</span>
                                    {(r.state === 'missing' || r.state === 'declined' || r.state === 'withdrawn') && <button onClick={() => paper(r)} className={btnGhost}>Paper form signed</button>}
                                    {r.state === 'signed' && <button onClick={() => withdraw(r)} className={btnGhost}>Withdraw</button>}
                                </span>
                            </div>
                        ))}
                    </section>
                    <p className="text-xs text-muted-foreground">Consent is never assumed. A signed form is locked with a fingerprint and can't be signed twice.</p>
                </>
            )}
        </div>
    );
}

/** A learner's 🔒 MLCAT tab: their results, and opening a referral. */
export function MlcatTab({ learnerId }: { learnerId: string }) {
    const [note, setNote] = useState<string | null>(null);
    const refer = async () => { try { const r = (await gql(`mutation($l:ID!){ openBinderReferral(learner_id:$l) }`, { l: learnerId })).openBinderReferral; setNote(`Referral opened: ${STAGES.find(([k]) => k === r.stage)?.[1]}.`); } catch (e: any) { setNote(e.message); } };
    return (
        <div className="space-y-3">
            <div className="flex items-center gap-2"><button onClick={refer} className={btnGhost}><Plus className="w-3 h-3" /> Open an MLCAT referral</button>{note && <span className="text-xs text-muted-foreground">{note}</span>}</div>
            <MlcatResults learnerId={learnerId} />
        </div>
    );
}
