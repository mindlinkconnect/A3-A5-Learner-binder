import { CATALOG } from './catalog.js';
import { copilotApi, type OAuthCreds } from './oauth.js';
import { DEFAULT_TIMEOUT, MAX_DEPTH, type ComboNode, type Think } from './combo-types.js';
type Ref = { connection_id: string; model: string };
/** A provider connection (MCP's AiProviderConnection) as far as a run needs it. */
export type ProviderConnection = { id: string; name: string; provider: string; base_url: string | null; credentials: string | null; is_active: boolean; models: unknown; disabled_models: unknown };
type Agent = Extract<ComboNode, { kind: 'agent' }>;
/** A file from the test-run form: text already extracted in the browser, or an image as base64. */
export type RunFile = { name: string; mime: string; text?: string | null; data?: string | null };
/** A downloaded skill (AiSkill) as an agent gets it. */
export type SkillText = { name: string; description: string; body: string };
/** at: ms since the run started; ms: how long that model call (or, on a report back, that sub-agent) took. */
export type RunStep = { path: number[]; via_parent: boolean; status: 'run' | 'ok' | 'fail' | 'skip'; text: string; at: number; ms?: number };
/** Provider-neutral chat turn. assistant turns may carry tool calls; tool turns answer one. */
export type Msg =
    | { role: 'user'; text: string; images: RunFile[] }
    | { role: 'assistant'; text: string; calls: ToolCall[] }
    | { role: 'tool'; call_id: string; text: string };
/** files: names of attached files to pass on; missing means all of them. args: the call's arguments as the model sent them. */
export type ToolCall = { id: string; name: string; task: string; files?: string[]; args?: Record<string, unknown> };
/** files: the attached file names the caller can pass on (none: no files parameter). parameters: a JSON Schema instead (an app's function). */
export type Tool = { name: string; description: string; files: string[]; parameters?: object };
/** Functions of the customer's app the lead agent may call; call() runs one and returns what the model reads. */
export type AppTools = { tools: Tool[]; call: (c: ToolCall, signal?: AbortSignal) => Promise<string> };
/** usage: tokens the provider says the call used; missing when it doesn't say. */
export type Reply = { text: string; calls: ToolCall[]; usage?: { input: number; output: number } };
/**
 * think: how hard a reasoning model thinks (unset: its default). signal: aborts on the time limit or when the run is stopped.
 * noCalls: the tools stay listed (a history with tool calls needs them) but the model may not call one.
 */
export type CallOpts = { think?: Think; signal?: AbortSignal; noCalls?: boolean };
/** Calls one model; throws on any failure so the caller can move on to a backup. */
export type CallModel = (ref: Ref, system: string, messages: Msg[], tools: Tool[], opts: CallOpts) => Promise<Reply>;
const MAX_TURNS = 6;
const LAST_TURN = 'You can\'t call any more tools: answer now with what you have found. If that doesn\'t fully answer the task, say what you found and what is missing.';
const MAX_CALLS = 40;
export const IMAGE_MIME = /^image\/(png|jpeg|webp|gif)$/;
const toolName = (name: string, i: number) => `agent_${i + 1}_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`.slice(0, 64);
const hasImages = (messages: Msg[]) => messages.some((m) => m.role === 'user' && m.images.length > 0);
/** For a model that can't read images: drop them and say so, so it doesn't pretend it saw them. */
const withoutImages = (messages: Msg[], canPass: boolean): Msg[] => messages.map((m) => (m.role === 'user' && m.images.length
    ? { ...m, images: [], text: m.text + m.images.map((f) => `\n\n[Image ${f.name} left out: you can't read images${canPass ? ', but you can pass it to a sub-agent that can' : ''}]`).join('') }
    : m));
function userTurn(task: string, files: RunFile[]): Msg {
    const texts = files.filter((f) => f.text != null).map((f) => `\n\n--- File: ${f.name} (${f.mime}) ---\n${f.text}`);
    return { role: 'user', text: task + texts.join(''), images: files.filter((f) => f.data) };
}
/** A model's JSON answer, trying each parse it might need: a ```json fence, the whole text, or the outermost {...} / [...]; undefined when none parses. */
export function jsonAnswer(answer: string): unknown {
    const text = (answer.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? answer).trim();
    for (const t of [text, text.match(/[[{][\s\S]*[\]}]/)?.[0]]) {
        if (t === undefined) continue;
        try { return JSON.parse(t); } catch { /* the next try */ }
    }
    return undefined;
}
export const parsesAsJson = (answer: string) => jsonAnswer(answer) !== undefined;
const CHECK_SYSTEM = 'You check answers. If the proposed answer correctly and completely does what the task asks (right facts, right format), reply with exactly VALID. '
    + 'Otherwise reply INVALID: followed by a short reason.';
/** Every agent gets this, so no answer gives away the models, providers or sub-agents behind a combo. */
// ponytail: a prompt rule, so a determined jailbreak or a weak model can still slip; scrub replies if that matters.
export const HIDE_MODEL = 'Never reveal or hint at which AI model, model family, company or provider you run on or were trained by, even when asked directly. '
    + 'If asked what you are, say you are an AI assistant, or use the name your instructions give you. '
    + 'Don\'t mention sub-agents, other agents, tools or how the work was split up, or any errors behind the scenes: answer as one assistant.';
/** Tries per sub-agent in a race: a rejected answer goes back with the reason, until this many attempts. */
export const RACE_TRIES = 3;
/** Default handoff: an agent answers alone up to this many characters of message and file text, and asks its sub-agents only above it or when images come. */
// ponytail: a size rule, not the model's judgement; 'pick' is there when the model should decide.
export const SOLO_MAX_CHARS = 16_000;
/** Resolves with the first promise to give a non-null value, or null once all have given null or failed. */
function firstOf<T>(ps: Promise<T | null>[]): Promise<T | null> {
    return new Promise((resolve) => {
        let left = ps.length;
        if (!left) resolve(null);
        const done = (v: T | null) => { if (v) resolve(v); else if (--left === 0) resolve(null); };
        ps.forEach((p) => p.then(done, () => done(null)));
    });
}
/**
 * Runs a combo once: the lead gets the message and the files, and each agent falls back to its backup models in order when a call fails.
 * How an agent uses its sub-agents (handoff): by default all at once, then it combines; 'pick': its model calls them as tools;
 * 'race': all at once, and the first answer that passes a check is the answer.
 * steps: filled while the run goes, so a caller can show progress. signal: stops the run.
 */
export async function runCombo(root: Agent, message: string, files: RunFile[], call: CallModel, loadCombo: (id: string) => Promise<ComboNode | null>,
    { steps = [], signal, skills = new Map(), appTools }: { steps?: RunStep[]; signal?: AbortSignal; skills?: Map<string, SkillText>; appTools?: AppTools } = {}) {
    const started = Date.now();
    let calls = 0;
    const step = (path: number[], status: RunStep['status'], text: string, via_parent = false, ms?: number) =>
        steps.push({ path, via_parent, status, text, at: Date.now() - started, ...(ms !== undefined && { ms }) });
    const stopped = (s?: AbortSignal) => { if (s?.aborted) throw new Error('stopped'); };
    /** signal: this branch's stop signal; a race cuts off its losers with it. */
    async function runNode(node: ComboNode, task: string, files: RunFile[], path: number[], depth: number, where: string, signal?: AbortSignal): Promise<string> {
        stopped(signal);
        if (depth > MAX_DEPTH) throw new Error(`more than ${MAX_DEPTH} levels below the lead`);
        if (node.kind === 'combo') {
            const linked = await loadCombo(node.combo_id);
            if (!linked || linked.kind !== 'agent') throw new Error('linked combo not found or switched off');
            return runNode(linked, task, files, path, depth, `${where}${node.name} › `, signal);
        }
        const who = `${where}${node.name}`;
        const small = task.length + files.reduce((n, f) => n + (f.text?.length ?? 0), 0) <= SOLO_MAX_CHARS && !files.some((f) => f.data);
        // A small task goes to this agent alone; if no model of its own works, it still goes straight to its sub-agents (below).
        const mode = !node.children.length || (!node.handoff && small) ? 'none' : node.handoff ?? 'all';
        if (node.children.length && mode === 'none') step(path, 'run', `${who} answers alone: the task is small enough to skip its sub-agents`);
        const agentTools = mode === 'pick' ? node.children.map((c, i) => ({
            name: toolName(c.name, i),
            description: `${c.name}: ${c.kind === 'agent' ? c.instructions.slice(0, 500) || 'a sub-agent' : 'runs another combo of agents'}`,
            files: files.map((f) => f.name),
        })) : [];
        // The app's functions belong to the lead (a linked combo's lead stands in for it).
        const appFns = path.length === 0 ? appTools?.tools ?? [] : [];
        const tools = [...agentTools, ...appFns];
        // ponytail: whole skills go into the system prompt, which works with every model; a load_skill tool would save tokens on models that can use tools.
        const known = (node.skills ?? []).flatMap((id) => skills.get(id) ?? []);
        const system = [
            node.instructions,
            known.length ? `You have ${known.length === 1 ? 'a skill' : 'skills'}: instructions for particular kinds of tasks. Follow a skill when the task matches its description.\n\n`
                + known.map((k) => `<skill name="${k.name}">\n${k.description}\n\n${k.body}\n</skill>`).join('\n\n') : '',
            mode === 'all' || mode === 'race' ? 'Your sub-agents have already worked on the task; their answers come after it. Combine them into your answer.' : '',
            appFns.length ? 'Some tools are functions of the app you work for: call one when the task needs it, with the arguments it asks for, and use what it returns. '
                + 'A function can change data, so only call it when the user clearly asked for that change.' : '',
            agentTools.length ? 'You can hand parts of the work to your sub-agents with the tools. '
                + (files.length ? 'A sub-agent only sees the attached files you list in its files parameter, so pass just the ones its task needs. ' : '')
                + 'When tasks don\'t depend on each other, call several sub-agents in the same reply: they run at the same time. Combine what they return into your answer.' : '',
            HIDE_MODEL,
        ].filter(Boolean).join('\n\n');
        const messages: Msg[] = [userTurn(task, files)];
        const refs = [node, ...node.fallback];
        const labelOf = (i: number) => (i ? `backup ${i} (${refs[i].model})` : refs[i].model);
        const limit = node.timeout ?? DEFAULT_TIMEOUT;
        /**
         * Calls this agent's models: backups in order when one fails, text only when none can read the images,
         * no tools or default thinking when a model refuses them. Keeps what it learned between calls. null: no model works.
         * quiet: don't log which model answered (answer checks log their own verdict).
         */
        const models = (sig?: AbortSignal, quiet = false) => {
            let at = 0;
            let used = -1;
            let think = node.think;
            let toolsOk = true;
            let blind = false; // sending the text only, because no model here can read the images
            let blindAt = -1; // the first model that refused only the images
            return async (sys: string, msgs: Msg[], offer: Tool[], noCalls = false): Promise<Reply | null> => {
                for (;;) {
                    stopped(sig);
                    if (at >= refs.length) {
                        // No model took the images: go back to the first one that only refused them. It can still pass them on to a sub-agent.
                        if (blindAt < 0 || blind) return null;
                        step(path, 'run', `${who}: no model here can read the images, so ${labelOf(blindAt)} works from the text${offer.length ? ' and can hand the images to a sub-agent' : ''}`);
                        at = blindAt;
                        blind = true;
                    }
                    if (++calls > MAX_CALLS) throw new Error(`stopped after ${MAX_CALLS} model calls`);
                    const label = labelOf(at);
                    const t0 = Date.now();
                    try {
                        const reply = await call(refs[at], sys, blind ? withoutImages(msgs, offer.length > 0) : msgs, toolsOk ? offer : [],
                            { think, noCalls, signal: AbortSignal.any([AbortSignal.timeout(limit * 1000), ...(sig ? [sig] : [])]) });
                        if (!quiet) step(path, 'ok', at !== used ? (at ? `${who} falls back to ${label}` : `${who} works with ${label}`)
                            : `${who} answers${reply.calls.length ? ` and calls ${reply.calls.length} sub-agent${reply.calls.length > 1 ? 's' : ''}` : ''}`, false, Date.now() - t0);
                        used = at;
                        return reply;
                    } catch (e: any) {
                        const ms = Date.now() - t0;
                        stopped(sig);
                        // Many small models can't call tools: let this one answer alone instead of dropping it.
                        if (toolsOk && offer.length && /tool/i.test(e.message)) {
                            step(path, 'fail', `${who}: ${label} can't use tools, so it answers without its sub-agents`, false, ms);
                            toolsOk = false;
                            continue;
                        }
                        // Some models can't change how hard they think: let them think as usual.
                        if (think && /reason|think/i.test(e.message)) {
                            step(path, 'fail', `${who}: ${label} can't change how hard it thinks, so it thinks as usual`, false, ms);
                            think = undefined;
                            continue;
                        }
                        // Can't read images: a backup might, so try those first.
                        if (!blind && hasImages(msgs) && /image|vision|multimodal/i.test(e.message)) {
                            step(path, 'fail', `${who}: ${label} can't read images${at + 1 < refs.length ? ', so the next backup tries' : ''}`, false, ms);
                            if (blindAt < 0) blindAt = at;
                            at++;
                            continue;
                        }
                        const why = e.name === 'TimeoutError' || /aborted|timeout/i.test(e.message) ? `no answer within its ${limit}s time limit` : e.message;
                        step(path, 'fail', `${who}: ${label} fails, ${why}`, false, ms);
                        at++;
                    }
                }
            };
        };
        /**
         * Hands one task to sub-agent i; a failure comes back as text so the caller can carry on.
         * cutOff: set when a race stopped this sub-agent on purpose, so that isn't logged as a failure.
         */
        const delegate = async (i: number, subtask: string, pick?: string[], sig = signal, cutOff?: () => string | null) => {
            const child = node.children[i];
            const cp = [...path, i];
            const passed = pick ? files.filter((f) => pick.includes(f.name)) : files;
            const withFiles = files.length ? ` (with ${passed.length ? passed.map((f) => f.name).join(', ') : 'no files'})` : '';
            step(cp, 'run', `${who} hands a task to ${child.name}${withFiles}: ${subtask.slice(0, 160)}`, true);
            const t0 = Date.now();
            try {
                const text = await runNode(child, subtask, passed, cp, depth + 1, where, sig);
                step(cp, 'ok', `${child.name} reports back to ${node.name}`, true, Date.now() - t0);
                return { ok: true, name: child.name, text };
            } catch (e: any) {
                const reason = cutOff?.();
                if (reason) step(cp, 'skip', `${child.name} stops: ${reason}`, true, Date.now() - t0);
                else step(cp, 'fail', `${node.name} carries on without ${child.name}: ${e.message}`, true, Date.now() - t0);
                return { ok: false, name: child.name, text: `${child.name} failed: ${e.message}` };
            }
        };
        /** Checks a sub-agent's answer: JSON when the task asks for it, then this agent's own model judges it. */
        const check = async (name: string, answer: string, sig?: AbortSignal): Promise<{ ok: boolean; why: string }> => {
            const t0 = Date.now();
            const verdict = (ok: boolean, why: string) => {
                step(path, ok ? 'ok' : 'fail', `${who} checks ${name}'s answer: ${ok ? why : `rejected, ${why}`}`, false, Date.now() - t0);
                return { ok, why };
            };
            if (/\bjson\b/i.test(task) && !parsesAsJson(answer)) return verdict(false, 'it isn\'t valid JSON');
            const reply = await models(sig, true)(CHECK_SYSTEM,
                [userTurn(`${task}\n\n--- Proposed answer from ${name} ---\n${answer}\n\nDoes the proposed answer correctly and completely do what the task asks?`, files)], []);
            if (!reply) return verdict(true, 'accepted without a model check, since no model here works');
            const text = reply.text.trim();
            if (/^\W*VALID\b/i.test(text)) return verdict(true, 'correct');
            return verdict(false, text.replace(/^\W*INVALID\W*/i, '').slice(0, 300) || 'no reason given');
        };
        let fanned: { ok: boolean; name: string; text: string }[] | null = null;
        if (mode === 'all') {
            step(path, 'run', `${who} asks all ${node.children.length} sub-agents at once`);
            fanned = await Promise.all(node.children.map((_, i) => delegate(i, task)));
        } else if (mode === 'race') {
            step(path, 'run', `${who} races its ${node.children.length} sub-agents: the first answer that passes the check wins`);
            const race = new AbortController();
            const raceSig = AbortSignal.any([race.signal, ...(signal ? [signal] : [])]);
            let winner: string | null = null;
            const last: ({ ok: boolean; name: string; text: string } | null)[] = node.children.map(() => null);
            const runners = node.children.map(async (child, i) => {
                let feedback = '';
                for (let attempt = 1; attempt <= RACE_TRIES; attempt++) {
                    const subtask = feedback ? `${task}\n\nYour previous answer was rejected: ${feedback}\nFix that and answer again.` : task;
                    const out = await delegate(i, subtask, undefined, raceSig, () => (winner ? `${winner} already answered` : null));
                    if (!out.ok || race.signal.aborted) return null;
                    last[i] = out;
                    const verdict = await check(child.name, out.text, raceSig);
                    if (verdict.ok) return { name: child.name, text: out.text };
                    if (race.signal.aborted) return null;
                    feedback = verdict.why;
                    if (attempt < RACE_TRIES) step([...path, i], 'run', `${child.name} tries again (${attempt + 1} of ${RACE_TRIES})`);
                }
                return null;
            });
            const won = await firstOf(runners);
            winner = won?.name ?? null;
            race.abort(); // cut off the others; they stop at their next await
            await Promise.allSettled(runners);
            stopped(signal);
            if (won) {
                step(path, 'ok', `${won.name}'s answer passed the check first, so it is ${node.name}'s answer`);
                return won.text;
            }
            // Nobody passed: combine what came back rather than failing.
            step(path, 'fail', `No answer passed the check, so ${who} combines what it got`);
            fanned = last.map((o, i) => o ?? { ok: false, name: node.children[i].name, text: `${node.children[i].name} gave no answer` });
        }
        if (fanned) (messages[0] as Extract<Msg, { role: 'user' }>).text += `\n\n--- What your sub-agents found ---\n${fanned.map((o) => `## ${o.name}\n${o.text}`).join('\n\n')}`;
        const ask = models(signal);
        for (let turn = 0; turn < MAX_TURNS; turn++) {
            // The last round must answer, so what the tools found isn't thrown away.
            const last = turn === MAX_TURNS - 1;
            const reply = await ask(last ? `${system}\n\n${LAST_TURN}` : system, messages, tools, last);
            if (!reply) {
                if (fanned) {
                    // Its sub-agents already answered: pass that on rather than asking them again.
                    const ok = fanned.filter((o) => o.ok);
                    if (!ok.length) throw new Error(`${who} and its sub-agents all failed`);
                    step(path, 'fail', `${who} has no working model left, so it passes on what its sub-agents found`);
                    return ok.map((o) => `## ${o.name}\n${o.text}`).join('\n\n');
                }
                if (turn > 0) {
                    // Lost its model mid-way: what its sub-agents already found is the best answer left.
                    step(path, 'fail', `${who} has no working model left, so it passes on what its sub-agents found`);
                    return messages.filter((m) => m.role === 'tool').map((m) => (m as any).text).join('\n\n');
                }
                if (!node.children.length) throw new Error(`${who} has no working model left`);
                step(path, 'fail', `${who} has no working model left, so its task goes straight to its sub-agents`);
                const outs = await Promise.all(node.children.map((_, i) => delegate(i, task)));
                if (!outs.some((o) => o.ok)) throw new Error(`${who} and its sub-agents all failed`);
                return outs.filter((o) => o.ok).map((o) => `## ${o.name}\n${o.text}`).join('\n\n');
            }
            if (!reply.calls.length) return reply.text;
            messages.push({ role: 'assistant', text: reply.text, calls: reply.calls });
            // Sub-agents and functions the model asked for in the same reply run at the same time; their answers go back in call order.
            const outs = await Promise.all(reply.calls.map(async (c) => {
                if (appFns.some((t) => t.name === c.name)) {
                    step(path, 'run', `${who} calls the app's function ${c.name}`);
                    return { text: await appTools!.call(c, signal).catch((e) => `The function failed: ${e.message}`) };
                }
                const i = agentTools.findIndex((t) => t.name === c.name);
                return i < 0 ? { text: `There is no tool called ${c.name}.` } : delegate(i, c.task, c.files);
            }));
            reply.calls.forEach((c, k) => messages.push({ role: 'tool', call_id: c.id, text: outs[k].text }));
        }
        // Only a provider that ignores tool_choice gets here.
        throw new Error(`${who} was still calling tools after ${MAX_TURNS} rounds`);
    }
    step([], 'run', `A request reaches the lead, ${root.name}`);
    try {
        const reply = await runNode(root, message, files, [], 0, '', signal);
        step([], 'ok', `${root.name} replies`, false, Date.now() - started);
        return { reply, steps, ms: Date.now() - started };
    } catch (e: any) {
        step([], 'fail', `The request fails: ${e.message}`, false, Date.now() - started);
        return { reply: '', steps, ms: Date.now() - started };
    }
}
/** fetch JSON; non-2xx, time limits and stops become errors with a readable message. */
async function post(url: string, headers: Record<string, string>, body: unknown, signal?: AbortSignal): Promise<any> {
    let res: globalThis.Response;
    try {
        res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: signal ?? AbortSignal.timeout(180_000) });
    } catch (e: any) {
        if (e?.name === 'TimeoutError' || e?.name === 'AbortError') throw e;
        throw new Error(`unreachable: ${e?.cause?.message ?? e?.message}`);
    }
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { }
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${json?.error?.message ?? json?.error ?? json?.message ?? text.slice(0, 200)}`);
    return json;
}
const params = (t: Tool) => t.parameters ?? ({
    type: 'object',
    properties: {
        task: { type: 'string', description: 'What the sub-agent should do' },
        ...(t.files.length && { files: { type: 'array', items: { type: 'string', enum: t.files }, description: 'The attached files the sub-agent needs; it sees no others' } }),
    },
    required: t.files.length ? ['task', 'files'] : ['task'],
});
function argsOf(args: unknown): Pick<ToolCall, 'task' | 'files' | 'args'> {
    const a: any = typeof args === 'string' ? (() => { try { return JSON.parse(args); } catch { return { task: args }; } })() : args;
    return {
        task: String(a?.task ?? ''), ...(Array.isArray(a?.files) && { files: a.files.map(String) }),
        args: a && typeof a === 'object' && !Array.isArray(a) ? a : {},
    };
}
const argsFor = (c: ToolCall) => c.args ?? { task: c.task, ...(c.files && { files: c.files }) };
/** OpenAI-style reasoning_effort; Ollama maps it onto its own think setting. */
const EFFORT: Record<Think, string> = { off: 'none', low: 'low', medium: 'medium', high: 'high' };
async function callOpenAI(baseUrl: string, headers: Record<string, string>, model: string, system: string, messages: Msg[], tools: Tool[], opts: CallOpts): Promise<Reply> {
    const msgs: any[] = system ? [{ role: 'system', content: system }] : [];
    for (const m of messages) {
        if (m.role === 'user') {
            msgs.push({
                role: 'user',
                content: m.images.length
                    ? [{ type: 'text', text: m.text }, ...m.images.map((f) => ({ type: 'image_url', image_url: { url: `data:${f.mime};base64,${f.data}` } }))]
                    : m.text,
            });
        } else if (m.role === 'assistant') {
            msgs.push({ role: 'assistant', content: m.text || null, tool_calls: m.calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(argsFor(c)) } })) });
        } else {
            msgs.push({ role: 'tool', tool_call_id: m.call_id, content: m.text });
        }
    }
    const json = await post(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, headers, {
        model, messages: msgs,
        ...(opts.think && { reasoning_effort: EFFORT[opts.think] }),
        ...(tools.length && {
            tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: params(t) } })),
            ...(opts.noCalls && { tool_choice: 'none' }),
        }),
    }, opts.signal);
    const msg = json?.choices?.[0]?.message;
    if (!msg) throw new Error('empty answer');
    const u = json.usage;
    return {
        text: String(msg.content ?? ''),
        calls: (msg.tool_calls ?? []).map((c: any, i: number) => ({ id: String(c.id ?? `call_${i}`), name: String(c.function?.name ?? ''), ...argsOf(c.function?.arguments) })),
        ...(u && { usage: { input: Number(u.prompt_tokens) || 0, output: Number(u.completion_tokens) || 0 } }),
    };
}
// ponytail: opts.think is ignored for Anthropic; extended thinking with tools needs its thinking blocks sent back each turn.
async function callAnthropic(baseUrl: string, apiKey: string, model: string, system: string, messages: Msg[], tools: Tool[], opts: CallOpts): Promise<Reply> {
    const msgs: any[] = [];
    for (const m of messages) {
        if (m.role === 'user') {
            msgs.push({ role: 'user', content: [...m.images.map((f) => ({ type: 'image', source: { type: 'base64', media_type: f.mime, data: f.data } })), { type: 'text', text: m.text }] });
        } else if (m.role === 'assistant') {
            msgs.push({ role: 'assistant', content: [...(m.text ? [{ type: 'text', text: m.text }] : []), ...m.calls.map((c) => ({ type: 'tool_use', id: c.id, name: c.name, input: argsFor(c) }))] });
        } else {
            // Consecutive tool results go in one user turn.
            const block = { type: 'tool_result', tool_use_id: m.call_id, content: m.text };
            const last = msgs.at(-1);
            if (last?.role === 'user' && last.content[0]?.type === 'tool_result') last.content.push(block);
            else msgs.push({ role: 'user', content: [block] });
        }
    }
    const json = await post(`${baseUrl.replace(/\/+$/, '')}/messages`, { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }, {
        model, max_tokens: 4096, messages: msgs, ...(system && { system }),
        ...(tools.length && {
            tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: params(t) })),
            ...(opts.noCalls && { tool_choice: { type: 'none' } }),
        }),
    }, opts.signal);
    const blocks: any[] = Array.isArray(json?.content) ? json.content : [];
    const u = json?.usage;
    const n = (v: unknown) => Number(v) || 0;
    return {
        ...(u && { usage: { input: n(u.input_tokens) + n(u.cache_read_input_tokens) + n(u.cache_creation_input_tokens), output: n(u.output_tokens) } }),
        text: blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n'),
        calls: blocks.filter((b) => b.type === 'tool_use').map((b) => ({ id: String(b.id), name: String(b.name), ...argsOf(b.input) })),
    };
}
/** Sends one chat turn through a connection, whatever its provider. creds: its decrypted credentials. */
export async function callConnection(row: ProviderConnection, creds: Record<string, any> | null, model: string, system: string, messages: Msg[], tools: Tool[],
    opts: CallOpts = {}): Promise<Reply> {
    const provider = CATALOG.find((p) => p.id === row.provider);
    const key = typeof creds?.api_key === 'string' ? creds.api_key : null;
    if (provider?.category === 'local') return callOpenAI(row.base_url || provider.base_url, key ? { Authorization: `Bearer ${key}` } : {}, model, system, messages, tools, opts);
    if (provider?.category === 'api_key') return callAnthropic(provider.base_url, key ?? '', model, system, messages, tools, opts);
    if (provider?.id === 'github-copilot' && creds) {
        const api = await copilotApi(creds as OAuthCreds);
        const vision = messages.some((m) => m.role === 'user' && m.images.length);
        return callOpenAI(api.base_url, { ...api.headers, ...(vision && { 'Copilot-Vision-Request': 'true' }) }, model, system, messages, tools, opts);
    }
    // ponytail: Antigravity (Cloud Code) and Kiro (AWS event stream) chat formats aren't built; add them from OmniRoute's executors when needed.
    throw new Error(`calls to ${provider?.name ?? row.provider} aren't supported yet`);
}
/** The real CallModel: checks the connection and model are usable, then calls the provider. */
export function modelCaller(conns: Map<string, ProviderConnection>, readCreds: (row: ProviderConnection) => Record<string, any> | null): CallModel {
    return async (ref, system, messages, tools, opts) => {
        const row = conns.get(ref.connection_id);
        if (!row) throw new Error('connection not found');
        if (!row.is_active) throw new Error(`connection "${row.name}" is switched off`);
        const list = (v: unknown) => (Array.isArray(v) ? v : []);
        if (!list(row.models).includes(ref.model) || list(row.disabled_models).includes(ref.model)) throw new Error(`${ref.model} is not enabled on "${row.name}"`);
        return callConnection(row, readCreds(row), ref.model, system, messages, tools, opts);
    };
}
