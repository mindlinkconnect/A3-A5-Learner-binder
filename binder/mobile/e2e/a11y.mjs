// Accessibility: axe-core's WCAG 2.1 A/AA rules on the main staff and family screens (labels, contrast, roles).
// A screen reader on a real device is still the final check; this catches what can be caught in a browser.
// Run: node e2e/a11y.mjs, and node e2e/a11y.mjs dark for the dark theme (the phone set to dark mode). See e2e/README.md.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { start, APP, sleep, gqlAs, loginAs } from './harness.mjs';

const AXE = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const DARK = process.argv[2] === 'dark';
const { send, ev, waitText, click, labels, typeInto, check, freshSignIn, finish, fail } = await start(DARK ? 'a11y-dark' : 'a11y');

const audit = async (name) => {
    await sleep(1500);
    await ev(AXE + ';0');  // ';0': don't send the axe object back over DevTools
    const found = await ev(`axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } }).then((r) => r.violations.map((v) => v.impact + ' ' + v.id + ' x' + v.nodes.length + ': ' + v.nodes[0].html.slice(0, 120)))`);
    check(Array.isArray(found) && found.length === 0, `${DARK ? 'dark · ' : ''}${name}: no WCAG A/AA violations${found?.length ? '\n    ' + found.join('\n    ') : ''}`);
};
const go = async (path, until) => { await send('Page.navigate', { url: APP + path }); await waitText(until); };

try {
    await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 900, deviceScaleFactor: 1, mobile: true });
    // The phone's dark mode, set either way: the app follows it, and so would this browser's own setting.
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: DARK ? 'dark' : 'light' }] });
    await send('Page.navigate', { url: APP }); await sleep(1500); await ev('localStorage.clear()'); await send('Page.navigate', { url: APP });
    await waitText(/Education Binder/);
    if (DARK) check(await ev(`[...document.querySelectorAll('div')].some((d) => getComputedStyle(d).backgroundColor === 'rgb(17, 21, 28)')`), 'the app follows the phone into dark mode');
    await audit('sign in');
    await freshSignIn('teacher@workstation.local'); await audit('Today');
    const cls = (await gqlAs(await loginAs('teacher@workstation.local'), '{ binderHome }')).binderHome.classes[0];
    await go(`/log/${cls.id}`, /Save/); await audit('class log');
    await go(`/learner/${cls.learners[0].learner_id}`, /Observation log/); await audit('learner');
    await go(`/note/${cls.id}`, /Write what happened once/); await audit('class note');
    await go('/more', /Account & security/); await audit('More');
    await go('/notifications', /Mark all|Nothing here/); await audit('notifications');
    await go('/account', /2-step sign-in/); await audit('account');
    await go('/conferences', /families booked/); await audit('conferences');
    await go('/concern', /concern/i); await audit('log a concern');
    await go('/devices', /Wipe|No devices/); await audit('devices');
    await go(`/kid-start?classId=${cls.id}&name=Class`, /PIN/); await audit('Kid mode start');
    // Kid mode itself: the names, a child's menu, the teacher PIN pad. No check-in is recorded.
    const PIN = '2468';
    await typeInto('PIN', PIN); await typeInto('PIN again', PIN); await click('Start Kid mode');
    await waitText(/You'll be signed out of this tablet/); await click('Yes, start Kid mode');
    check(await waitText(/Hi! Who are you\?/), 'Kid mode started'); await audit('Kid mode names');
    await click((await labels()).find((l) => l !== 'Teacher')); await waitText(/How I feel/); await audit('Kid mode menu');
    await waitText(/Hi! Who are you\?/, 75000);  // the one-minute idle clock returns to the names
    await click('Teacher'); await waitText(/Teacher PIN/); await audit('Kid mode PIN pad');
    for (const d of PIN) await click(d); await click('OK');
    check(await waitText(/Education Binder/), 'Kid mode ended');
    await freshSignIn('parent@workstation.local', /My children|'s week|privacy notice/i); await audit('family home');
    await go('/family/calendar', /Coming up/); await audit('family calendar');
    await go('/family/forms', /Read each form/); await audit('family forms');
    await go('/family/privacy', /Privacy/); await audit('family privacy');
} catch (e) { fail(e); }
finish();
