import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Brain, ChevronDown, Loader2, RotateCcw, Send, Square, Trash2 } from 'lucide-react';
import { gql, iconBtn, inputCls, primaryBtn, secondaryBtn } from '@tracker/ui/components/proxy/ProvidersManagement.tsx';
import { cn } from '@tracker/ui/lib/utils.ts';
import { Switch } from '@headlessui/react';
import { switchCls, switchThumbCls } from '@tracker/ui/lib/ui.ts';
import { LongTermMemory } from './FactMemory';
type Memory = { combo_id: string; name: string; minutes: number; messages: number; sessions: number; facts: boolean };
type Session = { session: string; messages: number; started_at: string; last_at: string };
type Turn = { role: string; text: string; created_at: string; expires_at: string };
const FIELDS = 'combo_id name minutes messages sessions facts';
/** Same values as MEMORY_MINUTES in backend/src/modules/proxy/memory.ts. */
const OPTIONS: [number, string][] = [[0, 'Off'], [120, '2 hours'], [720, '12 hours'], [1440, '1 day'], [10080, '1 week'], [43200, '30 days']];
const fmt = new Intl.NumberFormat();
const time = (iso: string) => new Date(iso).toLocaleString();
const plural = (n: number, word: string) => `${fmt.format(n)} ${word}${n === 1 ? '' : 's'}`;
const newTestSession = () => `test-${crypto.randomUUID()}`;
export function MemoryManagement() {
    const [rows, setRows] = useState<Memory[]>([]);
    const [loading, setLoading] = useState(true);
    const [open, setOpen] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const reload = () => gql(`query { aiComboMemories { ${FIELDS} } }`).then((d) => setRows(d.aiComboMemories));
    useEffect(() => {
        reload().catch((e) => setError(e.message)).finally(() => setLoading(false));
    }, []);
    const act = async (id: string, fn: () => Promise<Memory>) => {
        setBusy(id); setError(null);
        try {
            const row = await fn();
            setRows((all) => all.map((r) => (r.combo_id === id ? row : r)));
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusy(null);
        }
    };
    const setMinutes = (r: Memory, minutes: number) => {
        const lost = minutes === 0 ? 'Switching memory off forgets' : minutes < r.minutes ? 'A shorter time forgets older turns in' : null;
        if (lost && r.messages && !confirm(`${lost} ${r.name}'s ${plural(r.sessions, 'remembered conversation')}. Continue?`)) return;
        act(r.combo_id, async () => (await gql(`mutation($id:ID!,$m:Int!){ setAiComboMemory(combo_id:$id, minutes:$m){ ${FIELDS} } }`, { id: r.combo_id, m: minutes })).setAiComboMemory);
    };
    const setFacts = (r: Memory, on: boolean) => act(r.combo_id, async () => {
        await gql('mutation($id:ID!,$on:Boolean!){ setAiComboFacts(combo_id:$id, enabled:$on) }', { id: r.combo_id, on });
        return { ...r, facts: on };
    });
    const clear = (r: Memory) => {
        if (!confirm(`Forget all ${plural(r.sessions, 'conversation')} of ${r.name}?`)) return;
        act(r.combo_id, async () => {
            await gql('mutation($id:ID!){ clearAiComboMemory(combo_id:$id) }', { id: r.combo_id });
            return { ...r, messages: 0, sessions: 0 };
        });
    };
    return (
        <div className="flex-1 overflow-auto">
            <div className="p-6 space-y-6">
                <div>
                    <h1 className="text-xl font-semibold text-foreground">Memory</h1>
                    <p className="text-xs text-muted-foreground mt-0.5 max-w-3xl">
                        Two kinds of memory per combo. <b className="text-foreground font-medium">Conversation</b>: a caller that sends <code className="font-mono">X-Session-Id</code> (or
                        a test run) gets the earlier turns of that conversation back, each forgotten once older than the time you pick. <b className="text-foreground font-medium">Facts</b>:
                        Graphiti pulls facts about the user out of every conversation and recalls the relevant ones in later conversations, for as long as you keep them.
                        Facts belong to the <code className="font-mono">X-User-Id</code> a caller sends, or without one to its API key; test runs use your own.
                    </p>
                </div>
                {error && <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
                {loading ? (
                    <div className="flex items-center justify-center h-24"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : !rows.length ? (
                    <p className="text-sm text-muted-foreground">You have no combos. Create one on the Combo page first.</p>
                ) : (
                    <div className="rounded-xl border border-border divide-y divide-border">
                        {rows.map((r) => (
                            <div key={r.combo_id}>
                                <div className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                                    <Brain className={cn('w-4 h-4 shrink-0', r.minutes ? 'text-primary' : 'text-muted-foreground')} />
                                    <div className="min-w-0 flex-1">
                                        <div className="text-sm text-foreground truncate">{r.name}</div>
                                        <div className="text-[11px] text-muted-foreground">
                                            {r.messages ? `${plural(r.sessions, 'conversation')} · ${plural(r.messages, 'turn')} remembered` : 'Nothing remembered'}
                                        </div>
                                    </div>
                                    {busy === r.combo_id && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />}
                                    <select className={cn(inputCls, 'w-32')} value={r.minutes} disabled={busy === r.combo_id} aria-label={`${r.name} conversation memory`} title="How long conversations are remembered"
                                        onChange={(e) => setMinutes(r, Number(e.target.value))}>
                                        {OPTIONS.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
                                    </select>
                                    <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground" title="Recall and save facts about the user (Graphiti)">
                                        <Switch checked={r.facts} disabled={busy === r.combo_id} onChange={(on) => setFacts(r, on)} aria-label={`${r.name} long-term facts`} className={switchCls}><span className={switchThumbCls} /></Switch> Facts
                                    </label>
                                    <button className={secondaryBtn} aria-expanded={open === r.combo_id} onClick={() => setOpen(open === r.combo_id ? null : r.combo_id)}>
                                        Conversations <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', open === r.combo_id && 'rotate-180')} />
                                    </button>
                                    <button className={cn(iconBtn, 'hover:text-destructive')} disabled={!r.messages || busy === r.combo_id} onClick={() => clear(r)} aria-label={`Forget ${r.name}'s conversations`} title="Forget all conversations">
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                {open === r.combo_id && <ComboMemory memory={r} refresh={reload} />}
                            </div>
                        ))}
                    </div>
                )}
                {!loading && <LongTermMemory combos={rows} />}
            </div>
        </div>
    );
}
/** One combo's remembered conversations, and a test that sends a message with a session and shows what got saved. */
function ComboMemory({ memory, refresh }: { memory: Memory; refresh: () => Promise<void> }) {
    const id = memory.combo_id;
    const [sessions, setSessions] = useState<Session[] | null>(null);
    const [shown, setShown] = useState<string | null>(null);
    const [turns, setTurns] = useState<Turn[] | null>(null);
    const [session, setSession] = useState(newTestSession);
    const [message, setMessage] = useState('');
    const [running, setRunning] = useState(false);
    const [reply, setReply] = useState<string | null>(null);
    const [recalled, setRecalled] = useState<{ turns: number; facts: string[] } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const runRef = useRef<string | null>(null); // the backend id of the test run in progress
    const loadSessions = () => gql(`query($id:ID!){ aiComboMemorySessions(combo_id:$id){ session messages started_at last_at } }`, { id })
        .then((d) => setSessions(d.aiComboMemorySessions));
    const showTurns = async (s: string | null) => {
        setShown(s); setTurns(null);
        if (s) setTurns((await gql(`query($id:ID!,$s:String!){ aiComboMemoryTurns(combo_id:$id, session:$s){ role text created_at expires_at } }`, { id, s })).aiComboMemoryTurns);
    };
    // A new setting or a clear changes what is remembered.
    useEffect(() => {
        loadSessions().catch((e) => setError(e.message));
        if (shown) showTurns(shown).catch((e) => setError(e.message));
    }, [memory.minutes, memory.messages]);
    // Leaving stops a test that's still going, so it doesn't keep spending tokens.
    useEffect(() => () => {
        const run = runRef.current;
        runRef.current = null;
        if (run) gql('mutation($run:ID!){ stopAiComboRun(run:$run) }', { run }).catch(() => {});
    }, []);
    const send = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!message.trim() || running) return;
        setRunning(true); setReply(null); setRecalled(null); setError(null);
        let run: string | null = null;
        try {
            const root = (await gql('query { aiCombos { id root } }')).aiCombos.find((c: { id: string }) => c.id === id)?.root;
            if (!root) throw new Error('Combo not found');
            run = (await gql('mutation($id:ID,$r:JSON!,$m:String!,$s:String){ startAiComboRun(id:$id, root:$r, message:$m, session:$s) }',
                { id, r: root, m: message, s: session })).startAiComboRun as string;
            runRef.current = run;
            for (;;) {
                await new Promise((r) => setTimeout(r, 700));
                if (runRef.current !== run) return; // stopped or left the page
                const r = (await gql('query($run:ID!){ aiComboRun(run:$run){ done reply recalled_turns recalled_facts steps { status text } } }', { run })).aiComboRun;
                setRecalled({ turns: r.recalled_turns, facts: r.recalled_facts });
                if (!r.done) continue;
                if (!r.reply) throw new Error(r.steps.filter((s: { status: string }) => s.status === 'fail').at(-1)?.text ?? 'The combo gave no answer');
                setReply(r.reply);
                setMessage('');
                break;
            }
            // The run only reports done once its turns are saved, so this shows exactly what the next message will get back.
            await Promise.all([refresh(), loadSessions(), showTurns(session)]);
        } catch (e: any) {
            setError(e.message);
        } finally {
            if (runRef.current === run) runRef.current = null;
            setRunning(false);
        }
    };
    const stop = () => {
        const run = runRef.current;
        runRef.current = null;
        if (run) gql('mutation($run:ID!){ stopAiComboRun(run:$run) }', { run }).catch((e) => setError(e.message));
    };
    return (
        <div className="px-3 pb-3 space-y-3 bg-background/40">
            {error && <div className="p-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-md">{error}</div>}
            {memory.minutes || memory.facts ? (
                <form onSubmit={send} className="rounded-lg border border-border p-3 space-y-2">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-foreground flex-1">Test memory</span>
                        <span className="text-[10px] font-mono text-muted-foreground truncate" title="Test conversation id">{session}</span>
                        <button type="button" className={iconBtn} disabled={running} onClick={() => { setSession(newTestSession()); setReply(null); showTurns(null); }}
                            aria-label="Start a new test conversation" title="New test conversation">
                            <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                        Sends a real message through {memory.name} (it costs tokens). Try two messages that depend on each other, e.g. “My name is Sam”, then “What is my name?”.
                        The turns saved for this conversation show below; new facts show under Long-term memory once Graphiti has processed them (about a minute).
                    </p>
                    <div className="flex gap-2">
                        <input className={inputCls} value={message} maxLength={20000} onChange={(e) => setMessage(e.target.value)} placeholder="Message" aria-label="Test message" disabled={running} />
                        <button type="submit" className={primaryBtn} disabled={running || !message.trim()}>
                            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Send
                        </button>
                        {running && <button type="button" className={secondaryBtn} onClick={stop}><Square className="w-3.5 h-3.5" /> Stop</button>}
                    </div>
                    {recalled && (
                        <div className="text-[11px] text-muted-foreground space-y-0.5">
                            <div>Recalled {plural(recalled.turns, 'earlier turn')}{memory.facts ? ` · ${plural(recalled.facts.length, 'fact')} about you` : ''}</div>
                            {recalled.facts.map((f, i) => <div key={i} className="pl-2 text-foreground">• {f}</div>)}
                        </div>
                    )}
                    {reply !== null && <div className="text-xs whitespace-pre-wrap break-words text-foreground max-h-60 overflow-auto rounded-md border border-border p-2">{reply}</div>}
                </form>
            ) : (
                <p className="text-xs text-muted-foreground pt-1">Memory is off, so nothing is saved. Pick a time or switch Facts on to test it.</p>
            )}
            <div className="space-y-1">
                <div className="text-[11px] text-muted-foreground">Remembered conversations</div>
                {!sessions ? (
                    <Loader2 className="w-4 h-4 animate-spin text-primary" />
                ) : !sessions.length ? (
                    <p className="text-xs text-muted-foreground">None yet.</p>
                ) : sessions.map((s) => (
                    <div key={s.session} className="rounded-md border border-border">
                        <button type="button" onClick={() => showTurns(shown === s.session ? null : s.session)} aria-expanded={shown === s.session}
                            className="w-full flex items-center gap-2 px-2 py-1.5 text-left hover:bg-muted/40">
                            <span className="font-mono text-[11px] text-foreground truncate flex-1">{s.session}</span>
                            {s.session === session && <span className="text-[10px] px-1.5 rounded-md bg-primary/20 text-primary">this test</span>}
                            <span className="text-[11px] text-muted-foreground shrink-0">{plural(s.messages, 'turn')} · last {time(s.last_at)}</span>
                            <ChevronDown className={cn('w-3.5 h-3.5 text-muted-foreground transition-transform', shown === s.session && 'rotate-180')} />
                        </button>
                        {shown === s.session && <Turns turns={turns} />}
                    </div>
                ))}
                {/* The test session isn't listed when nothing was saved for it: say so instead of showing nothing. */}
                {shown && sessions && !sessions.some((s) => s.session === shown) && turns && (
                    <div className="flex items-center gap-2 p-2 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Nothing was saved for {shown}. Check that memory is on and the run gave a reply.
                    </div>
                )}
            </div>
        </div>
    );
}
function Turns({ turns }: { turns: Turn[] | null }) {
    if (!turns) return <div className="px-2 pb-2"><Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /></div>;
    return (
        <ol className="border-t border-border divide-y divide-border">
            {turns.map((t, i) => (
                <li key={i} className="px-2 py-1.5 space-y-0.5">
                    <div className="flex gap-2 text-[10px] text-muted-foreground">
                        <span className={cn('uppercase font-medium', t.role === 'user' ? 'text-info' : 'text-success')}>{t.role}</span>
                        <span>{time(t.created_at)}</span>
                        <span className="ml-auto">forgotten {time(t.expires_at)}</span>
                    </div>
                    <div className="text-xs whitespace-pre-wrap break-words text-foreground max-h-40 overflow-auto">{t.text}</div>
                </li>
            ))}
        </ol>
    );
}
