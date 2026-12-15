// M6: class note, portfolio, More, notifications, account, conferences; a parent's More.
// Run: node e2e/more.mjs (see e2e/README.md).
import { start, API, APP, sleep, gqlAs, loginAs } from './harness.mjs';
const { on, send, ev, text, waitText, labels, click, disabled, typeInto, shot, check, back, login, freshSignIn, finish, fail } = await start('more');

try {
    await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 900, deviceScaleFactor: 1, mobile: true });
    check(await freshSignIn('teacher@workstation.local'), 'teacher signed in');
    // #11 class note by hand.
    check(await click('📝 Class note'), 'class note button on Today');
    check(await waitText(/Write what happened once/), 'class note screen');
    await ev(`(() => { const el = document.querySelector('[aria-label="What happened"]'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(el, 'Walkthrough test: group work on pond habitats.'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await click('＋ Add entries by hand');
    check(await waitText(/Write an entry for each learner/), 'entry drafted');
    await ev(`(() => { const el = document.querySelector('[aria-label="Entry 1"]'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(el, 'Walkthrough test: named three pond animals.'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(300); await shot('note-draft');
    await click('Save 1 entry');
    check(await waitText(/1 entry saved to learners' records/), 'class note saved');
    check(await waitText(/Earlier class notes/), 'shows under earlier class notes');
    await back();
    // #45 portfolio on a learner page.
    const learner = await ev(`[...document.querySelectorAll('[role=link]')].map((b) => b.getAttribute('aria-label')).find((l) => l && /^[A-Z][a-z]+ [A-Z]/.test(l))`);
    await click(learner);
    check(await waitText(/Portfolio/), `portfolio on ${learner}'s page`);
    check(await waitText(/Portfolio is empty|Approved|Draft · review/), 'portfolio loaded'); await sleep(800); await shot('portfolio');
    await back();
    // #40 More, #37 notifications, #39 account.
    // The bottom tabs (#1): More and Alerts are tabs; switching replaces the screen, so tabs (not Back) move between them.
    check(await click('More'), 'More tab on Today');
    check(await waitText(/Account & security/) && /Conferences/.test(await text()), 'More lists conferences, account, devices');
    await click('🔔 Alerts');
    check(await waitText(/all caught up|Mark all|Unread|\d{1,2}:\d\d/), 'Alerts tab: the notifications list'); await shot('notifications');
    await click('More'); await waitText(/Account & security/);
    await click('👤 Account & security');
    check(await waitText(/teacher@workstation\.local/), 'account shows the email');
    await typeInto('Current password', 'Wrong-password-1'); await typeInto('New password', 'Another-Pass-123'); await typeInto('New password again', 'Another-Pass-123');
    await click('Change password');
    check(await waitText(/Current password is incorrect/), 'wrong current password refused (password unchanged)');
    await click('Use an authenticator app');
    check(await waitText(/Scan this with an authenticator app/) && !!(await ev(`!!document.querySelector('img[src^="data:image/png"], [aria-label="QR code for the authenticator app"]')`)), '2-step setup shows the QR code'); await shot('account');
    await click('Cancel');
    await back();
    // #110 conferences: open one time a month out.
    await click('🗓 Conferences');
    check(await waitText(/families booked/), 'conferences');
    // A different day and time each run: the same time can't be opened twice.
    const day = new Date(Date.now() + (20 + Math.floor(Math.random() * 300)) * 864e5).toISOString().slice(0, 10);
    await typeInto('Day', day); await typeInto('From', `${String(8 + Math.floor(Math.random() * 9)).padStart(2, '0')}:${String(Math.floor(Math.random() * 4) * 15).padStart(2, '0')}`); await typeInto('How many', '1');
    await click('Open 1 times');
    check(await waitText(/1 time opened/), 'opened a conference time'); await shot('conferences');
    // A parent: More without Conferences.
    check(await freshSignIn('parent@workstation.local', /My children|'s week|privacy notice/i), 'parent signed in');
    await click('More');
    check(await waitText(/Account & security/) && !/Conferences|Notifications/.test(await text()), "parent's More has no Conferences or Notifications");
    // A parent's notifications are the bell at the top left of the family screens.
    await click('🏠 Home'); await waitText(/My children|'s week|privacy notice/i);
    await click('🔔 Notifications');
    check(await waitText(/all caught up|Mark all|\d{1,2}:\d\d/), "parent's notifications");
} catch (e) { fail(e); }
finish();
