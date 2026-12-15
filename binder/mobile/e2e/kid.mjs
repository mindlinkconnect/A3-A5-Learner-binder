// M2 Kid mode: start with a PIN, check-ins, goal, our group, idle lock, wrong PIN, end.
// Run: node e2e/kid.mjs (see e2e/README.md).
import { start, API, APP, sleep, gqlAs, loginAs } from './harness.mjs';
const { on, send, ev, text, waitText, labels, click, disabled, typeInto, shot, check, back, login, freshSignIn, finish, fail } = await start('kid');
const PIN = '2468';  // the class PIN this walk sets when it starts Kid mode
const signIn = async () => { await login('teacher@workstation.local'); if (await waitText(/Log in a minute/, 5000)) await click('Skip tour'); return waitText(/Good (morning|afternoon|evening)|Magandang (umaga|tanghali|hapon|gabi)/); };

try {
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: APP }); await sleep(1500); await ev('localStorage.clear()'); await send('Page.navigate', { url: APP });
    await waitText(/Education Binder/);
    check(await signIn(), 'teacher signed in');
    await click('😊 Kid mode');
    check(await waitText(/Goals this week/), 'Kid mode start screen'); await sleep(1000);
    const goalFor = await ev(`document.querySelector('[aria-label^="Goal for "]')?.getAttribute('aria-label')`);
    const goalKid = goalFor.replace('Goal for ', '');
    await typeInto(goalFor, 'I will read one page by myself'); await sleep(300); await click('Save');
    check(await waitText(/I will read one page/), `goal saved for ${goalKid}`);
    await typeInto('PIN', PIN); await typeInto('PIN again', '1357'); await click('Start Kid mode');
    check(await waitText(/don't match/), 'mismatched PINs refused');
    await typeInto('PIN again', PIN); await click('Start Kid mode');
    check(await waitText(/You'll be signed out of this tablet/), 'asks before signing the teacher out');
    await click('Yes, start Kid mode');
    check(await waitText(/Hi! Who are you\?/), 'Kid mode shows the names'); await sleep(500); await shot('names');
    check((await ev(`localStorage.getItem('binder.token')`)) == null && (await ev(`!!localStorage.getItem('binder.kidToken')`)), 'staff token gone, kid token kept');
    // Child 1 checks in: fine.
    const names = (await labels()).filter((l) => l !== 'Teacher');
    const other = names.find((n) => !n.startsWith(goalKid.split(' ')[0]));
    await click(other); await waitText(/How I feel/); await click('How I feel'); await waitText(/How do you feel today/); await shot('feel');
    await click('Happy'); await waitText(/My learning was/); await click('Growing'); await waitText(/talk to a grown-up/); await click("No, I'm okay");
    check(await waitText(/Thank you/), `${other} checked in`);
    check(await waitText(/Hi! Who are you\?/, 8000), 'back to the names after thanks');
    check(/✓ checked in/.test(await text()), 'checked-in mark on the names');
    // Child 2 (the one with a goal) asks to talk, then rates the goal.
    const kid2 = (await labels()).find((n) => n.startsWith(goalKid.split(' ')[0]));
    await click(kid2); await waitText(/My goal this week/); await shot('menu');
    await click('How I feel'); await waitText(/How do you feel/); await click('Worried'); await waitText(/My learning/); await click('Skip'); await waitText(/talk to a grown-up/);
    await click('Yes, please');
    check(await waitText(/A grown-up will come and find you/), `${kid2} asked to talk`);
    await waitText(/Hi! Who are you\?/, 8000);
    await click(kid2); await waitText(/My goal this week/); await click('My goal this week');
    check(await waitText(/I will read one page by myself/), 'child sees their goal'); await shot('goal');
    await click('Great'); await waitText(/What will I do next/); await click('Keep going');
    check(await waitText(/Great thinking/), 'goal rated');
    await waitText(/Hi! Who are you\?/, 8000);
    // A child walks away mid-way: after a minute without a tap the next child sees only the names.
    await click(other); await waitText(/How I feel/);
    await sleep(62_000);
    check(/Hi! Who are you\?/.test(await text()) && !/How I feel/.test(await text()), 'idle for a minute returns to the names');
    // Leave: wrong PIN, then right PIN.
    await click('Teacher'); await waitText(/Teacher PIN/);
    for (const d of '1111') await click(d); await click('OK');
    check(await waitText(/Wrong PIN/) && /Teacher PIN/.test(await text()), 'wrong PIN keeps Kid mode'); await shot('pin');
    for (const d of PIN) await click(d); await click('OK');
    check(await waitText(/Education Binder/), 'right PIN returns to sign-in');
    check((await ev(`localStorage.getItem('binder.kidToken')`)) == null, 'kid token removed');
    // The teacher sees the talk request on Today.
    await waitText(/Email or username/);
    check(await signIn(), 'teacher signed in again');
    check(await waitText(/Asked to talk to a grown-up/), 'talk request on Today'); await shot('today-talk');
    await click("I've talked with them");
    check(await waitText(/Good/) && !(await waitText(/Asked to talk/, 3000)), 'talk request marked done');
} catch (e) { fail(e); }
finish();
