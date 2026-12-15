// The portfolio (mockup #7, #45; backend binder/evidence.ts). Teachers capture evidence as they work, a photo, a voice
// note, a video or a scanned main-lesson book, tag it to a subject, an A3 criterion and the quarter's theme, and approve
// drafts. Files are private: the server stores them encrypted and hands out links that expire after 10 minutes.
import { useEffect, useRef, useState } from 'react';
import { Images, Loader2, Camera, Mic, Square, Check, X, Pencil, Trash2, FileText, Share2 } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { api } from '@tracker/ui/lib/api.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { DIMENSIONS, SUBJECTS, Field, Select, cardCls, fmtDay, useBinderRules, type Option } from './shared';

type Evidence = {
    id: string; learner_id: string; learner_name: string; title: string; description: string | null; subject: string | null; criterion: string | null; theme: string | null;
    status: string; mime_type: string; file_name: string; scan_status: string; by: string; approved_by: string | null; mine: boolean; url: string; created_at: string; shared_at?: string | null; from_home?: boolean; ask_at_home?: string | null;
    /** What the family said about this piece once it was shared with them (#37). */
    replies?: { id: string; body: string; at: string; by: string }[];
};
type ClassRow = { id: string; name: string; is_active: boolean };
const MAX_MB = 100;
const base = () => String(api.defaults.baseURL ?? '').replace(/\/+$/, '');
const criterionLabel = (c: string | null) => (c ? `${c.split(':')[0].charAt(0).toUpperCase()}${c.split(':')[0].slice(1)} · ${c.split(':').slice(1).join(':')}` : null);

/** Uploads one file for a learner: the server checks access first, then the bytes stream in. */
export async function uploadEvidence(file: File, meta: Record<string, unknown>) {
    if (file.size > MAX_MB * 1024 * 1024) throw new Error(`${file.name} is over ${MAX_MB} MB`);
    const t = await gql(`mutation($i:JSON!){ startBinderEvidenceUpload(input:$i) }`, { i: { ...meta, file_name: file.name, mime_type: file.type || null, size: file.size } });
    try {
        const r = await api.post(t.startBinderEvidenceUpload.url, file, { headers: { 'Content-Type': 'application/octet-stream' } });
        return r.data as { id: string };
    } catch (e: any) { throw new Error(e?.response?.data?.error ?? e.message); }
}

/** Record a voice note in the browser (MediaRecorder), as a file ready to upload. */
function useVoiceNote(onDone: (f: File) => void) {
    const rec = useRef<MediaRecorder | null>(null);
    const [on, setOn] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const start = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const r = new MediaRecorder(stream);
            const parts: Blob[] = [];
            r.ondataavailable = (e) => parts.push(e.data);
            r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); const type = r.mimeType || 'audio/webm'; onDone(new File(parts, `voice-note.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type })); };
            r.start(); rec.current = r; setOn(true); setError(null);
        } catch { setError("The microphone isn't available here. Attach a recording instead."); }
    };
    const stop = () => { rec.current?.stop(); setOn(false); };
    return { on, start, stop, error };
}

/** Capture to portfolio (#7): a file or a voice note, what the teacher saw, and its tags. Saved as a draft. */
export function CaptureForm({ learners, fixedLearner, classId, onSaved, onCancel }: { learners: Option[]; fixedLearner?: string; classId?: string; onSaved: () => void; onCancel: () => void }) {
    const { rules } = useBinderRules();
    const [learner, setLearner] = useState(fixedLearner ?? '');
    const [file, setFile] = useState<File | null>(null);
    const [f, setF] = useState({ title: '', description: '', subject: '', criterion: '' });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const voice = useVoiceNote(setFile);
    const criteria: Option[] = rules ? DIMENSIONS.flatMap(([d, l]) => rules.criteria[d].map((c): Option => [`${d}:${c}`, `${l} · ${c}`])) : [];
    // #7 Voice note or typed words → a draft observation (Whisper, then the Binder's AI if on). The teacher edits it before saving.
    const [drafting, setDrafting] = useState(false);
    const [heard, setHeard] = useState<{ text: string; ai: boolean } | null>(null);
    const audio = file?.type.startsWith('audio/') ? file : null;
    const draft = async () => {
        setDrafting(true); setError(null);
        try {
            const input = f.description.trim() ? { text: f.description.trim() } : { audio: await new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => fail(r.error); r.readAsDataURL(audio!); }) };
            const r = (await gql(`mutation($l:ID!,$i:JSON!){ draftBinderCapture(learner_id:$l, input:$i) }`, { l: learner, i: { ...input, lang: 'en-US' } })).draftBinderCapture;
            setHeard({ text: r.transcript, ai: r.ai });
            setF({ ...f, description: r.draft?.text ?? r.transcript, criterion: r.draft?.criterion ?? f.criterion });
        } catch (e: any) { setError(e.message); } finally { setDrafting(false); }
    };
    const save = async () => {
        if (!learner || !file) return setError('Pick the learner and add a photo, voice note, video or PDF.');
        setBusy(true); setError(null);
        try {
            await uploadEvidence(file, { learner_id: learner, class_id: classId ?? null, title: f.title.trim() || null, description: f.description.trim() || null, subject: f.subject || null, criterion: f.criterion || null });
            onSaved();
        } catch (e: any) { setError(e.message); setBusy(false); }
    };
    return (
        <section aria-label="New evidence" className={cn(cardCls, 'p-4 space-y-3 border-primary/40')}>
            <h2 className="text-sm font-semibold text-foreground">New evidence</h2>
            <div className="grid sm:grid-cols-2 gap-3">
                {!fixedLearner && <Field label="Learner *"><Select value={learner} onChange={setLearner} options={learners} empty="— Pick —" /></Field>}
                <Field label="Title"><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Pond diagram" className={inputCls} /></Field>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
                <label className={cn(btnGhost, 'cursor-pointer')}><Camera className="w-3 h-3" /> Photo, video or file
                    <input type="file" accept="image/*,audio/*,video/*,application/pdf" capture="environment" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                </label>
                {!voice.on ? <button type="button" onClick={voice.start} className={btnGhost}><Mic className="w-3 h-3" /> Record a voice note</button>
                    : <button type="button" onClick={voice.stop} className={cn(btnGhost, 'text-destructive')}><Square className="w-3 h-3" /> Stop recording</button>}
                {file && <span className="text-xs text-muted-foreground">{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</span>}
            </div>
            {voice.error && <p className="text-xs text-warning">{voice.error}</p>}
            <Field label="What you saw"><textarea rows={3} maxLength={2000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Lia labeled four pond animals and explained why frogs need both water and land." className={inputCls} /></Field>
            {learner && (f.description.trim() || audio) && (
                <div className="flex items-center gap-2 flex-wrap">
                    <button type="button" onClick={draft} disabled={drafting} className={btnGhost}>{drafting ? <Loader2 className="w-3 h-3 animate-spin" /> : '✦'} Draft from {f.description.trim() ? 'my words' : 'the voice note'}</button>
                    <span className="text-[11px] text-muted-foreground">AI drafts words only. It never scores or labels a child.</span>
                </div>
            )}
            {heard && <p className="text-xs text-muted-foreground">Heard: "{heard.text}"{heard.ai ? ' · ✦ Draft: check and edit it before saving' : ' · AI is off for the Binder: your words are above to edit.'}</p>}
            <div role="group" aria-label="Subject">
                <span className="text-xs text-muted-foreground mb-1 block">Subject</span>
                <div className="flex gap-2 flex-wrap">{SUBJECTS.map((s) => <button key={s} type="button" aria-pressed={f.subject === s} onClick={() => setF({ ...f, subject: f.subject === s ? '' : s })} className={cn('px-2.5 py-1.5 text-xs rounded-md border', f.subject === s ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-foreground hover:bg-muted')}>{s}</button>)}</div>
            </div>
            <Field label="A³ criterion it shows" className="max-w-md"><Select value={f.criterion} onChange={(v) => setF({ ...f, criterion: v })} options={criteria} empty="— None —" /></Field>
            <p className="text-xs text-muted-foreground">Saved as a draft, tagged with this quarter's theme. It joins the portfolio once a teacher approves it.</p>
            <ErrorBanner message={error} />
            <div className="flex gap-2">
                <button onClick={save} disabled={busy} className={btnPrimary}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Save draft</button>
                <button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /> Cancel</button>
            </div>
        </section>
    );
}

/** Evidence cards: the file, its words and tags, and approve / edit / remove. */
export function EvidenceGrid({ rows, onChange }: { rows: Evidence[]; onChange: () => void }) {
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState<string | null>(null);
    // #8 "Ask Lia": sharing first offers a question the family can ask at home (optional).
    const [sharing, setSharing] = useState<string | null>(null);
    const [question, setQuestion] = useState('');
    const act = async (q: string, v: Record<string, unknown>, ask?: string) => {
        if (ask && !confirm(ask)) return;
        try { await gql(q, v); onChange(); } catch (e: any) { setError(e.message); }
    };
    if (!rows.length) return <p className="text-sm text-muted-foreground">No evidence yet.</p>;
    return (
        <>
            <ErrorBanner message={error} />
            <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {rows.map((e) => (
                    <li key={e.id} className={cn(cardCls, 'overflow-hidden flex flex-col')}>
                        <Preview e={e} />
                        <div className="p-3 space-y-1.5 flex-1 flex flex-col">
                            {editing === e.id ? <EditForm e={e} onDone={() => { setEditing(null); onChange(); }} onCancel={() => setEditing(null)} /> : (
                                <>
                                    <div className="flex items-start justify-between gap-2">
                                        <b className="text-sm text-foreground">{e.title}</b>
                                        <span className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0', e.status === 'approved' ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning')}>{e.status === 'approved' ? 'Approved' : 'Draft · review'}</span>
                                    </div>
                                    <p className="text-xs text-muted-foreground">{e.from_home && <span className="mr-1.5 rounded-full bg-primary/10 px-1.5 py-0.5 font-medium text-primary">🏠 From home</span>}{e.learner_name} · {fmtDay(e.created_at)} · {e.by}</p>
                                    {e.description && <p className="text-sm text-foreground">{e.description}</p>}
                                    {e.shared_at && e.ask_at_home && <p className="text-xs font-medium text-primary">💬 Ask at home: "{e.ask_at_home}"</p>}
                                    {!!e.replies?.length && (
                                        <ul aria-label="Family replies" className="space-y-1">
                                            {e.replies.map((x) => <li key={x.id} className="rounded-lg bg-muted px-2.5 py-1.5 text-sm text-foreground">{x.body}<span className="block text-[11px] text-muted-foreground">{x.by} · {fmtDay(x.at)}</span></li>)}
                                        </ul>
                                    )}
                                    {sharing === e.id && (
                                        <div className="space-y-1.5">
                                            <Field label="A question for home (optional)"><input value={question} maxLength={200} onChange={(x) => setQuestion(x.target.value)} placeholder="Which animal would you add?" className={inputCls} autoFocus /></Field>
                                            <p className="text-xs text-muted-foreground">The family sees it with the piece.</p>
                                            <div className="flex gap-1">
                                                <button onClick={async () => { await act(`mutation($id:ID!,$s:Boolean!,$a:String){ shareBinderEvidence(id:$id, share:$s, ask:$a) }`, { id: e.id, s: true, a: question.trim() || null }); setSharing(null); setQuestion(''); }} className={btnPrimary}><Share2 className="w-3 h-3" /> Share</button>
                                                <button onClick={() => setSharing(null)} className={btnGhost}><X className="w-3 h-3" /> Cancel</button>
                                            </div>
                                        </div>
                                    )}
                                    <p className="flex flex-wrap gap-1">{[e.subject, criterionLabel(e.criterion), e.theme].filter(Boolean).map((t) => <span key={t} className="text-[11px] rounded bg-muted px-1.5 py-0.5 text-muted-foreground">{t}</span>)}</p>
                                    <div className="flex gap-1 pt-1 mt-auto">
                                        {e.status === 'draft' && <button onClick={() => act(`mutation($id:ID!){ approveBinderEvidence(id:$id) }`, { id: e.id })} className={btnGhost}><Check className="w-3 h-3" /> Approve</button>}
                                        {e.status === 'approved' && sharing !== e.id && <button onClick={() => { if (e.shared_at) act(`mutation($id:ID!,$s:Boolean!){ shareBinderEvidence(id:$id, share:$s) }`, { id: e.id, s: false }, `Stop sharing "${e.title}" with the family?`); else { setSharing(e.id); setQuestion(e.ask_at_home ?? ''); } }} aria-pressed={!!e.shared_at} className={cn(btnGhost, e.shared_at && 'text-success')}><Share2 className="w-3 h-3" /> {e.shared_at ? 'Shared with family' : 'Share with family'}</button>}
                                        <button onClick={() => setEditing(e.id)} aria-label={`Edit ${e.title}`} className={btnGhost}><Pencil className="w-3 h-3" /></button>
                                        {e.mine && <button onClick={() => act(`mutation($id:ID!){ deleteBinderEvidence(id:$id) }`, { id: e.id }, `Remove "${e.title}" from the portfolio?`)} aria-label={`Remove ${e.title}`} className={btnGhost}><Trash2 className="w-3 h-3" /></button>}
                                    </div>
                                </>
                            )}
                        </div>
                    </li>
                ))}
            </ul>
            <p className="text-xs text-muted-foreground">Files are private; links expire after 10 minutes. Reload the page to open them again.</p>
        </>
    );
}

function Preview({ e }: { e: Evidence }) {
    const src = base() + e.url;
    if (e.mime_type.startsWith('image/') && e.mime_type !== 'image/heic') return <img src={src} alt={e.title} className="w-full h-40 object-cover bg-muted" loading="lazy" />;
    if (e.mime_type.startsWith('audio/')) return <audio controls src={src} className="w-full p-2" aria-label={`Voice note: ${e.title}`} />;
    if (e.mime_type.startsWith('video/')) return <video controls src={src} className="w-full h-40 bg-black" aria-label={e.title} />;
    return <a href={`${src}&download=1`} className="h-24 grid place-items-center bg-muted text-sm text-primary hover:underline"><span className="flex items-center gap-1.5"><FileText className="w-4 h-4" /> {e.file_name}</span></a>;
}

function EditForm({ e, onDone, onCancel }: { e: Evidence; onDone: () => void; onCancel: () => void }) {
    const { rules } = useBinderRules();
    const [f, setF] = useState({ title: e.title, description: e.description ?? '', subject: e.subject ?? '', criterion: e.criterion ?? '' });
    const [error, setError] = useState<string | null>(null);
    const criteria: Option[] = rules ? DIMENSIONS.flatMap(([d, l]) => rules.criteria[d].map((c): Option => [`${d}:${c}`, `${l} · ${c}`])) : [];
    const save = async () => {
        try { await gql(`mutation($id:ID!,$i:JSON!){ updateBinderEvidence(id:$id, input:$i) }`, { id: e.id, i: { ...f, description: f.description || null, subject: f.subject || null, criterion: f.criterion || null } }); onDone(); } catch (x: any) { setError(x.message); }
    };
    return (
        <div className="space-y-2">
            <Field label="Title"><input value={f.title} onChange={(x) => setF({ ...f, title: x.target.value })} className={inputCls} /></Field>
            <Field label="What you saw"><textarea rows={3} value={f.description} onChange={(x) => setF({ ...f, description: x.target.value })} className={inputCls} /></Field>
            <Field label="Subject"><input value={f.subject} onChange={(x) => setF({ ...f, subject: x.target.value })} className={inputCls} /></Field>
            <Field label="A³ criterion"><Select value={f.criterion} onChange={(v) => setF({ ...f, criterion: v })} options={criteria} empty="— None —" /></Field>
            <ErrorBanner message={error} />
            <div className="flex gap-1"><button onClick={save} className={btnPrimary}><Check className="w-3 h-3" /> Save</button><button onClick={onCancel} className={btnGhost}><X className="w-3 h-3" /></button></div>
        </div>
    );
}

/** /binder/portfolio (#45): the evidence of the classes you teach, with capture (#7). */
export function BinderPortfolio() {
    const [classes, setClasses] = useState<ClassRow[] | null>(null);
    const [classId, setClassId] = useState('');
    const [status, setStatus] = useState('');
    const [rows, setRows] = useState<Evidence[] | null>(null);
    const [roster, setRoster] = useState<Option[]>([]);
    const [capturing, setCapturing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        gql(`{ binderClasses }`).then((d) => { const mine = (d.binderClasses as ClassRow[]).filter((c) => c.is_active); setClasses(mine); if (mine.length === 1) setClassId(mine[0].id); }).catch((e) => setError(e.message));
    }, []);
    const load = () => gql(`query($c:ID,$s:String){ binderEvidence(class_id:$c, status:$s) }`, { c: classId || null, s: status || null }).then((d) => setRows(d.binderEvidence)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [classId, status]);
    useEffect(() => {
        setRoster([]);
        if (classId) gql(`query($id:ID!){ binderClass(id:$id) }`, { id: classId }).then((d) => setRoster(d.binderClass.learners.map((l: any): Option => [l.learner_id, l.name]))).catch(() => {});
    }, [classId]);
    return (
        <div className="p-6 max-w-6xl space-y-4">
            <PageHeader icon={<Images className="w-5 h-5 text-primary" />} title="Portfolio" subtitle="Photos, voice notes, videos and main-lesson books, captured as you teach and approved before they count" />
            <ErrorBanner message={error} />
            <div className="flex items-end gap-3 flex-wrap">
                {classes && classes.length > 0 && <Field label="Class" className="w-56"><Select value={classId} onChange={setClassId} options={classes.map((c) => [c.id, c.name] as const)} empty="All my learners" /></Field>}
                <Field label="Status" className="w-44"><Select value={status} onChange={setStatus} options={[['draft', 'Drafts to review'], ['approved', 'Approved']]} empty="All" /></Field>
                {!capturing && classId && <button onClick={() => setCapturing(true)} className={btnPrimary}><Camera className="w-3 h-3" /> Capture evidence</button>}
            </div>
            {capturing && <CaptureForm learners={roster} classId={classId} onSaved={() => { setCapturing(false); load(); }} onCancel={() => setCapturing(false)} />}
            {!rows ? <Loader2 className="w-5 h-5 animate-spin text-primary" /> : <EvidenceGrid rows={rows} onChange={load} />}
        </div>
    );
}

/** A learner's Portfolio tab. */
export function PortfolioTab({ learnerId }: { learnerId: string }) {
    const [rows, setRows] = useState<Evidence[] | null>(null);
    const [closed, setClosed] = useState(false);
    const [capturing, setCapturing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($l:ID){ binderEvidence(learner_id:$l) }`, { l: learnerId }).then((d) => setRows(d.binderEvidence)).catch((e) => (e.message === 'Learner not found' ? setClosed(true) : setError(e.message)));
    useEffect(() => { load(); }, [learnerId]);
    if (closed) return <p className="text-sm text-muted-foreground">Open to this learner's teachers and care team.</p>;
    return (
        <div className="space-y-4">
            <ErrorBanner message={error} />
            {!capturing ? <button onClick={() => setCapturing(true)} className={btnGhost}><Camera className="w-3 h-3" /> Capture evidence</button>
                : <CaptureForm learners={[]} fixedLearner={learnerId} onSaved={() => { setCapturing(false); load(); }} onCancel={() => setCapturing(false)} />}
            {!rows ? <Loader2 className="w-5 h-5 animate-spin text-primary" /> : <EvidenceGrid rows={rows} onChange={load} />}
        </div>
    );
}
