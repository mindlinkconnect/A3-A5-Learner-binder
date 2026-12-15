// #42 Privacy & my data, for staff: ask for a copy, a correction or a deletion of your own data, and follow each request
// to the end (the data protection officer answers within 15 working days). Sending asks for your password again. The
// same requests as the family app's, about yourself rather than a child. The mobile app's my-privacy screen, on the web.
import { useEffect, useState } from 'react';
import { Check, Loader2, ShieldCheck } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner } from '@tracker/ui/components/erp/_shared.tsx';
import { useStepUp } from '@tracker/ui/components/auth/StepUp.tsx';
import { Field, cardCls, fmtDay } from './shared';

type Kind = 'copy' | 'correction' | 'deletion';
type Req = { id: string; kind: Kind; status: string; created_at: string; due_on: string; messages: { from: string; text: string; at: string }[] };
const KIND: Record<Kind, string> = { copy: 'A copy of my data', correction: 'A correction', deletion: 'A deletion' };
const STATUS: Record<string, string> = { received: 'Received', preparing: 'Being prepared', ready: 'Ready', done: 'Done', refused: 'Refused', cancelled: 'Cancelled' };
const COPY_PARTS = ['Profile and account', 'Sign-in history', 'Observations and notes I wrote', 'CE modules and coaching notes'];
const DELETE_PARTS = ['Profile photo and display name', 'Sign-in history', 'Notification history'];

export function MyDataPanel() {
    const step = useStepUp();
    const [rows, setRows] = useState<Req[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [kind, setKind] = useState<Kind | null>(null);
    const [parts, setParts] = useState<string[]>([]);
    const [format, setFormat] = useState<'pdf' | 'zip'>('pdf');
    const [f, setF] = useState({ record: '', wrong: '', correct: '', note: '' });
    const [sent, setSent] = useState<string | null>(null);
    const load = () => gql(`{ binderMyDataRequests }`).then((d) => { setRows(d.binderMyDataRequests); setError(null); }).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const toggle = (p: string) => setParts((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]));
    const open = (k: Kind) => { setKind(k); setParts(k === 'copy' ? [...COPY_PARTS] : []); setF({ record: '', wrong: '', correct: '', note: '' }); setSent(null); setError(null); };
    const send = async () => {
        if (!kind) return;
        setBusy(true); setError(null);
        const input = kind === 'copy' ? { kind, include: parts, format } : kind === 'correction' ? { kind, record: f.record, wrong: f.wrong, correct: f.correct || null } : { kind, items: parts, note: f.note || null };
        try {
            const r = ((await step.run(() => gql(`mutation($i:JSON!){ requestMyData(input:$i) }`, { i: input }))) as any).requestMyData;
            setSent(`Sent. The data protection officer answers by ${fmtDay(r.due_on)}.`); setKind(null); load();
        } catch (e: any) { if (e.message !== 'Cancelled') setError(e.message); } finally { setBusy(false); }
    };
    const chips = (list: string[]) => <div className="flex gap-2 flex-wrap">{list.map((p) => <button key={p} type="button" aria-pressed={parts.includes(p)} onClick={() => toggle(p)} className={cn('px-2.5 py-1.5 text-xs rounded-md border', parts.includes(p) ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-foreground hover:bg-muted')}>{p}</button>)}</div>;
    const blocked = kind === 'correction' ? !f.record.trim() || !f.wrong.trim() : kind === 'copy' ? parts.length === 0 : parts.length === 0 && !f.note.trim();
    return (
        <section aria-label="Privacy and my data" className={cn(cardCls, 'p-4 space-y-3')}>
            {step.dialog}
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" /> Privacy & my data</h2>
            <p className="text-xs text-muted-foreground">Your own data at this school: ask for a copy, a correction or a deletion. The data protection officer answers within 15 working days; some records must be kept by law.</p>
            {sent && <p role="status" className="text-sm text-success"><Check className="inline w-4 h-4" /> {sent}</p>}
            <ErrorBanner message={error} />
            {!kind ? (
                <div className="flex gap-2 flex-wrap">{(Object.keys(KIND) as Kind[]).map((k) => <button key={k} onClick={() => open(k)} className={btnGhost}>Ask for {KIND[k].toLowerCase()}</button>)}</div>
            ) : (
                <div className="rounded-lg border border-primary/40 p-3 space-y-3">
                    <h3 className="text-sm font-medium text-foreground">{KIND[kind]}</h3>
                    {kind === 'copy' && <>
                        <Field label="Include">{chips(COPY_PARTS)}</Field>
                        <div role="group" aria-label="Format" className="inline-flex rounded-lg border border-border overflow-hidden text-xs">{([['pdf', 'PDF summary'], ['zip', 'Full files (ZIP)']] as const).map(([k, l]) => <button key={k} aria-pressed={format === k} onClick={() => setFormat(k)} className={cn('px-2.5 py-1', format === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>{l}</button>)}</div>
                    </>}
                    {kind === 'correction' && <>
                        <Field label="Which record?"><input value={f.record} onChange={(e) => setF({ ...f, record: e.target.value })} maxLength={100} placeholder="Profile, a class list, a CE record…" className={inputCls} /></Field>
                        <Field label="What is wrong?"><textarea value={f.wrong} onChange={(e) => setF({ ...f, wrong: e.target.value })} maxLength={1000} rows={2} className={inputCls} /></Field>
                        <Field label="Correct value (optional)"><input value={f.correct} onChange={(e) => setF({ ...f, correct: e.target.value })} maxLength={500} className={inputCls} /></Field>
                        <p className="text-xs text-muted-foreground">Facts like names and dates are corrected. A colleague's professional note isn't rewritten, but your view is added beside it.</p>
                    </>}
                    {kind === 'deletion' && <>
                        <Field label="Delete">{chips(DELETE_PARTS)}</Field>
                        <Field label="Anything else? (optional)"><textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={1000} rows={2} className={inputCls} /></Field>
                        <p className="text-xs text-muted-foreground">Kept by law or school policy: employment records, observations of learners and reports you signed, and the audit log. Nothing is deleted until the data protection officer approves.</p>
                    </>}
                    <p className="text-xs text-muted-foreground">🔒 Sending asks for your password again.</p>
                    <div className="flex gap-2">
                        <button onClick={send} disabled={busy || blocked} className={btnPrimary}>{busy && <Loader2 className="w-3 h-3 animate-spin" />} Send request</button>
                        <button onClick={() => setKind(null)} className={btnGhost}>Cancel</button>
                    </div>
                </div>
            )}
            {!rows ? (!error && <Loader2 className="w-4 h-4 animate-spin text-primary" />) : rows.length === 0 ? <p className="text-sm text-muted-foreground">No requests yet.</p> : rows.map((r) => <RequestRow key={r.id} r={r} onChanged={load} />)}
        </section>
    );
}

/** One request: where it is, the messages with the DPO, a reply, and cancelling while it's open. */
function RequestRow({ r, onChanged }: { r: Req; onChanged: () => void }) {
    const [body, setBody] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const closed = ['done', 'refused', 'cancelled'].includes(r.status);
    const act = async (cancel: boolean) => {
        if (cancel && !confirm('Cancel this request?')) return;
        setBusy(true); setError(null);
        try { await gql(`mutation($id:ID!,$b:String,$c:Boolean){ messageMyDataRequest(id:$id, body:$b, cancel:$c) }`, { id: r.id, b: cancel ? null : body.trim(), c: cancel }); setBody(''); onChanged(); }
        catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    return (
        <div className="border-t border-border pt-2 space-y-1">
            <p className="text-sm text-foreground">{KIND[r.kind] ?? r.kind} · <b>{STATUS[r.status] ?? r.status}</b> <span className="text-xs text-muted-foreground">· requested {fmtDay(r.created_at)}{closed ? '' : ` · answer due ${fmtDay(r.due_on)}`}</span></p>
            {r.messages.map((m, i) => <p key={i} className={cn('text-sm rounded-lg px-2 py-1 text-foreground', m.from === 'dpo' ? 'bg-primary/10' : 'bg-muted')}><span className="text-xs text-muted-foreground">{m.from === 'dpo' ? 'Data protection officer' : 'You'} · {fmtDay(m.at)}: </span>{m.text}</p>)}
            <ErrorBanner message={error} />
            {!closed && <div className="flex gap-2">
                <input aria-label="Reply to the data protection officer" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} placeholder="Reply to the data protection officer…" className={inputCls} />
                <button onClick={() => act(false)} disabled={busy || !body.trim()} className={btnGhost}>Send</button>
                <button onClick={() => act(true)} disabled={busy} className={btnGhost}>Cancel request</button>
            </div>}
        </div>
    );
}
