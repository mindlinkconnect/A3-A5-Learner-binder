// Help & support (mockup #43, #61-64; backend binder/help.ts): quick guides with a "try it now" link, a message to
// school IT, and a problem report that never includes learner data. Safety concerns are pointed to the right path,
// never to support.
import { useEffect, useState } from 'react';
import { LifeBuoy, Loader2, MessageSquare, Bug, ShieldAlert, ChevronRight, Check, BookOpen, ListChecks } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { CustomerSupportPanel } from '@tracker/ui/components/dashboard/CustomerSupportPanel.tsx';
import { Field, Select, cardCls, fmtDay, useBinderRules, type Option } from './shared';

type Guide = { id: string; kind: 'steps' | 'article'; title: string; minutes: number; intro?: string; steps?: string[]; body?: string[]; try?: [string, string] };
const GUIDES: Guide[] = [
    { id: 'observe', kind: 'steps', title: 'Log an observation in 1 minute', minutes: 1, steps: ['Open Observations and pick your class', 'Tap a learner in the list', 'Change only what differs from usual', 'Tap the rubric numbers, then Save · next learner'], try: ['/binder/observations', 'Try it now'] },
    { id: 'classnote', kind: 'steps', title: 'One class note for every learner', minutes: 2, steps: ['On Observations, open "One note for the class"', 'Write or dictate what happened, naming learners', 'Check each suggested entry: nothing is saved until you confirm', 'Save the ones you agree with'], try: ['/binder/observations', 'Try it now'] },
    { id: 'bands', kind: 'article', title: 'What do the A³ bands mean?', minutes: 2 },
    { id: 'concern', kind: 'steps', title: 'Log a concern about a child', minutes: 1, steps: ["Open the learner's page", 'Tap Log a concern', 'Write what you saw and heard, in the child\'s words where you can', 'Send: it goes to the safeguarding lead at once, never as a draft'], try: ['/binder/learners', 'Open Learners'] },
    { id: 'report', kind: 'steps', title: 'Draft and share a quarter report', minutes: 2, steps: ['After the quarter closes, open Reports', 'Draft the rest from data', 'Read and rewrite each one, then Finalize (it locks)', 'Share with family: they get it with a plain-language guide'], try: ['/binder/reports', 'Open Reports'] },
    { id: 'offline', kind: 'article', title: 'Working offline', minutes: 1, body: ['The web app needs a connection: what you save goes straight to the school\'s server.', 'Logging offline on a class tablet, with sync when you\'re back online, comes with the mobile app.', 'If the connection drops while you write, keep the page open: your text stays in the form, so you can save it once the connection is back.'] },
    { id: 'versions', kind: 'article', title: 'Rule versions', minutes: 1, body: ['The scoring rules (band cut-offs, criteria, observation dropdowns) are data, not code: the school changes them on Quarters.', 'Each change becomes a new version. A closed quarter keeps the version it was scored with, so old scores never move.'] },
];

export function BinderHelp() {
    const [q, setQ] = useState('');
    const [open, setOpen] = useState<string | null>(null);
    const [panel, setPanel] = useState<'it' | 'bug' | null>(null);
    const guides = GUIDES.filter((g) => !q.trim() || `${g.title} ${(g.steps ?? []).join(' ')} ${(g.body ?? []).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()));
    const guide = GUIDES.find((g) => g.id === open);
    return (
        <div className="p-6 max-w-3xl space-y-4">
            <PageHeader icon={<LifeBuoy className="w-5 h-5 text-primary" />} title="Help" subtitle="Short guides, school IT support, and a problem report that never includes learner data" />
            {guide ? <GuideView g={guide} onBack={() => setOpen(null)} /> : <>
                <Field label="Search help"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search help…" className={inputCls} /></Field>
                <section aria-label="Quick guides" className={cn(cardCls, 'divide-y divide-border')}>
                    {guides.length === 0 ? <p className="p-3 text-sm text-muted-foreground">No guide matches. Message school IT below.</p> : guides.map((g) => (
                        <button key={g.id} onClick={() => setOpen(g.id)} className="w-full text-left p-3 flex items-center gap-3 hover:bg-muted/40">
                            {g.kind === 'steps' ? <ListChecks className="w-4 h-4 text-primary" /> : <BookOpen className="w-4 h-4 text-primary" />}
                            <span className="flex-1"><span className="block text-sm text-foreground">{g.title}</span><span className="block text-xs text-muted-foreground">{g.kind === 'steps' ? 'Step-by-step' : 'Guide'} · {g.minutes} min</span></span>
                            <ChevronRight className="w-4 h-4 text-muted-foreground" />
                        </button>
                    ))}
                </section>
                <section aria-label="Get help" className={cn(cardCls, 'divide-y divide-border')}>
                    <button onClick={() => setPanel(panel === 'it' ? null : 'it')} className="w-full text-left p-3 flex items-center gap-3 hover:bg-muted/40"><MessageSquare className="w-4 h-4 text-primary" /><span className="flex-1"><span className="block text-sm text-foreground">Message school IT support</span><span className="block text-xs text-muted-foreground">Replies within 1 school day</span></span></button>
                    <button onClick={() => setPanel(panel === 'bug' ? null : 'bug')} className="w-full text-left p-3 flex items-center gap-3 hover:bg-muted/40"><Bug className="w-4 h-4 text-primary" /><span className="flex-1"><span className="block text-sm text-foreground">Report a problem</span><span className="block text-xs text-muted-foreground">Adds the app version, no learner data</span></span></button>
                </section>
                {panel === 'it' && <ItChat onClose={() => setPanel(null)} />}
                {panel === 'bug' && <ReportProblem onDone={() => setPanel(null)} />}
                <section aria-label="Worried about a child's safety?" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 space-y-1">
                    <h2 className="text-sm font-semibold text-foreground flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-destructive" /> Worried about a child's safety?</h2>
                    <p className="text-sm text-foreground">Don't use support. <a href="/binder/learners" className="text-primary hover:underline">Log a concern</a> on the learner's page, or call the guidance office now.</p>
                </section>
                <ProblemReports />
            </>}
        </div>
    );
}

/** #61 / #62: steps you can follow and try, or a short written guide. */
function GuideView({ g, onBack }: { g: Guide; onBack: () => void }) {
    const { rules } = useBinderRules();
    return (
        <article aria-label={g.title} className={cn(cardCls, 'p-4 space-y-3')}>
            <button onClick={onBack} className="text-xs text-muted-foreground hover:text-foreground">← Help · {g.minutes} min</button>
            <h2 className="text-base font-semibold text-foreground">{g.title}</h2>
            {g.steps && <ol className="space-y-2">{g.steps.map((s, i) => <li key={i} className="flex gap-3 text-sm text-foreground"><span className="w-6 h-6 rounded-full bg-primary/10 text-primary grid place-items-center text-xs font-semibold shrink-0">{i + 1}</span>{s}</li>)}</ol>}
            {g.body?.map((p, i) => <p key={i} className="text-sm text-foreground">{p}</p>)}
            {g.id === 'bands' && (rules ? <Bands rules={rules} /> : <Loader2 className="w-4 h-4 animate-spin text-primary" />)}
            {g.try && <a href={g.try[0]} className={btnPrimary}>{g.try[1]} →</a>}
            {g.kind === 'steps' && <p className="text-xs text-muted-foreground">Short videos with English and Filipino captions are on the way; until then these steps match the screens.</p>}
        </article>
    );
}
/** #62: the bands in plain words, with the school's own cut-offs and a worked example. */
function Bands({ rules }: { rules: any }) {
    const n = rules.criteria.aptitude.length, max = n * rules.scale_max;
    const example = Array.from({ length: n }, (_, i) => (i === 0 ? rules.scale_max : Math.max(1, rules.scale_max - 1)));
    const sum = example.reduce((a: number, b: number) => a + b, 0), pct = Math.round((sum / max) * 100);
    const band = pct >= rules.bands.proficient_min_pct ? 'Proficient' : pct >= rules.bands.approaching_min_pct ? 'Approaching' : 'Beginner';
    return (
        <div className="space-y-2 text-sm text-foreground">
            <p>Each dimension (Aptitude, Attitude, Academic) has {n} criteria rated 1 to {rules.scale_max}. We add them up and divide by {max}.</p>
            <dl className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-success/10 p-2"><dt className="font-semibold text-success">Proficient</dt><dd>{rules.bands.proficient_min_pct}% and up</dd></div>
                <div className="rounded-lg bg-warning/10 p-2"><dt className="font-semibold text-warning">Approaching</dt><dd>{rules.bands.approaching_min_pct} to {rules.bands.proficient_min_pct - 1}%</dd></div>
                <div className="rounded-lg bg-destructive/10 p-2"><dt className="font-semibold text-destructive">Beginner</dt><dd>Below {rules.bands.approaching_min_pct}%</dd></div>
            </dl>
            <p>Example: ratings {example.join(', ')} = {sum} of {max} = <b>{pct}%</b>, {band}.</p>
            <p><b>A band describes the evidence, not the child.</b> It never sets a personality or a safeguarding profile. Cut-offs can change with a new rule version; old scores keep the version they used.</p>
        </div>
    );
}

/** #63: the platform's support chat, with the warning that learner details don't belong in support. */
function ItChat({ onClose }: { onClose: () => void }) {
    return (
        <section aria-label="Message school IT" className="space-y-2">
            <p className="rounded-lg bg-warning/10 p-3 text-sm text-foreground">Please don't write learner names or concerns here. For a child's safety, use Log a concern.</p>
            <div className="relative h-[28rem]"><CustomerSupportPanel onClose={onClose} /></div>
        </section>
    );
}

const SCREENS: Option[] = [['Today', 'Today'], ['Observations', 'Log observations'], ['Learners', 'Learners'], ['Portfolio', 'Portfolio'], ['Reports', 'Reports'], ['Pacing', 'Pacing'], ['Family app', 'Family app'], ['Other', 'Somewhere else']];
/** #64: what happened and where; the app adds its version and browser. Learners' names are removed before it's stored. */
function ReportProblem({ onDone }: { onDone: () => void }) {
    const [f, setF] = useState({ screen: 'Observations', what: '' });
    const [sent, setSent] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const browser = typeof navigator === 'undefined' ? '' : navigator.userAgent.slice(0, 300);
    const send = async () => {
        try { setSent((await gql(`mutation($i:JSON!){ reportBinderProblem(input:$i) }`, { i: { ...f, app_version: 'web', browser, page: document.referrer ? new URL(document.referrer).pathname : null } })).reportBinderProblem.what); } catch (e: any) { setError(e.message); }
    };
    if (sent != null) return <section className={cn(cardCls, 'p-4 space-y-2')}><p className="text-sm text-success"><Check className="inline w-4 h-4" /> Sent to school IT. This is what they see:</p><p className="text-sm text-foreground rounded bg-muted p-2">{sent}</p><button onClick={onDone} className={btnGhost}>Close</button></section>;
    return (
        <section aria-label="Report a problem" className={cn(cardCls, 'p-4 space-y-3')}>
            <Field label="Where did it happen?"><Select value={f.screen} onChange={(v) => setF({ ...f, screen: v })} options={SCREENS} /></Field>
            <Field label="What happened?"><textarea value={f.what} onChange={(e) => setF({ ...f, what: e.target.value })} rows={4} className={inputCls} /></Field>
            <ul className="text-xs space-y-0.5">
                <li className="text-foreground">✓ Web app · {browser.split(') ')[0].slice(0, 80)})</li>
                <li className="text-foreground">✓ Learners' names in your text are replaced with [learner] before it's stored</li>
                <li className="text-muted-foreground">✕ No learner records or notes are attached</li>
            </ul>
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={send} disabled={!f.what.trim()} className={btnPrimary}>Send report</button><button onClick={onDone} className={btnGhost}>Cancel</button></div>
        </section>
    );
}
/** For school IT (rank 90): the reports, without learner data. Hidden for everyone else. */
function ProblemReports() {
    const [rows, setRows] = useState<any[] | null>(null);
    useEffect(() => { gql(`{ binderProblemReports }`).then((r) => setRows(r.binderProblemReports)).catch(() => setRows(null)); }, []);
    if (!rows) return null;
    const status = async (id: string, s: string) => { try { setRows((await gql(`mutation($id:ID!,$s:String!){ setBinderProblemStatus(id:$id, status:$s) }`, { id, s })).setBinderProblemStatus); } catch { /* the list stays as it was */ } };
    return (
        <section aria-label="Problem reports" className={cn(cardCls, 'p-4 space-y-2')}>
            <h2 className="text-sm font-semibold text-foreground">Problem reports <span className="text-muted-foreground font-normal">· for school IT</span></h2>
            {rows.length === 0 ? <p className="text-sm text-muted-foreground">None.</p> : rows.map((r) => (
                <div key={r.id} className={cn('border-t border-border first:border-t-0 pt-2 text-sm', r.status === 'resolved' && 'opacity-60')}>
                    <div className="flex justify-between gap-2"><span className="text-foreground"><b>{r.screen}</b> · {r.by} · {fmtDay(r.created_at)}</span><button onClick={() => status(r.id, r.status === 'open' ? 'resolved' : 'open')} className={btnGhost}>{r.status === 'open' ? 'Mark resolved' : 'Reopen'}</button></div>
                    <p className="text-foreground whitespace-pre-line">{r.what}</p>
                    <p className="text-xs text-muted-foreground">{r.app_version} · {r.browser?.slice(0, 120)}</p>
                </div>
            ))}
        </section>
    );
}
