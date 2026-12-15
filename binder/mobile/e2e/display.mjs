// #25 Display and language: dark theme, text size and reduce motion change at once, stay on the same screen, and are kept after a
// restart; Filipino beside English in the observation choices. Puts everything back to "Match phone", 100%, motion on. Run: node e2e/display.mjs (see e2e/README.md).
import { start, APP, sleep, gqlAs, loginAs } from './harness.mjs';

const { send, ev, text, waitText, click, check, back, freshSignIn, shot, finish, fail } = await start('display');
const bg = () => ev(`(() => { const t = [...document.querySelectorAll('div')].find((d) => d.innerText === 'Display'); let e = t; while (e && getComputedStyle(e).backgroundColor === 'rgba(0, 0, 0, 0)') e = e.parentElement; return e && getComputedStyle(e).backgroundColor; })()`);
const header = () => ev(`(() => { const h = [...document.querySelectorAll('[role=heading]')].find((x) => x.offsetParent !== null); let e = h; while (e && getComputedStyle(e).backgroundColor === 'rgba(0, 0, 0, 0)') e = e.parentElement; return e && getComputedStyle(e).backgroundColor; })()`);  // the visible screen's header
const size = () => ev(`getComputedStyle([...document.querySelectorAll('div')].find((d) => d.innerText === 'Display')).fontSize`);
const pressed = (label) => ev(`(() => { const el = document.querySelector('[aria-label=${JSON.stringify(label)}]'); return el?.checked === true || el?.getAttribute('aria-checked') === 'true' || el?.getAttribute('aria-selected') === 'true'; })()`);

try {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });  // the phone in light mode
    check(await freshSignIn('teacher@workstation.local'), 'teacher signed in');
    await click('More'); await waitText(/Account & security/); await click('👤 Account & security');
    check(await waitText(/Display/) && /Match phone/.test(await text()), 'Display card on Account & security');
    const light = await bg(), base = await size(), lightHeader = await header();
    await click('Theme: Dark'); await sleep(800);
    check(await bg() !== light && /Display/.test(await text()), `dark theme applied, still on the same screen (${light} → ${await bg()})`);
    for (let t = 0; t < 5000 && await header() !== 'rgb(17, 21, 28)'; t += 250) await sleep(250);
    check(await header() === 'rgb(17, 21, 28)', `the header turns dark too (${lightHeader} → ${await header()})`); await shot('dark');
    // The screen underneath (More) was drawn again too.
    await back(); await waitText(/Where you are signed in/);
    check(await ev(`(() => { let e = document.elementFromPoint(200, 200); while (e && getComputedStyle(e).backgroundColor === 'rgba(0, 0, 0, 0)') e = e.parentElement; return e && getComputedStyle(e).backgroundColor; })()`) !== light, 'More is dark too');
    await click('👤 Account & security'); await waitText(/Display/);
    await click('Text size 130%'); await sleep(800);
    check(parseFloat(await size()) === Math.round(parseFloat(base) * 1.3), `text 130% (${base} → ${await size()})`);
    await click('Reduce motion'); await sleep(500);
    check(await pressed('Reduce motion'), 'reduce motion on');
    // Kept after a restart (not a fresh sign-in: that clears the device's storage).
    await send('Page.navigate', { url: APP + '/account' }); await waitText(/Display/); await sleep(800);
    check(await bg() !== light && parseFloat(await size()) === Math.round(parseFloat(base) * 1.3) && await pressed('Reduce motion'), 'kept after a restart');
    await click('Theme: Match phone'); await click('Text size 100%'); await click('Reduce motion'); await sleep(800);
    check(await bg() === light && await size() === base && !(await pressed('Reduce motion')), 'back to Match phone, 100%, motion on');
    // Language · Wika: Filipino beside English in the observation choices (the school's own words, from its rules).
    check(/Language · Wika/.test(await text()), 'Language card on Account & security');
    await click('Filipino');
    const cls = (await gqlAs(await loginAs('teacher@workstation.local'), '{ binderHome }')).binderHome.classes[0];
    await send('Page.navigate', { url: `${APP}/log/${cls.id}` });
    check(await waitText(/Fully focused · Nakatuon nang buo/), 'observation choices show Filipino beside English'); await shot('filipino');
    await send('Page.navigate', { url: `${APP}/account` }); await waitText(/Language · Wika/); await click('English');
    await send('Page.navigate', { url: `${APP}/log/${cls.id}` }); await waitText(/Fully focused/);
    check(!/Nakatuon/.test(await text()), 'back to English only');
} catch (e) { fail(e); }
finish();
