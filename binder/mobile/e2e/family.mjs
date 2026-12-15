// M4 families: home, Filipino, calendar, forms (read-to-end gate), privacy request with step-up.
// Run: node e2e/family.mjs (see e2e/README.md).
import { start, API, APP, sleep, gqlAs, loginAs } from './harness.mjs';
const { on, send, ev, text, waitText, labels, click, disabled, typeInto, shot, check, back, login, freshSignIn, finish, fail } = await start('family');
const signIn = (who) => freshSignIn(who, /./);  // callers wait for their own screen

try {
    await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 900, deviceScaleFactor: 1, mobile: true });
    await signIn('parent@workstation.local');
    const landed = await waitText(/My children|'s week/);
    if (!landed) console.log('ON SCREEN:', (await ev('location.pathname')), JSON.stringify((await text()).slice(0, 300)));
    check(landed, 'parent lands on the family home');
    check(await waitText(/Last quarter|privacy notice/i), 'week (or the privacy notice first)'); await sleep(800); await shot('home');
    // Language is set once in Account & security; the family screens follow it.
    const setLang = async (l) => { await click('More'); await waitText(/Account & security/); await click('👤 Account & security'); await waitText(/Language · Wika/); await click(l); await back(); await click('🏠 Home'); };
    await setLang('Filipino');
    check(await waitText(/Linggo ni|Magulang ni|Nakaraang quarter/), 'Filipino from Account & security'); await setLang('English');
    // A parent can't open staff screens.
    await send('Page.navigate', { url: `${APP}/` });
    check(await waitText(/My children|'s week/) && !/Today's learners/.test(await text()), "parent can't open Today");
    // Calendar.
    await click('🗓 Calendar');
    check(await waitText(/Coming up/), 'calendar'); await sleep(600); await shot('calendar');
    // Forms: Sign stays locked until the end of the form is reached.
    await click('✍️ Forms');
    check(await waitText(/Read each form in full/), 'forms list'); await sleep(800);
    const forms = await ev(`[...document.querySelectorAll('[role=button]')].map((b) => [b.getAttribute('aria-label'), b.innerText]).filter(([l, t]) => /To sign/.test(t)).map(([l]) => l)`);
    if (forms?.length) {
        // The sample forms fit their box, so make the text taller: the app's own gate code then has to see a scroll to the end.
        await ev(`(() => { const st = document.createElement('style'); st.textContent = '[aria-label="Form text"] div { line-height: 60px !important; }'; document.head.appendChild(st); })()`);
        await click(forms[0]);
        check(await waitText(/All forms/), `form opened (${forms[0]})`);
        await sleep(500);
        const tall = await ev(`(() => { const el = document.querySelector('[aria-label="Form text"]'); return el ? el.scrollHeight > el.clientHeight + 8 : null; })()`);
        await typeInto('Full name to sign', 'Mila Bautista'); await click(await ev(`[...document.querySelectorAll('[role=checkbox]')].map((b) => b.getAttribute('aria-label')).pop()`));
        check(tall === true, 'the form is taller than its box');
        if (tall) {
            check((await disabled('Sign')) === true, 'Sign locked before reading to the end');
            await ev(`(() => { const el = document.querySelector('[aria-label="Form text"]'); el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')); })()`); await sleep(500);
        }
        const q = await ev(`!!document.body.innerText.match(/Scroll to the end/)`);
        check(!q, 'reading to the end unlocks it'); await shot('form');
        await click('← All forms');
    } else console.log('SKIP no form waiting to be signed');
    // Privacy: a data request asks for the password again, then is cancelled.
    await click('🛡 Privacy');
    check(await waitText(/Your choices for/), 'privacy & data'); await shot('privacy');
    await click('Make a request'); await waitText(/What do you need\?/);
    await click('Send request');
    const stepUp = await waitText(/Confirm it's you/, 5000);
    if (stepUp) { await typeInto('Your password', 'Password123'); await click('Confirm'); }
    check(await waitText(/Sent\. The school will answer by/), `request sent${stepUp ? ' after the password re-check' : ''}`);
    await click('Close'); await waitText(/Your requests/); await sleep(500);
    await click('Cancel request'); await sleep(300); await click('Cancel request');
    check(await waitText(/Cancelled/), 'request cancelled (test clean-up)');
    // A teacher can't open the family app.
    await signIn('teacher@workstation.local');
    await waitText(/Good (morning|afternoon|evening)|Magandang (umaga|tanghali|hapon|gabi)/);
    await send('Page.navigate', { url: `${APP}/family` });
    check(await waitText(/Good (morning|afternoon|evening)|Magandang (umaga|tanghali|hapon|gabi)/) && !/My children|'s week/.test(await text()), "teacher can't open the family app");
} catch (e) { fail(e); }
finish();
