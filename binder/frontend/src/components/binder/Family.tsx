// The family app (docs/BINDER-PLAN.md W5; backend binder/family.ts, forms.ts, conferences.ts). A guardian sees only their
// own children: the child's week (#53, #8) with an English/Filipino toggle (#114), the privacy notice before anything else
// (#28), the calendar and conference booking (#54, #109), forms to read and sign (#55, #75-77), and privacy & data (#65-69).
import { useEffect, useRef, useState } from 'react';
import { Loader2, House, CalendarDays, FileSignature, ShieldCheck, Check, X, Lock } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { api } from '@tracker/ui/lib/api.ts';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, Select, cardCls, fmtDay, type Option } from './shared';
import { useStepUp } from '@tracker/ui/components/auth/StepUp.tsx';
import { Explain } from './Reports';
import { DevicesPanel } from './Devices';

type Lang = 'en' | 'fil';
type Child = { learner_id: string; first_name: string; grade: string | null; class_name: string | null; teacher: string | null; relationship: string; new_items: number; needs_privacy_notice: boolean };
const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** The words families read, in English and Filipino (#114). Form texts come translated from the server. */
const T = {
    en: { week: "This week", stories: 'Stories from class', noStories: 'No stories shared yet this term.', quarter: 'Last quarter', noQuarter: 'The first quarter report comes when the quarter closes.', toSign: 'Waiting for you', open: 'Open', aptitude: 'Strengths', attitude: 'How they learn', academic: 'Schoolwork', proficient: 'Doing well', approaching: 'Getting there', beginner: 'Just starting' },
    fil: { week: 'Ngayong linggo', stories: 'Mga kuwento mula sa klase', noStories: 'Wala pang naibahaging kuwento ngayong termino.', quarter: 'Nakaraang quarter', noQuarter: 'Darating ang unang ulat kapag natapos ang quarter.', toSign: 'Naghihintay sa inyo', open: 'Buksan', aptitude: 'Mga kalakasan', attitude: 'Paraan ng pagkatuto', academic: 'Mga aralin', proficient: 'Mahusay', approaching: 'Papalapit na', beginner: 'Nagsisimula pa lang' },
} as const;
const FORM_NAMES: Record<string, string> = { mlcat: 'MLCAT wellbeing check-in', photos: 'Photos in the portfolio', class_updates: 'Photos in class updates', trips: 'Field trips', privacy: 'Privacy notice', profile: 'Learner profile' };

/** The chosen language, remembered on this device only. */
export function useLang(): [Lang, (l: Lang) => void] {
    const [lang, set] = useState<Lang>(() => { try { return localStorage.getItem('family-lang') === 'fil' ? 'fil' : 'en'; } catch { return 'en'; } });
    return [lang, (l) => { set(l); try { localStorage.setItem('family-lang', l); } catch { /* private mode */ } }];
}
function LangToggle({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
    return (
        <div role="group" aria-label="Language" className="inline-flex rounded-lg border border-border overflow-hidden text-xs">
            {([['en', 'English'], ['fil', 'Filipino']] as const).map(([k, l]) => <button key={k} aria-pressed={lang === k} onClick={() => setLang(k)} className={cn('px-2.5 py-1', lang === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>{l}</button>)}
        </div>
    );
}

/** The parent's children (from familyHome) and which one is open, kept in ?child= so links can point at one. */
function useChildren() {
    const [home, setHome] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [child, setChildId] = useState<string | null>(() => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('child')));
    const load = () => gql(`{ familyHome }`).then((d) => setHome(d.familyHome)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const pick = (id: string) => { setChildId(id); const p = new URLSearchParams(window.location.search); p.set('child', id); window.history.replaceState(null, '', `?${p}`); };
    const children: Child[] = home?.children ?? [];
    const current = children.find((c) => c.learner_id === child) ?? children[0] ?? null;
    return { home, error, children, current, pick, reload: load };
}
function ChildPicker({ children, current, pick }: { children: Child[]; current: Child | null; pick: (id: string) => void }) {
    if (children.length < 2) return null;
    return <div role="tablist" aria-label="Child" className="flex gap-1">{children.map((c) => <button key={c.learner_id} role="tab" aria-selected={current?.learner_id === c.learner_id} onClick={() => pick(c.learner_id)} className={cn('px-3 py-1.5 rounded-full text-sm border', current?.learner_id === c.learner_id ? 'border-primary bg-primary/10 text-foreground font-medium' : 'border-border text-muted-foreground')}>{c.first_name}</button>)}</div>;
}
/** Loading, errors, a paused link and no children look the same on every family page. */
function Gate({ c, children }: { c: ReturnType<typeof useChildren>; children: (child: Child) => React.ReactNode }) {
    if (!c.home) return c.error ? <ErrorBanner message={c.error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    if (!c.current) return <p className={cn(cardCls, 'p-4 text-sm text-muted-foreground')}>{c.home.paused ? 'Your access to the family app is paused. Please contact the school office.' : 'No children are linked to your account yet. The school sends an invite when they are.'}</p>;
    return <>{children(c.current)}</>;
}

// ================= home and the child's week (#53, #8, #114) =================
export function FamilyHome() {
    const c = useChildren();
    const [lang, setLang] = useLang();
    return (
        <div className="p-6 max-w-4xl space-y-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
                <PageHeader icon={<House className="w-5 h-5 text-primary" />} title="My children" subtitle="Stories from class, reports and forms, shared by the school" />
                <LangToggle lang={lang} setLang={setLang} />
            </div>
            <Gate c={c}>{(child) => (
                <>
                    <ChildPicker children={c.children} current={child} pick={c.pick} />
                    <div className={cn(cardCls, 'p-4')}>
                        <b className="text-foreground">{child.first_name}</b>
                        <p className="text-xs text-muted-foreground">{[child.grade, child.class_name, child.teacher && `Teacher: ${child.teacher}`].filter(Boolean).join(' · ')}</p>
                    </div>
                    {child.needs_privacy_notice
                        ? <PrivacyNotice child={child} lang={lang} onDone={c.reload} />
                        : <Week child={child} lang={lang} conferences={c.home.conferences.filter((x: any) => x.learner_id === child.learner_id)} />}
                </>
            )}</Gate>
        </div>
    );
}

const base = () => String(api.defaults.baseURL ?? '').replace(/\/+$/, '');
const R = {
    en: { reply: 'Reply to the teacher…', send: 'Send', you: 'You', replyNote: 'The teacher sees your reply.', ask: 'Ask', share: 'Share a moment from home', sent: "Moments you've sent", withTeacher: 'With the teacher', inPortfolio: 'In the portfolio', remove: 'Remove', removeQ: "Remove this photo? Your child's teacher won't see it any more, and it leaves the portfolio." },
    fil: { reply: 'Sumagot sa guro…', send: 'Ipadala', you: 'Ikaw', replyNote: 'Makikita ng guro ang sagot mo.', ask: 'Tanungin si', share: 'Magbahagi ng sandali mula sa bahay', sent: 'Mga sandaling naipadala mo', withTeacher: 'Nasa guro', inPortfolio: 'Nasa portfolio na', remove: 'Alisin', removeQ: 'Alisin ang larawang ito? Hindi na ito makikita ng guro, at aalisin ito sa portfolio.' },
} as const;

/** #37 The family's replies to a story, and a box to add one; the child's teachers are told. */
function Replies({ story, lang }: { story: any; lang: Lang }) {
    const t = R[lang];
    const [rows, setRows] = useState<{ id: string; body: string; at: string; by: string; mine: boolean }[]>(story.replies ?? []);
    const [body, setBody] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const send = async () => {
        setBusy(true); setError(null);
        try { const r = (await gql(`mutation($e:ID!,$b:String!){ replyToFamilyStory(evidence_id:$e, body:$b) }`, { e: story.id, b: body.trim() })).replyToFamilyStory; setRows((x) => [...x, r]); setBody(''); }
        catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    return (
        <div className="space-y-1.5 pt-1">
            {rows.map((r) => <p key={r.id} className={cn('text-sm rounded-lg px-2.5 py-1.5 max-w-[88%]', r.mine ? 'ml-auto bg-primary/10' : 'bg-muted', 'text-foreground')}>{r.body}<span className="block text-[11px] text-muted-foreground">{r.mine ? t.you : r.by} · {fmtDay(r.at)}</span></p>)}
            <ErrorBanner message={error} />
            <div className="flex gap-2">
                <input aria-label={t.reply} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t.reply} maxLength={1000} className={inputCls} />
                <button onClick={send} disabled={busy || !body.trim()} className={btnGhost}>{busy && <Loader2 className="w-3 h-3 animate-spin" />} {t.send}</button>
            </div>
            {rows.length === 0 && <p className="text-[11px] text-muted-foreground">{t.replyNote}</p>}
        </div>
    );
}

/** #8 A parent sends a photo of their own child to the teacher; it arrives in the portfolio as a draft marked from home. */
function MomentForm({ child, lang, onSent }: { child: Child; lang: Lang; onSent: () => void }) {
    const [open, setOpen] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    const [f, setF] = useState({ title: '', note: '' });
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [preview, setPreview] = useState<string | null>(null);
    useEffect(() => { if (!file) return setPreview(null); const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u); }, [file]);
    const send = async () => {
        if (!file) return;
        setBusy(true); setError(null);
        try {
            if (file.size > 100 * 1024 * 1024) throw new Error('The photo is over 100 MB');
            const t = (await gql(`mutation($i:JSON!){ startFamilyMomentUpload(input:$i) }`, { i: { learner_id: child.learner_id, title: f.title.trim() || null, note: f.note.trim() || null, file_name: file.name, mime_type: file.type || 'image/jpeg', size: file.size } })).startFamilyMomentUpload;
            await api.post(t.url, file, { headers: { 'Content-Type': 'application/octet-stream' } }).catch((e) => { throw new Error(e?.response?.data?.error ?? e.message); });
            setFile(null); setF({ title: '', note: '' }); setDone(true); onSent();
        } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    if (!open) return <button onClick={() => { setOpen(true); setDone(false); }} className={btnGhost}>📷 {R[lang].share}</button>;
    return (
        <section aria-label={R[lang].share} className={cn(cardCls, 'p-4 space-y-3')}>
            <h2 className="text-sm font-semibold text-foreground">📷 {R[lang].share}</h2>
            {done && <p role="status" className="text-sm text-success"><Check className="inline w-4 h-4" /> Sent to {child.first_name}'s teacher. They'll look at it and may add it to the portfolio.</p>}
            <p className="text-xs text-muted-foreground">A photo of {child.first_name} learning at home goes to their teacher. Only {child.first_name}, please: not other children.</p>
            <label className={cn(btnGhost, 'cursor-pointer')}>Choose a photo<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
            {preview && <img src={preview}alt="The photo to send" className="max-h-56 rounded-lg bg-muted object-contain" />}
            <Field label="Title (optional)"><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={200} className={inputCls} /></Field>
            <Field label="What happened? (optional)"><textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={1000} rows={2} className={inputCls} /></Field>
            <ErrorBanner message={error} />
            <div className="flex gap-2">
                <button onClick={send} disabled={busy || !file} className={btnPrimary}>{busy && <Loader2 className="w-3 h-3 animate-spin" />} Send to the teacher</button>
                <button onClick={() => setOpen(false)} className={btnGhost}>Close</button>
            </div>
        </section>
    );
}

function Week({ child, lang, conferences }: { child: Child; lang: Lang; conferences: any[] }) {
    const [w, setW] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`query($l:ID!){ familyWeek(learner_id:$l) }`, { l: child.learner_id }).then((d) => setW(d.familyWeek)).catch((e) => setError(e.message));
    useEffect(() => { setW(null); load(); }, [child.learner_id]);
    const remove = async (id: string) => { if (!confirm(R[lang].removeQ)) return; try { await gql(`mutation($id:ID!){ removeFamilyMoment(id:$id) }`, { id }); load(); } catch (e: any) { setError(e.message); } };
    const t = T[lang], r = R[lang];
    if (!w) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    return (
        <div className="space-y-4">
            {w.to_sign.length > 0 && (
                <section aria-label={t.toSign} className="rounded-xl border border-warning/40 bg-warning/5 p-4 space-y-1">
                    <h2 className="text-sm font-semibold text-foreground">{t.toSign}</h2>
                    {w.to_sign.map((f: any) => <a key={f.consent_id} href={`/family/forms?child=${child.learner_id}&form=${f.consent_id}`} className="flex justify-between text-sm text-foreground hover:underline"><span><FileSignature className="inline w-3.5 h-3.5 mr-1" />{FORM_NAMES[f.type] ?? f.type}</span><span className="text-primary">{t.open} →</span></a>)}
                </section>
            )}
            <FamilyReports child={child} lang={lang} />
            {conferences.length > 0 && <p className={cn(cardCls, 'p-3 text-sm text-foreground')}>🗓 Conference {conferences.map((x) => when(x.starts_at)).join(', ')} · <a href={`/family/calendar?child=${child.learner_id}`} className="text-primary hover:underline">Calendar</a></p>}
            <section aria-label={t.stories} className="space-y-2">
                <h2 className="text-sm font-semibold text-foreground">{t.stories}</h2>
                {w.stories.length === 0 ? <p className="text-sm text-muted-foreground">{t.noStories}</p> : (
                    <ul className="grid sm:grid-cols-2 gap-3">{w.stories.map((s: any) => (
                        <li key={s.id} className={cn(cardCls, 'overflow-hidden')}>
                            {s.mime_type.startsWith('image/') && <img src={`${base()}${s.url}`} alt={s.title} className="w-full h-44 object-cover bg-muted" />}
                            {s.mime_type.startsWith('audio/') && <audio controls src={`${base()}${s.url}`} className="w-full p-2" />}
                            <div className="p-3 space-y-1">
                                <b className="text-sm text-foreground">{s.title}</b>
                                {s.description && <p className="text-sm text-foreground">{s.description}</p>}
                                {s.ask && <p className="text-sm font-medium text-primary">💬 {r.ask} {child.first_name}: "{s.ask}"</p>}
                                <p className="text-xs text-muted-foreground">{[s.subject, s.theme, fmtDay(s.at)].filter(Boolean).join(' · ')}</p>
                                <Replies story={s} lang={lang} />
                            </div>
                        </li>
                    ))}</ul>
                )}
            </section>
            <section aria-label={t.quarter} className={cn(cardCls, 'p-4 space-y-2')}>
                <h2 className="text-sm font-semibold text-foreground">{t.quarter}{w.quarter && ` · ${w.quarter.label}`}</h2>
                {!w.quarter ? <p className="text-sm text-muted-foreground">{t.noQuarter}</p> : (
                    <dl className="grid sm:grid-cols-3 gap-2">{(['aptitude', 'attitude', 'academic'] as const).map((d) => (
                        <div key={d} className="rounded-lg bg-muted/50 p-2"><dt className="text-xs text-muted-foreground">{t[d]}</dt><dd className="text-sm font-medium text-foreground">{w.quarter.bands[d] ? t[w.quarter.bands[d] as 'proficient'] ?? w.quarter.bands[d] : '—'}</dd></div>
                    ))}</dl>
                )}
            </section>
            <MomentForm child={child} lang={lang} onSent={load} />
            {w.moments?.length > 0 && (
                <section aria-label={r.sent} className={cn(cardCls, 'p-4 space-y-2')}>
                    <h2 className="text-sm font-semibold text-foreground">{r.sent}</h2>
                    <ul className="divide-y divide-border">{w.moments.map((m: any) => (
                        <li key={m.id} className="flex gap-3 py-2 items-start">
                            <img src={`${base()}${m.url}`} alt={m.title} className="w-14 h-14 rounded-lg object-cover bg-muted" />
                            <div className="flex-1 min-w-0">
                                <b className="text-sm text-foreground">{m.title}</b>
                                {m.note && <p className="text-xs text-muted-foreground line-clamp-2">{m.note}</p>}
                                <p className="text-xs text-muted-foreground">{fmtDay(m.at)} · <span className={m.status === 'approved' ? 'text-success font-medium' : ''}>{m.status === 'approved' ? `✓ ${r.inPortfolio}` : r.withTeacher}</span></p>
                            </div>
                            <button onClick={() => remove(m.id)} aria-label={`${r.remove} ${m.title}`} className={cn(btnGhost, 'text-destructive')}>{r.remove}</button>
                        </li>
                    ))}</ul>
                </section>
            )}
        </div>
    );
}

/** Shared quarter reports, each with a plain-language guide in the family's language (#116). */
function FamilyReports({ child, lang }: { child: Child; lang: Lang }) {
    const [rows, setRows] = useState<any[]>([]);
    const [open, setOpen] = useState<string | null>(null);
    const [r, setR] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`query($l:ID!){ familyReports(learner_id:$l) }`, { l: child.learner_id }).then((d) => setRows(d.familyReports)).catch(() => setRows([])); }, [child.learner_id]);
    useEffect(() => { setR(null); if (open) gql(`query($id:ID!,$lang:String){ familyReport(id:$id, lang:$lang) }`, { id: open, lang }).then((d) => setR(d.familyReport)).catch((e) => setError(e.message)); }, [open, lang]);
    if (!rows.length) return null;
    const t = lang === 'fil' ? { title: 'Mga ulat', strengths: 'Mga kalakasan', next: 'Susunod na hakbang', explain: 'Paliwanag ng ulat', book: 'Mag-book ng usapan' } : { title: 'Reports', strengths: 'Strengths', next: 'Next steps', explain: 'Explain this report', book: 'Book a conference' };
    return (
        <section aria-label={t.title} className={cn(cardCls, 'p-4 space-y-2')}>
            <h2 className="text-sm font-semibold text-foreground">{t.title}</h2>
            <div className="flex gap-2 flex-wrap">{rows.map((x) => <button key={x.id} aria-pressed={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)} className={cn('px-3 py-1.5 rounded-lg text-sm border', open === x.id ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground')}>{x.term_label}</button>)}</div>
            <ErrorBanner message={error} />
            {open && !r && !error && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
            {r && (
                <div className="space-y-3">
                    <div><h3 className="text-xs font-medium text-muted-foreground">{t.strengths}</h3><p className="text-sm text-foreground whitespace-pre-line">{r.strengths}</p></div>
                    <div><h3 className="text-xs font-medium text-muted-foreground">{t.next}</h3><p className="text-sm text-foreground whitespace-pre-line">{r.next_steps}</p></div>
                    {r.showcase && <p className="text-sm text-foreground">⭐ {r.showcase.title}{r.showcase.reflection && ` · "${r.showcase.reflection}"`}</p>}
                    <div className="rounded-lg bg-primary/5 border border-primary/20 p-3 space-y-2"><h3 className="text-sm font-semibold text-foreground">{t.explain}</h3><Explain ex={r.explain} lang={lang} /></div>
                    <a href={`/family/calendar?child=${child.learner_id}`} className={btnGhost}>{t.book}</a>
                </div>
            )}
        </section>
    );
}

/** #28: read the notice, then free choices for photos, nothing pre-ticked. Shown before the child's week. */
function PrivacyNotice({ child, lang, onDone }: { child: Child; lang: Lang; onDone: () => void }) {
    const [notice, setNotice] = useState<any>(null);
    const [f, setF] = useState({ name: '', consent: false, photos: false, class_updates: false });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`query($l:ID!,$lang:String){ familyPrivacy(learner_id:$l, lang:$lang) }`, { l: child.learner_id, lang }).then((d) => setNotice(d.familyPrivacy.notice)).catch((e) => setError(e.message)); }, [child.learner_id, lang]);
    const sign = async () => {
        setBusy(true); setError(null);
        try { await gql(`mutation($l:ID!,$i:JSON!){ signFamilyPrivacyNotice(learner_id:$l, input:$i) }`, { l: child.learner_id, i: { ...f, lang } }); onDone(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    if (!notice) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    return (
        <section aria-label={notice.title} className={cn(cardCls, 'p-4 space-y-3')}>
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-primary" /> {notice.title}</h2>
            <p className="text-xs text-muted-foreground">Before you see {child.first_name}'s learning, please read how the school uses it.</p>
            {notice.sections.map((s: any) => <div key={s.heading}><h3 className="text-sm font-medium text-foreground">{s.heading}</h3><p className="text-sm text-foreground">{s.body}</p></div>)}
            <fieldset className="space-y-2 border-t border-border pt-3">
                <legend className="text-sm font-medium text-foreground">Your choices (you can change these later in Privacy & data)</legend>
                <label className="flex gap-2 text-sm text-foreground"><input type="checkbox" checked={f.photos} onChange={(e) => setF({ ...f, photos: e.target.checked })} /> Photos and voice of {child.first_name} may be in the portfolio shared with me</label>
                <label className="flex gap-2 text-sm text-foreground"><input type="checkbox" checked={f.class_updates} onChange={(e) => setF({ ...f, class_updates: e.target.checked })} /> Photos of {child.first_name} may be in class updates other families see</label>
            </fieldset>
            <Field label="Your full name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" className={inputCls} /></Field>
            <label className="flex gap-2 text-sm text-foreground"><input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} /> {notice.consent}</label>
            <ErrorBanner message={error} />
            <button onClick={sign} disabled={busy || !f.consent || !f.name.trim()} className={btnPrimary}>{busy && <Loader2 className="w-3 h-3 animate-spin" />} Continue</button>
        </section>
    );
}

// ================= calendar and booking (#54, #109) =================
/**
 * #54 Subscribe a calendar app to the school calendar. The link is private: anyone with it sees the dates, so
 * "Make a new link" stops the old one. Opened as webcal:// so the calendar app subscribes and keeps it up to date.
 */
function AddToCalendar() {
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const link = async (renew = false) => `${base() || window.location.origin}${(await gql(`mutation($r:Boolean){ familyCalendarLink(renew:$r) }`, { r: renew })).familyCalendarLink.path}`;
    const run = (f: () => Promise<void>) => async () => { setBusy(true); setError(null); setNote(null); try { await f(); } catch (e: any) { setError(e.message); } finally { setBusy(false); } };
    const add = run(async () => { window.location.href = (await link()).replace(/^https?:/, 'webcal:'); setNote('If no calendar app opened, use "Copy the link" and add it in your calendar as a subscription ("From URL").'); });
    const copy = run(async () => { await navigator.clipboard.writeText(await link()); setNote('Copied. In your calendar app, add a calendar "From URL" and paste the link.'); });
    const renew = run(async () => { if (!confirm('Make a new link? The old one stops working.')) return; await link(true); setNote('Done. The old link stopped working: add the calendar again with the new one.'); });
    return (
        <section aria-label="Add to my calendar" className={cn(cardCls, 'p-4 space-y-2')}>
            <h2 className="text-sm font-semibold text-foreground">📲 Add to my calendar</h2>
            <p className="text-xs text-muted-foreground">Conferences, check-ins, forms due and quarter dates appear in your own calendar and stay up to date.</p>
            <ErrorBanner message={error} />
            {note && <p role="status" className="text-sm text-success"><Check className="inline w-4 h-4" /> {note}</p>}
            <div className="flex gap-2 flex-wrap">
                <button onClick={add} disabled={busy} className={btnPrimary}>{busy && <Loader2 className="w-3 h-3 animate-spin" />} Add to my calendar</button>
                <button onClick={copy} disabled={busy} className={btnGhost}>Copy the link</button>
            </div>
            <p className="text-xs text-muted-foreground">The link is private: anyone who has it can see these dates. <button onClick={renew} className="text-primary hover:underline">Make a new link</button> if it was shared by mistake.</p>
        </section>
    );
}

export function FamilyCalendar() {
    const c = useChildren();
    const [items, setItems] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => { gql(`{ familyCalendar }`).then((d) => setItems(d.familyCalendar)).catch((e) => setError(e.message)); c.reload(); };
    useEffect(() => { gql(`{ familyCalendar }`).then((d) => setItems(d.familyCalendar)).catch((e) => setError(e.message)); }, []);
    const cancel = async (id: string) => { if (!confirm('Cancel this conference booking?')) return; try { await gql(`mutation($id:ID!){ cancelFamilyConference(id:$id) }`, { id }); load(); } catch (e: any) { setError(e.message); } };
    return (
        <div className="p-6 max-w-4xl space-y-4">
            <PageHeader icon={<CalendarDays className="w-5 h-5 text-primary" />} title="Calendar" subtitle="Conferences, check-ins, forms due and school dates for the next two months" />
            <ErrorBanner message={error} />
            <Gate c={c}>{(child) => (
                <>
                    <AddToCalendar />
                    <section aria-label="Coming up"className={cn(cardCls, 'p-4 space-y-1')}>
                        <h2 className="text-sm font-semibold text-foreground">Coming up</h2>
                        {!items ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : items.length === 0 ? <p className="text-sm text-muted-foreground">Nothing in the next two months.</p> : items.map((x, i) => (
                            <p key={i} className="text-sm text-foreground border-t border-border first:border-t-0 py-1.5"><span className="text-xs text-muted-foreground w-36 inline-block">{x.kind === 'school' || x.kind === 'deadline' ? fmtDay(x.at) : when(x.at)}</span> {x.title}{x.who && ` · ${x.who}`} <span className="text-xs text-muted-foreground">· {x.detail}</span></p>
                        ))}
                    </section>
                    {c.home.conferences.length > 0 && (
                        <section aria-label="Your bookings" className={cn(cardCls, 'p-4 space-y-1')}>
                            <h2 className="text-sm font-semibold text-foreground">Your bookings</h2>
                            {c.home.conferences.map((b: any) => <p key={b.id} className="flex justify-between items-center text-sm text-foreground">{when(b.starts_at)} · {(b.mode ?? '').replace('_', ' ')}<button onClick={() => cancel(b.id)} className={btnGhost}><X className="w-3 h-3" /> Cancel</button></p>)}
                        </section>
                    )}
                    <ChildPicker children={c.children} current={child} pick={c.pick} />
                    <BookConference child={child} onBooked={load} />
                </>
            )}</Gate>
        </div>
    );
}

const MODES: Option[] = [['at_school', 'At school'], ['video', 'Video call'], ['phone', 'Phone']];
function BookConference({ child, onBooked }: { child: Child; onBooked: () => void }) {
    const [slots, setSlots] = useState<any[] | null>(null);
    const [f, setF] = useState({ slot: '', mode: 'at_school', topic: '', language: 'en' });
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);
    const load = () => gql(`query($l:ID!){ familySlots(learner_id:$l) }`, { l: child.learner_id }).then((d) => setSlots(d.familySlots)).catch((e) => setError(e.message));
    useEffect(() => { setSlots(null); setDone(false); load(); }, [child.learner_id]);
    const book = async () => {
        setError(null);
        try { await gql(`mutation($id:ID!,$i:JSON!){ bookFamilyConference(id:$id, input:$i) }`, { id: f.slot, i: { learner_id: child.learner_id, mode: f.mode, topic: f.topic, language: f.language } }); setDone(true); setF({ ...f, slot: '', topic: '' }); load(); onBooked(); } catch (e: any) { setError(e.message); load(); }
    };
    return (
        <section aria-label="Book a conference" className={cn(cardCls, 'p-4 space-y-3')}>
            <h2 className="text-sm font-semibold text-foreground">Book a parent–teacher conference for {child.first_name}</h2>
            {done && <p role="status" className="text-sm text-success"><Check className="inline w-4 h-4" /> Booked. The teacher has been told.</p>}
            <ErrorBanner message={error} />
            {!slots ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : slots.length === 0 ? <p className="text-sm text-muted-foreground">No free times right now. The teacher will open some soon.</p> : (
                <>
                    <fieldset className="flex flex-wrap gap-2"><legend className="sr-only">Time</legend>{slots.map((s) => (
                        <label key={s.id} className={cn('cursor-pointer rounded-lg border px-3 py-1.5 text-sm', f.slot === s.id ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground')}>
                            <input type="radio" name="slot" value={s.id} checked={f.slot === s.id} onChange={() => setF({ ...f, slot: s.id })} className="sr-only" />{when(s.starts_at)} · {s.teacher}{s.room && ` · ${s.room}`}
                        </label>
                    ))}</fieldset>
                    <div className="grid sm:grid-cols-3 gap-3">
                        <Field label="How"><Select value={f.mode} onChange={(v) => setF({ ...f, mode: v })} options={MODES} /></Field>
                        <Field label="Language"><Select value={f.language} onChange={(v) => setF({ ...f, language: v })} options={[['en', 'English'], ['fil', 'Filipino']]} /></Field>
                    </div>
                    <Field label="What would you like to talk about? (optional)"><input value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} maxLength={300} className={inputCls} /></Field>
                    <button onClick={book} disabled={!f.slot} className={btnPrimary}>Book this time</button>
                </>
            )}
        </section>
    );
}

// ================= forms (#55, #75-77) =================
const STATUS_TONE: Record<string, string> = { sent: 'bg-warning/15 text-warning', signed: 'bg-success/15 text-success', declined: 'bg-muted text-muted-foreground', withdrawn: 'bg-muted text-muted-foreground', none: 'bg-muted text-muted-foreground' };
const STATUS_LABEL: Record<string, string> = { sent: 'To sign', signed: 'Signed', declined: 'Declined', withdrawn: 'Withdrawn', none: 'Not asked' };
const Pill = ({ s }: { s: string }) => <span className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-full', STATUS_TONE[s] ?? 'bg-muted')}>{STATUS_LABEL[s] ?? s}</span>;

export function FamilyForms() {
    const c = useChildren();
    const [lang, setLang] = useLang();
    const [open, setOpen] = useState<string | null>(() => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('form')));
    return (
        <div className="p-6 max-w-3xl space-y-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
                <PageHeader icon={<FileSignature className="w-5 h-5 text-primary" />} title="Forms" subtitle="Read each form in full before you sign. A signed form is locked; you can withdraw a consent in Privacy & data" />
                <LangToggle lang={lang} setLang={setLang} />
            </div>
            <Gate c={c}>{(child) => (
                <>
                    <ChildPicker children={c.children} current={child} pick={(id) => { setOpen(null); c.pick(id); }} />
                    {open ? <ReadForm id={open} lang={lang} onBack={() => setOpen(null)} /> : <FormList child={child} lang={lang} onOpen={setOpen} />}
                </>
            )}</Gate>
        </div>
    );
}
function FormList({ child, lang, onOpen }: { child: Child; lang: Lang; onOpen: (id: string) => void }) {
    const [rows, setRows] = useState<any[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`query($l:ID!,$lang:String){ familyForms(learner_id:$l, lang:$lang) }`, { l: child.learner_id, lang }).then((d) => setRows(d.familyForms)).catch((e) => setError(e.message)); }, [child.learner_id, lang]);
    if (!rows) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    if (!rows.length) return <p className="text-sm text-muted-foreground">No forms for {child.first_name} yet.</p>;
    const order = (s: string) => (s === 'sent' ? 0 : 1);
    return (
        <ul className={cn(cardCls, 'divide-y divide-border')}>
            {[...rows].sort((a, b) => order(a.status) - order(b.status)).map((f) => (
                <li key={f.id}><button onClick={() => onOpen(f.id)} className="w-full text-left p-3 flex items-center justify-between gap-2 hover:bg-muted/40">
                    <span><span className="block text-sm text-foreground">{f.title}</span><span className="block text-xs text-muted-foreground">{f.status === 'signed' ? `Signed by ${f.signed_by} · ${fmtDay(f.signed_at)}` : `Sent ${fmtDay(f.sent_at)}`}</span></span><Pill s={f.status} />
                </button></li>
            ))}
        </ul>
    );
}
/** #75: the whole form first; Sign unlocks once the parent has scrolled to the end. #76 sign or decline, #77 signed. */
function ReadForm({ id, lang, onBack }: { id: string; lang: Lang; onBack: () => void }) {
    const [d, setD] = useState<any>(null);
    const [f, setF] = useState({ name: '', consent: false, answer: '' });
    const [read, setRead] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const box = useRef<HTMLDivElement>(null);
    const load = () => gql(`query($id:ID!,$lang:String){ familyForm(id:$id, lang:$lang) }`, { id, lang }).then((r) => setD(r.familyForm)).catch((e) => setError(e.message));
    useEffect(() => { load(); }, [id, lang]);
    const atEnd = () => { const el = box.current; if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 8) setRead(true); };
    useEffect(atEnd, [d]);  // a short form fits without scrolling
    const send = async (decline: boolean) => {
        if (decline && !confirm('Decline this form? The school will be told.')) return;
        setBusy(true); setError(null);
        try { await gql(`mutation($id:ID!,$i:JSON!){ answerFamilyForm(id:$id, input:$i) }`, { id, i: decline ? { decline: true } : { name: f.name, consent: f.consent, lang, answers: d.form.question ? { [d.form.question.key]: f.answer } : {} } }); await load(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    if (!d) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    const q = d.form.question;
    return (
        <section aria-label={d.form.title} className={cn(cardCls, 'p-4 space-y-3')}>
            <button onClick={onBack} className="text-xs text-muted-foreground hover:text-foreground">← All forms</button>
            <h2 className="text-base font-semibold text-foreground flex items-center justify-between gap-2">{d.form.title} <Pill s={d.status} /></h2>
            <div ref={box} onScroll={atEnd} tabIndex={0} aria-label="Form text" className="max-h-80 overflow-y-auto space-y-3 rounded-lg border border-border p-3">
                {d.form.sections.map((s: any) => <div key={s.heading}><h3 className="text-sm font-medium text-foreground">{s.heading}</h3><p className="text-sm text-foreground">{s.body}</p></div>)}
                <p className="text-sm italic text-foreground">{d.form.consent}</p>
            </div>
            {d.status === 'signed' ? (
                <p className="rounded-lg bg-success/10 p-3 text-sm text-foreground"><Lock className="inline w-3.5 h-3.5 mr-1" /> Signed by <b>{d.signed_by}</b> on {when(d.signed_at)}. This form is locked. <span className="block text-xs text-muted-foreground font-mono break-all">Fingerprint {d.fingerprint}</span>
                    {/* #77 A copy for the family: the form as signed, in the language it was signed in, with its fingerprint. */}
                    <button onClick={() => gql(`mutation($id:ID!){ familyFormPdfLink(id:$id) }`, { id: d.id }).then((r) => { const u = `${base()}${r.familyFormPdfLink.path}`; if (!window.open(u, '_blank')) window.location.assign(u); }).catch((e) => setError(e.message))} className={cn(btnGhost, 'mt-2')}>⤓ Save a copy (PDF)</button></p>
            ) : d.status !== 'sent' ? <p className="text-sm text-muted-foreground">This form is closed ({STATUS_LABEL[d.status] ?? d.status}).</p> : (
                <div className="space-y-3">
                    {!read && <p className="text-xs text-muted-foreground">Scroll to the end of the form to sign.</p>}
                    {q && <fieldset className="space-y-1"><legend className="text-sm font-medium text-foreground">{q.label}</legend>{q.options.map((o: string) => <label key={o} className="flex gap-2 text-sm text-foreground"><input type="radio" name="answer" checked={f.answer === o} onChange={() => setF({ ...f, answer: o })} /> {o}</label>)}</fieldset>}
                    <Field label="Type your full name to sign"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" className={inputCls} /></Field>
                    <label className="flex gap-2 text-sm text-foreground"><input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} /> {d.form.consent}</label>
                    <ErrorBanner message={error} />
                    <div className="flex gap-2">
                        <button onClick={() => send(false)} disabled={busy || !read || !f.consent || !f.name.trim() || (q && !f.answer)} className={btnPrimary}>{busy && <Loader2 className="w-3 h-3 animate-spin" />} Sign</button>
                        <button onClick={() => send(true)} disabled={busy} className={btnGhost}>Decline</button>
                    </div>
                </div>
            )}
        </section>
    );
}

// ================= privacy & data (#65-69) =================
const KINDS: Option[] = [['copy', 'A copy of the records'], ['correction', 'Correct something'], ['deletion', 'Delete something']];
const INCLUDE: Option[] = [['learning', 'Learning records'], ['portfolio', 'Portfolio'], ['forms', 'Signed forms'], ['access_log', 'Who has opened the records']];
const REQ_STATUS: Record<string, string> = { received: 'Received', preparing: 'Being prepared', ready: 'Ready', done: 'Done', refused: 'Refused', cancelled: 'Cancelled' };

export function FamilyPrivacy() {
    const c = useChildren();
    const [lang] = useLang();
    return (
        <div className="p-6 max-w-3xl space-y-4">
            <PageHeader icon={<ShieldCheck className="w-5 h-5 text-primary" />} title="Privacy & data" subtitle="Your choices for each child, and requests to the school's data protection officer (Data Privacy Act of 2012)" />
            <Gate c={c}>{(child) => <><ChildPicker children={c.children} current={child} pick={c.pick} /><Privacy child={child} lang={lang} /></>}</Gate>
            <DevicesPanel />
        </div>
    );
}
function Privacy({ child, lang }: { child: Child; lang: Lang }) {
    const [d, setD] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [asking, setAsking] = useState(false);
    const load = () => gql(`query($l:ID!,$lang:String){ familyPrivacy(learner_id:$l, lang:$lang) }`, { l: child.learner_id, lang }).then((r) => setD(r.familyPrivacy)).catch((e) => setError(e.message));
    useEffect(() => { setD(null); load(); }, [child.learner_id, lang]);
    const withdraw = async (x: any) => {
        const ask = x.type === 'mlcat' ? `Withdraw MLCAT consent for ${child.first_name}? Any check-in still to come is cancelled. Support continues in other ways.` : x.type === 'photos' ? `Withdraw photo consent? Photos already shared with you are taken out of ${child.first_name}'s stories.` : 'Withdraw this consent?';
        if (!confirm(ask)) return;
        try { await gql(`mutation($id:ID!){ withdrawFamilyConsent(id:$id) }`, { id: x.consent_id }); load(); } catch (e: any) { setError(e.message); }
    };
    const message = async (id: string, cancel: boolean, body = '') => {
        if (cancel && !confirm('Cancel this request?')) return;
        try { await gql(`mutation($id:ID!,$b:String,$c:Boolean){ messageFamilyRequest(id:$id, body:$b, cancel:$c) }`, { id, b: body || null, c: cancel }); load(); } catch (e: any) { setError(e.message); }
    };
    if (!d) return error ? <ErrorBanner message={error} /> : <Loader2 className="w-5 h-5 animate-spin text-primary" />;
    return (
        <div className="space-y-4">
            <ErrorBanner message={error} />
            <section aria-label="Your choices" className={cn(cardCls, 'p-4 space-y-1')}>
                <h2 className="text-sm font-semibold text-foreground">Your choices for {d.first_name}</h2>
                {d.choices.map((x: any) => (
                    <div key={x.type} className="flex items-center justify-between gap-2 border-t border-border first:border-t-0 py-2">
                        <span className="text-sm text-foreground">{x.title} <Pill s={x.status} />{x.signed_at && <span className="text-xs text-muted-foreground"> · {fmtDay(x.signed_at)}</span>}</span>
                        {x.status === 'signed' && <button onClick={() => withdraw(x)} className={btnGhost}>Withdraw</button>}
                        {x.status === 'sent' && <a href={`/family/forms?child=${child.learner_id}&form=${x.consent_id}`} className="text-sm text-primary hover:underline">Sign →</a>}
                    </div>
                ))}
            </section>
            <section aria-label="Your requests" className={cn(cardCls, 'p-4 space-y-2')}>
                <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-foreground">Your requests</h2>{!asking && <button onClick={() => setAsking(true)} className={btnPrimary}>Make a request</button>}</div>
                {asking && <NewRequest child={child} onDone={() => { setAsking(false); load(); }} onCancel={() => setAsking(false)} />}
                {d.requests.length === 0 ? <p className="text-sm text-muted-foreground">No requests yet. The school answers within 15 working days.</p> : d.requests.map((r: any) => <RequestRow key={r.id} r={r} onMessage={message} />)}
            </section>
        </div>
    );
}
function RequestRow({ r, onMessage }: { r: any; onMessage: (id: string, cancel: boolean, body?: string) => void }) {
    const [reply, setReply] = useState('');
    const closed = ['done', 'refused', 'cancelled'].includes(r.status);
    return (
        <div className="border-t border-border pt-2 space-y-1">
            <p className="text-sm text-foreground">{KINDS.find(([k]) => k === r.kind)?.[1]} · <b>{REQ_STATUS[r.status] ?? r.status}</b> <span className="text-xs text-muted-foreground">· sent {fmtDay(r.created_at)} · answer due {fmtDay(r.due_on)}</span></p>
            {(r.messages ?? []).map((m: any, i: number) => <p key={i} className={cn('text-sm rounded-lg px-2 py-1', m.from === 'dpo' ? 'bg-primary/10 text-foreground' : 'bg-muted text-foreground')}><span className="text-xs text-muted-foreground">{m.from === 'dpo' ? 'School' : 'You'}: </span>{m.text}</p>)}
            {!closed && <div className="flex gap-2">
                <input aria-label="Reply" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write to the school" className={inputCls} />
                <button onClick={() => { onMessage(r.id, false, reply); setReply(''); }} disabled={!reply.trim()} className={btnGhost}>Send</button>
                <button onClick={() => onMessage(r.id, true)} className={btnGhost}>Cancel request</button>
            </div>}
        </div>
    );
}
/** #66-69: what to ask for; the parent confirms it's them (password again) before it is sent. */
function NewRequest({ child, onDone, onCancel }: { child: Child; onDone: () => void; onCancel: () => void }) {
    const { run, dialog } = useStepUp();
    const [f, setF] = useState<any>({ kind: 'copy', include: ['learning'], format: 'pdf', record: '', wrong: '', correct: '', items: [], note: '' });
    const [error, setError] = useState<string | null>(null);
    const [due, setDue] = useState<string | null>(null);
    const toggle = (key: 'include' | 'items', v: string) => setF({ ...f, [key]: f[key].includes(v) ? f[key].filter((x: string) => x !== v) : [...f[key], v] });
    const send = async () => {
        setError(null);
        const input = f.kind === 'copy' ? { kind: 'copy', include: f.include, format: f.format } : f.kind === 'correction' ? { kind: 'correction', record: f.record, wrong: f.wrong, correct: f.correct } : { kind: 'deletion', items: f.items, note: f.note };
        try { const r: any = await run(() => gql(`mutation($l:ID!,$i:JSON!){ requestFamilyData(learner_id:$l, input:$i) }`, { l: child.learner_id, i: input })); setDue(r.requestFamilyData.due_on); }
        catch (e: any) { if (e.message !== 'Cancelled') setError(e.message); }
    };
    if (due) return <div className="rounded-lg bg-success/10 p-3 text-sm text-foreground space-y-2"><p><Check className="inline w-4 h-4" /> Sent. The school will answer by {fmtDay(due)}.</p><button onClick={onDone} className={btnGhost}>Close</button></div>;
    return (
        <div className="rounded-lg border border-primary/40 p-3 space-y-3">
            {dialog}
            <Field label="What do you need?"><Select value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={KINDS} /></Field>
            {f.kind === 'copy' && <>
                <fieldset className="space-y-1"><legend className="text-xs text-muted-foreground">Include</legend>{INCLUDE.map(([k, l]) => <label key={k} className="flex gap-2 text-sm text-foreground"><input type="checkbox" checked={f.include.includes(k)} onChange={() => toggle('include', k)} /> {l}</label>)}</fieldset>
                <Field label="Format"><Select value={f.format} onChange={(v) => setF({ ...f, format: v })} options={[['pdf', 'PDF'], ['zip', 'Files (ZIP)']]} /></Field>
            </>}
            {f.kind === 'correction' && <>
                <Field label="Which record"><input value={f.record} onChange={(e) => setF({ ...f, record: e.target.value })} placeholder="e.g. date of birth, a portfolio caption" className={inputCls} /></Field>
                <Field label="What is wrong"><textarea value={f.wrong} onChange={(e) => setF({ ...f, wrong: e.target.value })} rows={2} className={inputCls} /></Field>
                <Field label="What it should say (optional)"><input value={f.correct} onChange={(e) => setF({ ...f, correct: e.target.value })} className={inputCls} /></Field>
            </>}
            {f.kind === 'deletion' && <>
                <fieldset className="space-y-1"><legend className="text-xs text-muted-foreground">What to delete</legend>{[['photos', 'Photos and voice notes'], ['portfolio', 'Portfolio pieces'], ['other', 'Something else']].map(([k, l]) => <label key={k} className="flex gap-2 text-sm text-foreground"><input type="checkbox" checked={f.items.includes(k)} onChange={() => toggle('items', k)} /> {l}</label>)}</fieldset>
                <Field label="Anything to add (optional)"><textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} rows={2} className={inputCls} /></Field>
                <p className="text-xs text-muted-foreground">Some records must be kept by law (for example enrollment and grades). The school will explain what it can delete.</p>
            </>}
            <ErrorBanner message={error} />
            <div className="flex gap-2"><button onClick={send} className={btnPrimary}>Send request</button><button onClick={onCancel} className={btnGhost}>Cancel</button></div>
        </div>
    );
}

// ================= accept an invite (#34, public) =================
async function publicGql(query: string, variables: Record<string, unknown>) {
    const r = await api.post('/graphql', { query, variables });
    if (r.data.errors) throw new Error(r.data.errors[0]?.message);
    return r.data.data;
}
/** Opened from the invite email. The code only reveals the child's first name; nothing happens until the parent agrees. */
export function FamilyInvite() {
    const code = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('code')?.trim() ?? '' : '';
    const [p, setP] = useState<any>(null);
    const [f, setF] = useState({ first_name: '', last_name: '', password: '', agree: false });
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState<string | null>(code ? null : 'No invite code in this link.');
    useEffect(() => { if (code) publicGql(`query($c:String!){ binderInvitePreview(code:$c) }`, { c: code }).then((d) => setP(d.binderInvitePreview)).catch((e) => setError(e.message)); }, [code]);
    const accept = async () => {
        setBusy(true); setError(null);
        try { await publicGql(`mutation($c:String!,$i:JSON!){ acceptBinderInvite(code:$c, input:$i) }`, { c: code, i: f }); setDone(true); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    return (
        <div className="w-full max-w-md p-8 bg-card border border-border shadow-2xl rounded-3xl space-y-4">
            <div className="flex flex-col items-center gap-2 text-center">
                <div className="p-3 text-primary bg-primary/10 border border-primary/20 rounded-2xl"><House className="w-8 h-8" /></div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">{done ? "You're in" : p ? `Follow ${p.child_first_name}'s learning` : "You've been invited"}</h1>
                {p && !done && <p className="text-sm text-muted-foreground">{p.invited_by ?? 'The school'} at {p.company_name} invited {p.email}. See stories from class, reports and forms.</p>}
            </div>
            {error && <p role="alert" className="text-sm text-destructive text-center">{error}</p>}
            {done ? <a href="/login" className={cn(btnPrimary, 'w-full justify-center')}>Log in to the family app</a> : p && (
                <div className="space-y-3">
                    {p.has_account ? <p className="text-sm text-foreground">You already have an account with {p.email}. Accept, then log in with your usual password.</p> : <>
                        <div className="grid grid-cols-2 gap-2">
                            <Field label="First name"><input value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} autoComplete="given-name" className={inputCls} /></Field>
                            <Field label="Last name"><input value={f.last_name} onChange={(e) => setF({ ...f, last_name: e.target.value })} autoComplete="family-name" className={inputCls} /></Field>
                        </div>
                        <Field label="Choose a password"><input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" className={inputCls} /></Field>
                    </>}
                    <label className="flex gap-2 text-sm text-foreground"><input type="checkbox" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} /> I am {p.child_first_name}'s parent or guardian and I agree to the terms of use.</label>
                    <p className="text-xs text-muted-foreground">Next you'll read the school's privacy notice. We will never ask for your password by email.</p>
                    <button onClick={accept} disabled={busy || !f.agree} className={cn(btnPrimary, 'w-full justify-center')}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Accept invite</button>
                </div>
            )}
        </div>
    );
}
