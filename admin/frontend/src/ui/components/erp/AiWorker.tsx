// An app's AI Worker page (backend modules/aiworker): on/off, who it runs as, AI write-ups, each job's on/off and hour,
// "Run now" to try a job, and the last runs with what they found and drafted. The same page in every app.
import { useEffect, useState } from 'react';
import { Bot, Loader2, Play, Check, AlertTriangle, ChevronDown, ChevronRight, FileText } from 'lucide-react';
import { gql, inputCls, labelCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from './_shared';
import { useCanOnPage } from '../../store/useNavStore';

type JobCfg = { enabled: boolean; hour: number };
type Settings = { enabled: boolean; run_as: string | null; ai_writeup: boolean; jobs: Record<string, JobCfg> };
type Finding = { severity: 'high' | 'medium' | 'info'; text: string; link?: string };
type Run = { id: string; job: string; trigger: string; status: string; title: string; summary: string; findings: Finding[] | null; drafts: { label: string; link: string }[] | null; ai_used: boolean; notified: number; error: string | null; started_at: string };
type View = { app: string; name: string; settings: Settings; time_zone: string; ai_ready: boolean; managers: { id: string; name: string }[]; run_as: { id: string; name: string } | null;
    jobs: { key: string; name: string; description: string; schedule: 'daily' | 'hourly' | 'weekly'; drafts: boolean }[]; runs: Run[] };
const SEV: Record<string, string> = { high: 'text-destructive', medium: 'text-warning', info: 'text-muted-foreground' };
const hourLabel = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function AiWorker({ app, path }: { app: string; path: string }) {
    const [v, setV] = useState<View | null>(null);
    const [s, setS] = useState<Settings | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    const [open, setOpen] = useState<Set<string>>(new Set());
    const canEdit = useCanOnPage(path, 'can_update');
    const show = (d: View) => { setV(d); setS(d.settings); };
    const load = () => gql(`query($a:String!){ aiWorker(app:$a) }`, { a: app }).then((d) => {
        show(d.aiWorker);
        const wanted = new URLSearchParams(location.search).get('run');
        setOpen(new Set(wanted ? [wanted] : d.aiWorker.runs.slice(0, 1).map((r: Run) => r.id)));
    }).catch((e) => setErr(e.message));
    useEffect(() => { load(); }, [app]);
    const save = async (next: Settings) => {
        setBusy('save'); setErr(null);
        try { const d = await gql(`mutation($a:String!,$s:JSON!){ saveAiWorker(app:$a, settings:$s) }`, { a: app, s: next }); show(d.saveAiWorker); setSaved(true); setTimeout(() => setSaved(false), 2000); }
        catch (e: any) { setErr(e.message); } finally { setBusy(null); }
    };
    const runNow = async (job: string) => {
        setBusy(job); setErr(null);
        try { const d = await gql(`mutation($a:String!,$j:String!){ runAiWorkerJob(app:$a, job:$j) }`, { a: app, j: job }); await load(); setOpen(new Set([d.runAiWorkerJob.id])); }
        catch (e: any) { setErr(e.message); } finally { setBusy(null); }
    };
    if (!v || !s) return <div className="p-6">{err ? <ErrorBanner message={err} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />}</div>;
    const jobName = (k: string) => v.jobs.find((j) => j.key === k)?.name ?? k;
    const toggleRun = (id: string) => setOpen((o) => { const n = new Set(o); n.has(id) ? n.delete(id) : n.add(id); return n; });
    return (
        <div className="p-6 max-w-5xl space-y-4">
            <PageHeader icon={<Bot className="w-5 h-5 text-primary" />} title={`AI Worker · ${v.name}`} subtitle="Watches the numbers for you and tells the managers what needs attention. It only reads and makes drafts: it never approves, pays, sends or changes anything." />
            <ErrorBanner message={err} />
            <section className="rounded-xl border border-border bg-card p-4 space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-3 text-sm font-medium">
                        <button role="switch" aria-checked={s.enabled} aria-label="AI worker on" disabled={!canEdit || !!busy} onClick={() => save({ ...s, enabled: !s.enabled })}
                            className={`relative h-6 w-11 rounded-full transition-colors ${s.enabled ? 'bg-primary' : 'bg-muted-foreground/30'} disabled:opacity-60`}>
                            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${s.enabled ? 'left-[22px]' : 'left-0.5'}`} />
                        </button>
                        {s.enabled ? 'On' : 'Off'}
                    </label>
                    <div className="w-60"><label className={labelCls} htmlFor="aiw-runas">Runs as (its access, its drafts)</label>
                        <select id="aiw-runas" value={s.run_as ?? ''} disabled={!canEdit} onChange={(e) => setS({ ...s, run_as: e.target.value || null })} className={inputCls}>
                            <option value="">{s.enabled ? 'Choose a manager' : 'You, when you turn it on'}</option>
                            {v.managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                        </select></div>
                    <label className={`flex items-center gap-2 text-sm ${v.ai_ready ? '' : 'text-muted-foreground'}`} title={v.ai_ready ? undefined : 'Set up a chat model on Proxy › Combo first'}>
                        <input type="checkbox" checked={s.ai_writeup} disabled={!canEdit || !v.ai_ready} onChange={(e) => setS({ ...s, ai_writeup: e.target.checked })} />
                        Write the notes with AI {v.ai_ready ? '' : '(no chat model set up)'}
                    </label>
                    {canEdit && <button onClick={() => save(s)} disabled={!!busy} className={`${btnPrimary} ml-auto`}>{busy === 'save' ? <Loader2 className="w-3 h-3 animate-spin" /> : saved ? <Check className="w-3 h-3" /> : null} {saved ? 'Saved' : 'Save'}</button>}
                </div>
                <p className="text-xs text-muted-foreground">Times are in the company's time zone ({v.time_zone}). Notes go to {v.name}'s managers in the bell at the top, and to the person it runs as. A job with nothing to report stays quiet.</p>
            </section>
            <section className="rounded-xl border border-border bg-card divide-y divide-border" aria-label="Jobs">
                {v.jobs.map((j) => {
                    const c = s.jobs[j.key];
                    return (
                        <div key={j.key} className="flex flex-wrap items-start gap-3 p-4">
                            <input type="checkbox" aria-label={`${j.name} on`} checked={c.enabled} disabled={!canEdit} onChange={(e) => setS({ ...s, jobs: { ...s.jobs, [j.key]: { ...c, enabled: e.target.checked } } })} className="mt-1" />
                            <div className="flex-1 min-w-[16rem]">
                                <p className="text-sm font-medium flex items-center gap-2">{j.name}{j.drafts && <span className="text-[11px] px-2 py-0.5 rounded-full bg-info/15 text-info">Drafts for you to check</span>}</p>
                                <p className="text-xs text-muted-foreground">{j.description}</p>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                {j.schedule === 'hourly' ? 'Every hour' : <>
                                    {j.schedule === 'weekly' ? 'Mondays at' : 'Daily at'}
                                    <select aria-label={`${j.name} hour`} value={c.hour} disabled={!canEdit} onChange={(e) => setS({ ...s, jobs: { ...s.jobs, [j.key]: { ...c, hour: Number(e.target.value) } } })} className={`${inputCls} !w-28`}>
                                        {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                                    </select>
                                </>}
                                {canEdit && <button onClick={() => runNow(j.key)} disabled={!!busy} className={btnGhost}>{busy === j.key ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />} Run now</button>}
                            </div>
                        </div>
                    );
                })}
            </section>
            <section className="space-y-2" aria-label="Last runs">
                <h2 className="text-sm font-semibold">Last runs</h2>
                {!v.runs.length ? <p className="text-sm text-muted-foreground">None yet. Turn it on, or try a job with Run now.</p> : v.runs.map((r) => {
                    const shown = open.has(r.id);
                    return (
                        <div key={r.id} className="rounded-xl border border-border bg-card">
                            <button onClick={() => toggleRun(r.id)} aria-expanded={shown} className="w-full flex items-center gap-3 px-4 py-3 text-left">
                                {shown ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                                <span className="text-sm font-medium flex-1">{r.title}</span>
                                <span className="text-xs text-muted-foreground">{jobName(r.job)} · {when(r.started_at)}{r.trigger === 'manual' ? ' · run by hand' : ''}</span>
                                <span className={`text-xs ${r.status === 'ok' ? 'text-success' : 'text-destructive'}`}>{r.status === 'ok' ? (r.notified ? `Told ${r.notified}` : 'Quiet') : 'Failed'}</span>
                            </button>
                            {shown && (
                                <div className="px-4 pb-4 space-y-2 text-sm border-t border-border/60 pt-3">
                                    {r.error && <p className="flex items-center gap-2 text-destructive"><AlertTriangle className="w-4 h-4" /> {r.error}</p>}
                                    {r.ai_used && <p className="whitespace-pre-line rounded-lg bg-muted/50 p-3"><span className="block text-[11px] text-muted-foreground mb-1">Written up with AI from the facts below</span>{r.summary}</p>}
                                    {r.findings && r.findings.length > 0 ? (
                                        <ul className="space-y-1">{r.findings.map((f, i) => (
                                            <li key={i} className={`flex items-start gap-2 ${SEV[f.severity]}`}><span aria-hidden>•</span><span className="text-foreground">{f.text}</span>{f.link && <a href={f.link} className="text-xs text-primary underline shrink-0">Open</a>}</li>
                                        ))}</ul>
                                    ) : !r.error && <p className="text-muted-foreground">{r.summary || 'Nothing to report.'}</p>}
                                    {r.drafts && r.drafts.length > 0 && (
                                        <div className="rounded-lg border border-info/30 p-3"><p className="text-xs font-medium mb-1 flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Drafts waiting for you</p>
                                            {r.drafts.map((d, i) => <a key={i} href={d.link} className="block text-primary underline text-sm">{d.label}</a>)}</div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </section>
        </div>
    );
}
