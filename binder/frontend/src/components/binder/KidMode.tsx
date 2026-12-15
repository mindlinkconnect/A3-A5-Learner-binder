// /kid: Binder Kid mode on a class tablet (mockup #6, #41, #112, #113; backend binder/voice.ts). A teacher starts it
// from Binder › Kid mode, which signs the staff account out of this device; from then on the tablet holds only the
// Kid mode token, good for one class. Children pick their name, then check in, rate their weekly goal or tell how
// their group worked. Nothing here shows a score. Leaving needs the teacher's PIN; after a minute idle it returns to
// the names, so the next child never sees the last one's answers.
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl } from '@tracker/ui/lib/shop-network.ts';

export const KID_TOKEN_KEY = 'binder.kidToken';
const API = apiUrl();
const IDLE_MS = 60_000;
const readToken = () => { try { return localStorage.getItem(KID_TOKEN_KEY); } catch { return null; } };
const dropToken = () => { try { localStorage.removeItem(KID_TOKEN_KEY); } catch { /* private mode */ } };

type Kid = { id: string; name: string; checked_in: boolean; goal: { text: string; rated: boolean } | null };
type Info = { class_name: string; learners: Kid[] };
type Step = 'names' | 'menu' | 'feel' | 'learning' | 'talk' | 'goal' | 'next' | 'group' | 'star' | 'why' | 'thanks';

export const MOODS: [string, string, string][] = [['happy', '😀', 'Happy'], ['okay', '🙂', 'Okay'], ['worried', '😟', 'Worried'], ['sad', '😢', 'Sad'], ['angry', '😠', 'Angry'], ['tired', '😴', 'Tired']];
export const LEARNING: [string, string, string][] = [['starting', '🌱', 'Just starting'], ['growing', '🌿', 'Growing'], ['strong', '🌳', 'Strong']];
export const FEELINGS: [string, string, string][] = [['great', '😀', 'Great'], ['okay', '🙂', 'Okay'], ['hard', '😟', 'Hard']];
export const NEXT_STEPS: [string, string, string][] = [['keep_going', '💪', 'Keep going'], ['try_new_way', '🔄', 'Try a new way'], ['ask_for_help', '🙋', 'Ask for help']];
export const PRAISE: [string, string, string][] = [['helped_me', '🤝', 'Helped me'], ['listened', '👂', 'Listened'], ['shared_ideas', '💡', 'Shared ideas'], ['kind_words', '💬', 'Kind words']];

async function kidFetch(path: string, body?: unknown) {
    const r = await fetch(`${API}/kid/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${readToken() ?? ''}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong'), { status: r.status });
    return data;
}

const Big = ({ emoji, label, onClick, pressed }: { emoji: string; label: string; onClick: () => void; pressed?: boolean }) => (
    <button type="button" onClick={onClick} aria-pressed={pressed}
        className="flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-border bg-card p-5 min-h-36 text-foreground hover:border-primary focus-visible:border-primary active:scale-95 transition">
        <span className="text-6xl leading-none" aria-hidden="true">{emoji}</span>
        <span className="text-lg font-semibold">{label}</span>
    </button>
);

export function KidMode() {
    const [info, setInfo] = useState<Info | null>(null);
    const [ended, setEnded] = useState<string | null>(null);
    const [step, setStep] = useState<Step>('names');
    const [kid, setKid] = useState<Kid | null>(null);
    const [answer, setAnswer] = useState<Record<string, string | boolean | null>>({});
    const [message, setMessage] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [lock, setLock] = useState(false);
    const idle = useRef<ReturnType<typeof setTimeout>>();

    const load = useCallback(() => {
        if (!readToken()) return setEnded("Kid mode isn't on for this tablet. A teacher starts it from Binder › Kid mode.");
        kidFetch('info').then(setInfo).catch((e) => (e.status === 401 ? (dropToken(), setEnded(e.message)) : setError(e.message)));
    }, []);
    useEffect(load, [load]);

    const home = useCallback(() => { setStep('names'); setKid(null); setAnswer({}); setError(null); setLock(false); load(); }, [load]);
    // Back to the names after a minute without a tap, so the next child never sees the last one's answers.
    useEffect(() => {
        const reset = () => { clearTimeout(idle.current); idle.current = setTimeout(home, IDLE_MS); };
        reset();
        window.addEventListener('pointerdown', reset);
        return () => { clearTimeout(idle.current); window.removeEventListener('pointerdown', reset); };
    }, [home]);
    useEffect(() => { if (step === 'thanks') { const t = setTimeout(home, 4000); return () => clearTimeout(t); } }, [step, home]);

    const send = async (path: string, body: Record<string, unknown>, thanks: string) => {
        try {
            await kidFetch(path, { learner_id: kid!.id, ...body });
            setMessage(thanks); setStep('thanks');
        } catch (e: any) {
            if (e.status === 401) { dropToken(); setEnded(e.message); } else setError(e.message);
        }
    };
    const first = kid?.name.split(' ')[0] ?? '';

    if (ended) return <Screen><p className="text-2xl text-center text-foreground max-w-lg">{ended}</p></Screen>;
    if (!info) return <Screen>{error ? <p className="text-xl text-destructive">{error}</p> : <p className="text-xl text-muted-foreground">Loading…</p>}</Screen>;

    return (
        <Screen>
            <header className="w-full max-w-4xl flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{info.class_name}</span>
                <button type="button" onClick={() => setLock(true)} className="text-sm text-muted-foreground border border-border rounded-full px-3 py-1.5">🔒 Teacher</button>
            </header>
            {error && <p role="alert" className="text-lg text-destructive">{error}</p>}
            <main className="w-full max-w-4xl flex-1 flex flex-col items-center justify-center gap-6">
                {step === 'names' && (
                    <>
                        <h1 className="text-4xl font-bold text-foreground">Hi! Who are you?</h1>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 w-full">
                            {info.learners.map((l) => (
                                <button key={l.id} type="button" onClick={() => { setKid(l); setStep('menu'); setError(null); }}
                                    className="rounded-3xl border-2 border-border bg-card p-5 text-2xl font-semibold text-foreground hover:border-primary active:scale-95 transition">
                                    {l.name}{l.checked_in && <span className="block text-sm font-normal text-success mt-1">✓ checked in</span>}
                                </button>
                            ))}
                        </div>
                    </>
                )}
                {step === 'menu' && kid && (
                    <>
                        <h1 className="text-4xl font-bold text-foreground">Hi, {first}!</h1>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
                            <Big emoji="😊" label="How I feel" onClick={() => setStep('feel')} />
                            {kid.goal && !kid.goal.rated && <Big emoji="🎯" label="My goal this week" onClick={() => setStep('goal')} />}
                            <Big emoji="👫" label="Our group" onClick={() => setStep('group')} />
                        </div>
                        <Back onClick={home} label="That's not me" />
                    </>
                )}
                {step === 'feel' && (
                    <Ask title="How do you feel today?">
                        <div className="grid grid-cols-3 gap-4 w-full">{MOODS.map(([k, e, l]) => <Big key={k} emoji={e} label={l} onClick={() => { setAnswer({ ...answer, mood: k }); setStep('learning'); }} />)}</div>
                    </Ask>
                )}
                {step === 'learning' && (
                    <Ask title="My learning was…">
                        <div className="grid grid-cols-3 gap-4 w-full">{LEARNING.map(([k, e, l]) => <Big key={k} emoji={e} label={l} onClick={() => { setAnswer({ ...answer, learning: k }); setStep('talk'); }} />)}</div>
                        <Back onClick={() => { setAnswer({ ...answer, learning: null }); setStep('talk'); }} label="Skip" />
                    </Ask>
                )}
                {step === 'talk' && (
                    <Ask title="Do you want to talk to a grown-up?">
                        <div className="grid grid-cols-2 gap-4 w-full">
                            <Big emoji="🙋" label="Yes, please" onClick={() => send('checkin', { ...answer, wants_talk: true }, `Thank you, ${first}. A grown-up will come and find you.`)} />
                            <Big emoji="👍" label="No, I'm okay" onClick={() => send('checkin', { ...answer, wants_talk: false }, `Thank you, ${first}!`)} />
                        </div>
                        <p className="text-base text-muted-foreground">Only the grown-up who helps you will know.</p>
                    </Ask>
                )}
                {step === 'goal' && kid?.goal && (
                    <Ask title="My goal this week">
                        <p className="text-3xl text-center font-semibold text-foreground rounded-3xl bg-primary/10 px-6 py-5">🎯 {kid.goal.text}</p>
                        <p className="text-xl text-foreground">How did it go?</p>
                        <div className="grid grid-cols-3 gap-4 w-full">{FEELINGS.map(([k, e, l]) => <Big key={k} emoji={e} label={l} onClick={() => { setAnswer({ feeling: k }); setStep('next'); }} />)}</div>
                    </Ask>
                )}
                {step === 'next' && (
                    <Ask title="What will I do next?">
                        <div className="grid grid-cols-3 gap-4 w-full">{NEXT_STEPS.map(([k, e, l]) => <Big key={k} emoji={e} label={l} onClick={() => send('goal', { ...answer, next_step: k }, `Great thinking, ${first}!`)} />)}</div>
                    </Ask>
                )}
                {step === 'group' && (
                    <Ask title="How did our group work today?">
                        <div className="grid grid-cols-3 gap-4 w-full">{FEELINGS.map(([k, e, l]) => <Big key={k} emoji={e} label={l} onClick={() => { setAnswer({ group_feeling: k }); setStep('star'); }} />)}</div>
                    </Ask>
                )}
                {step === 'star' && (
                    <Ask title="Give a star ⭐ to a friend?">
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 w-full">
                            {info.learners.filter((l) => l.id !== kid?.id).map((l) => (
                                <button key={l.id} type="button" onClick={() => { setAnswer({ ...answer, star_to_id: l.id }); setStep('why'); }}
                                    className="rounded-3xl border-2 border-border bg-card p-5 text-2xl font-semibold text-foreground hover:border-primary active:scale-95 transition">⭐ {l.name}</button>
                            ))}
                        </div>
                        <Back onClick={() => send('peer', answer, `Thank you, ${first}!`)} label="No star today" />
                    </Ask>
                )}
                {step === 'why' && (
                    <Ask title="Why do they get a star?">
                        <div className="grid grid-cols-2 gap-4 w-full">{PRAISE.map(([k, e, l]) => <Big key={k} emoji={e} label={l} onClick={() => send('peer', { ...answer, star_reason: k }, `That's kind, ${first}!`)} />)}</div>
                    </Ask>
                )}
                {step === 'thanks' && <p className="text-4xl font-bold text-center text-foreground">🌟 {message}</p>}
            </main>
            {lock && <PinPad onCancel={() => setLock(false)} onDone={() => { dropToken(); window.location.href = '/login'; }} />}
        </Screen>
    );
}

const Screen = ({ children }: { children: React.ReactNode }) => <div className="min-h-screen w-full flex flex-col items-center gap-6 p-6 bg-background select-none">{children}</div>;
const Ask = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section aria-label={title} className="w-full flex flex-col items-center gap-6"><h1 className="text-4xl font-bold text-center text-foreground">{title}</h1>{children}</section>
);
const Back = ({ onClick, label }: { onClick: () => void; label: string }) => <button type="button" onClick={onClick} className="text-lg text-muted-foreground underline underline-offset-4">{label}</button>;

/** The teacher's PIN to leave Kid mode (#41). The server counts wrong tries and locks after five. */
function PinPad({ onCancel, onDone }: { onCancel: () => void; onDone: () => void }) {
    const [pin, setPin] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const submit = async () => {
        setBusy(true); setError(null);
        try { await kidFetch('end', { pin }); onDone(); } catch (e: any) { setError(e.message); setPin(''); } finally { setBusy(false); }
    };
    return (
        <div role="dialog" aria-modal="true" aria-label="Teacher PIN" className="fixed inset-0 bg-black/50 grid place-items-center p-4">
            <div className="rounded-2xl bg-card p-6 w-full max-w-xs space-y-4">
                <h2 className="text-lg font-semibold text-foreground text-center">Teacher PIN</h2>
                <p className="text-center text-3xl tracking-[0.5em] h-10 text-foreground" aria-live="polite">{'•'.repeat(pin.length)}</p>
                {error && <p role="alert" className="text-sm text-destructive text-center">{error}</p>}
                <div className="grid grid-cols-3 gap-2">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].map((k) => (
                        <button key={k} type="button" disabled={busy || (k === 'OK' && pin.length < 4)} aria-label={k === '⌫' ? 'Delete' : k}
                            onClick={() => (k === '⌫' ? setPin(pin.slice(0, -1)) : k === 'OK' ? submit() : pin.length < 6 && setPin(pin + k))}
                            className="rounded-xl border border-border py-3 text-xl font-semibold text-foreground hover:bg-muted disabled:opacity-40">{k}</button>
                    ))}
                </div>
                <button type="button" onClick={onCancel} className="w-full text-sm text-muted-foreground">Cancel</button>
            </div>
        </div>
    );
}
