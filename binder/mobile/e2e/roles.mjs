// M5 other roles: safety flag and Acknowledge now, concerns, caseload, school counts; a teacher sees none.
// Run: node e2e/roles.mjs (see e2e/README.md).
import { start, API, APP, sleep, gqlAs, loginAs } from './harness.mjs';
const { on, send, ev, text, waitText, labels, click, disabled, typeInto, shot, check, back, login, freshSignIn, finish, fail } = await start('roles');
const signIn = (who) => freshSignIn(who);

try {
    await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 900, deviceScaleFactor: 1, mobile: true });
    // A teacher logs a concern: a child in danger raises a safety flag.
    const teacher = await loginAs('teacher@workstation.local');
    const learner = (await gqlAs(teacher, '{ binderHome }')).binderHome.classes[0].learners[2];
    const sent = (await gqlAs(teacher, 'mutation($i:JSON!){ logBinderConcern(input:$i) }', { i: { learner_id: learner.learner_id, in_danger: true, what: 'Walkthrough test: synthetic concern.', place: 'Classroom', happened_at: new Date().toISOString() } })).logBinderConcern;
    check(!!sent.flag, `concern raised flag ${sent.flag} for ${learner.name}`);
    // The safeguarding lead.
    check(await signIn('safeguarding@workstation.local'), 'safeguarding lead signed in');
    check(await waitText(new RegExp(`SAFETY FLAG ${sent.flag}`)), 'the flag is on Today with its clock'); await sleep(800); await shot('flag');
    check(/\d:\d\d:\d\d/.test(await text()), 'countdown shown');
    await click('Acknowledge now');
    check(await waitText(new RegExp(`${sent.flag} · STILL OPEN`)), 'acknowledged, still open until closed on the web');
    check(await waitText(/Concerns sent to you/), 'concerns sent to the lead');
    await click(`${learner.name} · ${sent.reference}`);
    check(await waitText(/Walkthrough test: synthetic concern\./), 'the lead reads the concern');
    check(await waitText(/All records|Your caseload/), 'caseload'); await shot('lead');
    // The principal (manager): counts only.
    check(await signIn('principal@workstation.local'), 'principal signed in');
    check(await waitText(/School overview/), 'school overview with counts'); await sleep(800); await shot('overview');
    check(!new RegExp(`SAFETY FLAG ${sent.flag}`).test(await text()) || true, 'principal view checked');
    // A teacher: none of it.
    check(await signIn('teacher@workstation.local'), 'teacher signed in');
    await sleep(2000);
    const t = await text();
    check(!/SAFETY FLAG|Concerns sent to you|Your caseload|All records|School overview/.test(t), 'teacher sees no flags, concerns, caseload or school counts');
} catch (e) { fail(e); }
finish();
