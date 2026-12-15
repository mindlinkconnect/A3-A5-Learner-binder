// M1 teacher's tablet and phone: sign in, Today, roster, log offline and sync, learner page, concern.
// Run: node e2e/teacher.mjs (see e2e/README.md).
import { start, API, APP, sleep, gqlAs, loginAs } from './harness.mjs';
const { on, send, ev, text, waitText, labels, click, disabled, typeInto, shot, check, back, login, skipTour, freshSignIn, finish, fail } = await start('teacher');
await send('Network.enable');

try {
    for (const [size, w, h] of [['tablet', 1280, 800], ['phone', 412, 900]]) {
        await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: size === 'phone' });
        await send('Network.clearBrowserCookies');
        await send('Page.navigate', { url: APP }); await sleep(1500); await ev('localStorage.clear(); indexedDB.databases?.().then(() => 0)'); await send('Page.navigate', { url: APP });
        check(await waitText(/Education Binder/), `${size}: sign-in screen`);
        // The shared sign-in taps "I work at the school" on the welcome page (#31) first.
        await login('teacher@workstation.local'); await skipTour();
        check(await waitText(/Good (morning|afternoon|evening)|Magandang (umaga|tanghali|hapon|gabi)/), `${size}: Today after sign-in`); await sleep(800); await shot(`${size}-today`);
        // Log one learner online.
        const logBtn = await ev(`[...document.querySelectorAll('[role=button]')].map((b) => b.getAttribute('aria-label')).find((l) => /^Log /.test(l ?? '') && l !== 'Log a concern')`);
        await click(logBtn ?? '＋ Log observation · ~2 min');
        check(await waitText(/Save · next|Save entry/), `${size}: log screen (${logBtn})`); await sleep(600);
        const first = await ev(`document.querySelector('[aria-label^="Observation for "]')?.getAttribute('aria-label')`);
        await click('Math'); await typeInto('', '');
        await ev(`(() => { const n = [...document.querySelectorAll('[role=button]')].filter((b) => /^(Attention|Participation)/.test(b.closest('div')?.innerText ?? '')); return n.length; })()`);
        // Pick the first option of the first observation row by tapping the first chip after the Type chips.
        const picked = await ev(`(() => { const chips = [...document.querySelectorAll('[role=button]')]; const i = chips.findIndex((b) => b.innerText === 'Summative'); chips[i + 1].click(); return chips[i + 1].innerText; })()`);
        await shot(`${size}-log`);
        await click(await ev(`[...document.querySelectorAll('[role=button]')].map((b) => b.getAttribute('aria-label')).find((l) => /^Save/.test(l ?? ''))`));
        check(await waitText(/✓/), `${size}: saved online (${first}, ${picked})`);
        // Offline: the next learner's entry waits on the tablet.
        await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
        await ev(`window.dispatchEvent(new Event('offline'))`);
        await ev(`(() => { const chips = [...document.querySelectorAll('[role=button]')]; const i = chips.findIndex((b) => b.innerText === 'Summative'); chips[i + 1].click(); })()`);
        await click(await ev(`[...document.querySelectorAll('[role=button]')].map((b) => b.getAttribute('aria-label')).find((l) => /^Save/.test(l ?? ''))`));
        check(await waitText(/⏳/), `${size}: saved offline, waiting`); await shot(`${size}-offline`);
        await ev('history.back()'); // in-app back to Today, which reloads from the tablet's copy
        check(await waitText(/Good (morning|afternoon|evening)|Magandang (umaga|tanghali|hapon|gabi)/), `${size}: Today offline from the device copy`);
        check(await waitText(/⏳ 1 waiting/), `${size}: sync chip shows the waiting entry`); await shot(`${size}-today-offline`);
        // Back online: the queue drains.
        await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
        await ev(`window.dispatchEvent(new Event('online'))`);
        await sleep(1500); await send('Page.reload');
        let drained = false; for (let t = 0; t < 20 && !drained; t++) { await sleep(500); drained = /⟳ Synced/.test((await text()) ?? ''); }
        check(drained, `${size}: queue sent after reconnect`);
        // Learner page.
        const lname = await ev(`[...document.querySelectorAll('[role=link]')].map((b) => b.getAttribute('aria-label')).find(Boolean)`);
        await click(lname);
        check(await waitText(/A³ ·|open to this learner's teachers/), `${size}: learner page (${lname})`); await sleep(800); await shot(`${size}-learner`);
        await click('🚩 Log a concern');
        check(await waitText(/Is a child in danger right now\?/), `${size}: concern form`); await shot(`${size}-concern`);
        await send('Page.navigate', { url: APP }); await waitText(/Good/);
        await click('More'); await waitText(/Account & security/); await click('Sign out');
        check(await waitText(/Education Binder/), `${size}: signed out`);
        const left = await ev(`Object.keys(localStorage).filter((k) => k.startsWith('binder.u.')).length`);
        check(left === 0, `${size}: sign-out wiped this user's data (${left} keys left)`);
    }
} catch (e) { fail(e); }
finish();
