// Shared harness for the browser walkthroughs: drives the Expo web build in a headless Chromium (Edge by default) over
// the DevTools protocol, with real mouse input so the app sees what a finger or mouse would send.
// Needs: the API on E2E_API (default: the app's EXPO_PUBLIC_API_URL from .env, else http://localhost:4000) with the sample data, and `npx expo start --web` on E2E_APP.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
// The app talks to the server built in from .env, so the checks must use that same one.
try { process.loadEnvFile(path.join(HERE, '..', '.env')); } catch {}
export const APP = process.env.E2E_APP ?? 'http://localhost:8081';
export const API = process.env.E2E_API ?? process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';
export const PASSWORD = 'Password123';  // the sample accounts' password (synthetic data only)
const BROWSER = process.env.E2E_BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
export const SHOTS = path.join(HERE, 'shots');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** GraphQL straight to the API, for setting up data a walkthrough then checks in the app. */
export const gqlAs = async (token, query, variables) => {
    const r = await (await fetch(`${API}/graphql`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ query, variables }) })).json();
    if (r.errors) throw new Error(r.errors[0].message);
    return r.data;
};
export const loginAs = async (who) => (await gqlAs(null, `mutation($u:String!,$p:String!){ login(identifier:$u, password:$p){ token } }`, { u: who, p: PASSWORD })).login.token;

const freePort = () => new Promise((ok) => { const s = net.createServer(); s.listen(0, () => { const { port } = s.address(); s.close(() => ok(port)); }); });

/** Starts a fresh browser profile on a free port and returns the page helpers. `prefix` names the screenshots. */
export async function start(prefix) {
    fs.mkdirSync(SHOTS, { recursive: true });
    const port = await freePort();
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'binder-e2e-'));
    const browser = spawn(BROWSER, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
    let ws;
    for (let i = 0; i < 40 && !ws; i++) { try { const p = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch { await sleep(500); } }
    if (!ws) throw new Error(`No browser on port ${port}. Set E2E_BROWSER to a Chromium-based browser.`);
    await new Promise((r) => ws.addEventListener('open', r));
    let id = 0, problems = [], failed = 0;
    const pending = new Map(), listeners = [];
    ws.addEventListener('message', (e) => {
        const m = JSON.parse(e.data);
        if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
        for (const [method, fn] of listeners) if (m.method === method) fn(m.params);
        if (m.method === 'Runtime.exceptionThrown') problems.push(`exception: ${m.params.exceptionDetails.exception?.description?.split('\n')[0]}`);
        if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(`console: ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 200)}`);
    });
    /** Calls `fn(params)` on every DevTools event named `method` (e.g. Page.fileChooserOpened). */
    const on = (method, fn) => listeners.push([method, fn]);
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => { if (pending.delete(i)) r({}); }, 15000); });
    const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
    await send('Page.enable'); await send('Runtime.enable');

    const text = async () => (await ev('document.body.innerText')) ?? '';
    const waitText = async (re, ms = 15000) => { for (let t = 0; t < ms; t += 300) { if (re.test(await text())) return true; await sleep(300); } return false; };
    // The last control whose label (or text) is exactly `label`, else the last that starts with it.
    const find = (label) => `(() => { const all = [...document.querySelectorAll('[role=button],[role=link],[role=tab],[role=checkbox],[role=radio],[role=switch],input[type=checkbox],button,a')].reverse(); const l = (b) => (b.getAttribute('aria-label') ?? b.innerText).trim(); return all.find((b) => l(b) === ${JSON.stringify(label)}) ?? all.find((b) => l(b).startsWith(${JSON.stringify(label)})); })()`;
    const labels = () => ev(`[...document.querySelectorAll('[role=button],[role=link]')].map((b) => (b.getAttribute('aria-label') ?? b.innerText).trim())`);
    const click = async (label) => {
        const r = await ev(`(() => { const el = ${find(label)}; if (!el) return null; el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
        if (!r) return false;
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', clickCount: 1 });
        await sleep(200); return true;
    };
    const disabled = (label) => ev(`(() => { const el = ${find(label)}; return el ? el.getAttribute('aria-disabled') === 'true' : null; })()`);
    const typeInto = (label, v) => ev(`(() => { const el = document.querySelector('[aria-label=${JSON.stringify(label)}]'); if (!el) return false; const set = Object.getOwnPropertyDescriptor((el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement).prototype, 'value').set; set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    const shot = async (name) => { const p = await send('Page.captureScreenshot', { format: 'png' }); if (p.result) fs.writeFileSync(path.join(SHOTS, `${prefix}-${name}.png`), Buffer.from(p.result.data, 'base64')); };
    const check = (ok, what) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${problems.length ? '  problems: ' + JSON.stringify([...new Set(problems)].slice(0, 3)) : ''}`); problems = []; };
    const back = async () => { await ev('history.back()'); await sleep(900); };
    /** Types into the sign-in screen that is showing. */
    const login = async (who) => { if (await click('I work at the school')) await sleep(300); await typeInto('Email or username', who); await typeInto('Password', PASSWORD); return click('Sign in'); };
    /** A cleared device shows the first-run tour (#94) once per account: skip it so it doesn't cover the screen. */
    const skipTour = async () => { if (await waitText(/Log in a minute|Your child's week/, 8000)) { await click('Skip tour'); await sleep(300); } };
    /** A clean app (nothing stored), then sign in; resolves when `until` shows (false after 15 s). */
    const freshSignIn = async (who, until = /Good (morning|afternoon|evening)|Magandang (umaga|tanghali|hapon|gabi)/) => {
        await send('Page.navigate', { url: APP }); await sleep(1200); await ev('localStorage.clear()'); await send('Page.navigate', { url: APP });
        await waitText(/Education Binder/);
        await login(who);
        await skipTour();
        return waitText(until);
    };
    const finish = () => { ws.close(); browser.kill(); console.log(failed ? `${failed} check(s) FAILED` : 'all checks passed'); process.exit(failed ? 1 : 0); };
    const fail = (e) => { console.error('WALK FAILED', e.stack); failed++; finish(); };
    return { on, send, ev, text, waitText, find, labels, click, disabled, typeInto, shot, check, back, login, skipTour, freshSignIn, finish, fail };
}
