// Log a concern (mockup #70) and what happens after (#71). It always sends at once: never a draft, never held for
// review. It asks first whether a child is in danger right now, and for the child's exact words. The sender sees who
// received it and when they opened it, can add more, and can't edit or delete what was sent.
import { useState } from 'react';
import { Loader2, Send, Phone, Check, X, Plus } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, cardCls, type Option } from './shared';

const ROLE: Record<string, string> = { counselor: 'Guidance counselor', safeguarding_lead: 'Safeguarding lead', backup_lead: 'Backup safeguarding lead', administrator: 'Administrator' };
const PLACES = ['Classroom', 'Playground', 'Canteen', 'Hallway', 'Online', 'Arrival or pick-up', 'Other'];
type Sent = { id: string; reference: string; flag: string | null; sent_at: string; recipients: { name: string; role: string; seen_at: string | null }[] };
const nowLocal = () => { const d = new Date(); return new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

export function ConcernForm({ learners, learnerId, onClose }: { learners?: Option[]; learnerId?: string; onClose: () => void }) {
    const [who, setWho] = useState(learnerId ?? '');
    const [danger, setDanger] = useState<boolean | null>(null);
    const [what, setWhat] = useState('');
    const [words, setWords] = useState('');
    const [when, setWhen] = useState(nowLocal);
    const [place, setPlace] = useState('Classroom');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState<Sent | null>(null);
    const send = async () => {
        if (!who || !what.trim() || danger === null) return setError('Answer the first question, pick the learner and say what you saw or heard.');
        setBusy(true); setError(null);
        try {
            setSent((await gql(`mutation($i:JSON!){ logBinderConcern(input:$i) }`, { i: { learner_id: who, in_danger: danger, what: what.trim(), child_words: words.trim() || null, happened_at: new Date(when).toISOString(), place } })).logBinderConcern);
        } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    if (sent) return <ConcernSent sent={sent} onClose={onClose} />;
    return (
        <section aria-label="Log a concern" className={cn(cardCls, 'p-4 space-y-3 border-destructive/40')}>
            <div className="flex items-start justify-between gap-2">
                <div>
                    <h2 className="text-sm font-semibold text-foreground">Log a concern</h2>
                    <p className="text-xs text-muted-foreground">Goes at once to Guidance and the safeguarding lead. It is never saved as a draft.</p>
                </div>
                <button onClick={onClose} aria-label="Close" className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
            </div>
            <div role="group" aria-label="Is a child in danger right now?" className="rounded-lg bg-destructive/10 p-3 space-y-2">
                <p className="text-sm font-semibold text-foreground">Is a child in danger right now?</p>
                <div className="flex gap-2">
                    <button type="button" aria-pressed={danger === true} onClick={() => setDanger(true)} className={cn('px-3 py-1.5 text-sm rounded-md border', danger === true ? 'bg-destructive text-white border-destructive' : 'border-border text-foreground')}>Yes</button>
                    <button type="button" aria-pressed={danger === false} onClick={() => setDanger(false)} className={cn('px-3 py-1.5 text-sm rounded-md border', danger === false ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-foreground')}>No</button>
                </div>
                {danger && <p className="text-sm text-destructive flex items-center gap-1.5"><Phone className="w-4 h-4" /> Call the guidance office first, then log it here. It raises a safety flag that must be answered within the hour.</p>}
            </div>
            {learners && <Field label="Learner *"><select value={who} onChange={(e) => setWho(e.target.value)} className={inputCls}><option value="">— Who —</option>{learners.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>}
            <Field label="What did you see or hear? *"><textarea rows={3} maxLength={5000} value={what} onChange={(e) => setWhat(e.target.value)} className={inputCls} /></Field>
            <Field label="If the child told you something, their exact words"><textarea rows={2} maxLength={2000} value={words} onChange={(e) => setWords(e.target.value)} placeholder="“…”" className={inputCls} /></Field>
            <div className="grid grid-cols-2 gap-3">
                <Field label="When"><input type="datetime-local" value={when} max={nowLocal()} onChange={(e) => setWhen(e.target.value)} className={inputCls} /></Field>
                <Field label="Where"><select value={place} onChange={(e) => setPlace(e.target.value)} className={inputCls}>{PLACES.map((p) => <option key={p}>{p}</option>)}</select></Field>
            </div>
            <p className="text-xs text-muted-foreground">Don't question the child further or promise to keep it secret. The counselor takes it from here.</p>
            <ErrorBanner message={error} />
            <button onClick={send} disabled={busy} className={cn(btnPrimary, 'bg-destructive hover:bg-destructive/90')}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />} Send now</button>
        </section>
    );
}

/** #71: who received it and when they opened it; more can be added, nothing sent can be changed. */
export function ConcernSent({ sent, onClose }: { sent: Sent; onClose: () => void }) {
    const [recipients, setRecipients] = useState(sent.recipients);
    const [more, setMore] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const refresh = () => gql(`query($id:ID!){ binderConcern(id:$id) }`, { id: sent.id }).then((d) => setRecipients(d.binderConcern.recipients)).catch(() => {});
    const add = async () => {
        try { await gql(`mutation($id:ID!,$t:String!){ addToBinderConcern(id:$id, text:$t) }`, { id: sent.id, t: more }); setMore(null); setNote('Added. The recipients were told.'); } catch (e: any) { setNote(e.message); }
    };
    return (
        <section aria-label="Concern sent" className={cn(cardCls, 'p-4 space-y-3')}>
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2"><Check className="w-4 h-4 text-success" /> Concern sent</h2>
            <p className="text-xs text-muted-foreground">Reference {sent.reference} · {new Date(sent.sent_at).toLocaleString()}{sent.flag && ` · safety flag ${sent.flag} raised`}</p>
            <ul className="space-y-1">
                {recipients.map((r) => <li key={r.name + r.role} className="flex justify-between text-sm"><span className="text-foreground">{r.name} <span className="text-xs text-muted-foreground">· {ROLE[r.role] ?? r.role}</span></span><span className={cn('text-xs', r.seen_at ? 'text-success' : 'text-muted-foreground')}>{r.seen_at ? 'Seen' : 'Notified'}</span></li>)}
            </ul>
            <p className="text-xs text-muted-foreground">The counselor reviews it today and may ask you a question. You won't see the full record, but you'll get any strategies for class.</p>
            {more === null ? <button onClick={() => setMore('')} className={btnGhost}><Plus className="w-3 h-3" /> Add more information</button> : (
                <div className="space-y-2">
                    <textarea aria-label="More information" rows={2} value={more} onChange={(e) => setMore(e.target.value)} className={inputCls} />
                    <div className="flex gap-2"><button onClick={add} disabled={!more.trim()} className={btnPrimary}>Add</button><button onClick={() => setMore(null)} className={btnGhost}>Cancel</button></div>
                </div>
            )}
            {note && <p className="text-xs text-muted-foreground">{note}</p>}
            <div className="flex gap-2"><button onClick={refresh} className={btnGhost}>Refresh</button><button onClick={onClose} className={btnPrimary}>Done</button></div>
        </section>
    );
}
