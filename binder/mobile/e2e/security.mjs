// #33 #39 #25 Sign-in and Account & security, all the way through: "Forgot password?", profile, 2-step with an
// authenticator app (codes computed here exactly as an authenticator app does), backup codes, signing in with each, a used
// backup code refused, "Trust this device" (no code next time), the daily logging reminder, then 2-step off again.
// Leaves the teacher as it found it (2-step off, no new trusted device, reminder as before) even if a step fails. Run: node e2e/security.mjs (see e2e/README.md).
import { createHmac } from 'node:crypto';
import { start, APP, API, PASSWORD, gqlAs, loginAs, sleep } from './harness.mjs';

const WHO = 'teacher@workstation.local';

/** RFC 6238: SHA-1, 30 s, 6 digits, base32 secret (otplib's defaults, which the server uses). */
export function totp(secret, at = Date.now()) {
    const bits = [...secret.replace(/=+$/, '').toUpperCase()].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
    const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
    const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
    const h = createHmac('sha1', key).update(msg).digest();
    const o = h[19] & 15;
    return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
// RFC 6238 appendix B test vector (secret "12345678901234567890" in base32, T = 59 s).
if (totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 59000) !== '287082') throw new Error('totp() is wrong');

let secret = null;
let trustedBefore = null, prefsBefore = null;
/** Turns 2-step off through the API, whatever state the walk stopped in; drops the trust and reminder it added. */
async function cleanUp() {
    const { login } = await gqlAs(null, 'mutation($u:String!,$p:String!){ login(identifier:$u, password:$p){ token requires2fa challengeToken } }', { u: WHO, p: PASSWORD });
    let token = login.token;
    if (login.requires2fa) {
        if (!secret) return console.log('CLEANUP: 2-step is on and the key is unknown; turn it off by hand');
        token = (await gqlAs(null, 'mutation($c:String!,$k:String!){ verifyTwoFaChallenge(challengeToken:$c, code:$k){ token } }', { c: login.challengeToken, k: totp(secret) })).verifyTwoFaChallenge.token;
    }
    const { me } = await gqlAs(token, '{ me { two_fa_enabled } }');
    if (me.two_fa_enabled) await gqlAs(token, 'mutation{ disableTotp }');
    for (const t of (await gqlAs(token, '{ myTrustedIps { id } }')).myTrustedIps) if (trustedBefore && !trustedBefore.includes(t.id)) await gqlAs(token, 'mutation($i:String!){ removeTrustedIp(id:$i) }', { i: t.id });
    if (prefsBefore) await gqlAs(token, 'mutation($i:JSON!){ saveBinderPrefs(input:$i) }', { i: { reminder_on: prefsBefore.reminder_on, reminder_time: prefsBefore.reminder_time, tz_offset: -new Date().getTimezoneOffset() } });
}

const { send, ev, text, waitText, click, typeInto, shot, check, freshSignIn, login, finish, fail } = await start('security');
const account = async () => { await click('More'); await waitText(/Account & security/); await click('👤 Account & security'); return waitText(/2-step sign-in/); };
/** Waits until the next 30 s step, so a code is never reused (the server may refuse a replay). */
const nextStep = async () => { const ms = 30000 - (Date.now() % 30000) + 500; await new Promise((r) => setTimeout(r, ms)); };

try {
    { const t = await loginAs(WHO); trustedBefore = (await gqlAs(t, '{ myTrustedIps { id } }')).myTrustedIps.map((x) => x.id); prefsBefore = (await gqlAs(t, '{ binderPrefs }')).binderPrefs; }
    // Forgot password: the same answer whether or not the account exists.
    await send('Page.navigate', { url: APP }); await sleep(1200); await ev('localStorage.clear()'); await send('Page.navigate', { url: APP });
    // The welcome page (#31) comes first on a cleared device: through it to the sign-in form.
    await waitText(/Education Binder/); if (await click('I work at the school')) await sleep(300);
    await click('Forgot password?'); check(await waitText(/We'll email you a link/), 'Forgot password? opens the reset form');
    await typeInto('Email', 'nobody-here@workstation.local'); await click('Send reset link');
    check(await waitText(/If that email has an account, a reset link is on its way/), 'reset requested (no hint whether the account exists)');
    await click('Back to sign in'); check(await waitText(/Email or username/), 'back to sign in');
    check(await freshSignIn(WHO), 'teacher signed in');
    check(await account(), 'Account & security opens');
    // Profile: save the same name back (a real save, nothing changes).
    const first = await ev(`document.querySelector('input[aria-label="First name"]')?.value`);
    if (first) { await click('Save profile'); check(await waitText(/Saved/), 'profile saves'); }
    // 2-step with an authenticator app.
    await click('Use an authenticator app');
    check(await waitText(/Scan this with an authenticator app/), 'setup shows the QR code and key');
    secret = (await text()).match(/\b[A-Z2-7]{16,}\b/)?.[0] ?? null;
    check(!!secret, 'the key is shown for typing in by hand');
    await typeInto('Code from the app', '000000'); await click('Turn on');
    check(await waitText(/Invalid TOTP code/), 'a wrong code is refused');
    await typeInto('Code from the app', totp(secret)); await click('Turn on');
    check(await waitText(/Your backup codes/), '2-step on with a correct code; backup codes shown');
    const codes = (await text()).match(/[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}/g) ?? [];
    check(codes.length === 10, `10 backup codes (${codes.length})`);
    check(/On · authenticator app\. Backup codes left: 10/.test(await text()), 'shows On · authenticator app, 10 left'); await shot('on');
    // Sign in again: the code step, with an authenticator code.
    check(await freshSignIn(WHO, /Enter the code from your authenticator app, or a backup code/), 'sign-in asks for a code');
    await typeInto('Code', '123456'); await click('Verify');
    check(await waitText(/invalid|wrong|incorrect/i), 'a wrong sign-in code is refused');
    await nextStep();
    await typeInto('Code', totp(secret)); await click('Verify');
    check(await waitText(/Good (morning|afternoon|evening)|Magandang (umaga|tanghali|hapon|gabi)/), 'signed in with an authenticator code');
    // And with a backup code, which then can't be used again.
    check(await freshSignIn(WHO, /or a backup code/), 'code step again');
    await typeInto('Code', codes[0]); await click('Verify');
    check(await waitText(/Good (morning|afternoon|evening)|Magandang (umaga|tanghali|hapon|gabi)/), 'signed in with a backup code');
    check(await freshSignIn(WHO, /or a backup code/), 'code step again');
    await typeInto('Code', codes[0]); await click('Verify');
    check(await waitText(/backup code is wrong or already used/), 'a used backup code is refused');
    await typeInto('Code', codes[1].toUpperCase().replace(/-/g, ' ')); await click('Verify');
    check(await waitText(/Good (morning|afternoon|evening)|Magandang (umaga|tanghali|hapon|gabi)/), 'a backup code typed in capitals with spaces still works');
    // Trust this device: the next sign-in from here skips the code.
    check(await freshSignIn(WHO, /or a backup code/), 'code step again');
    await click('Trust this device for 30 days');
    check(await ev(`(() => { const el = document.querySelector('[aria-label="Trust this device for 30 days"]'); return el?.checked === true || el?.getAttribute('aria-checked') === 'true'; })()`), 'trust switched on');
    await nextStep();
    await typeInto('Code', totp(secret)); await click('Verify');
    check(await waitText(/Good (morning|afternoon|evening)|Magandang (umaga|tanghali|hapon|gabi)/), 'signed in, device trusted');
    check(await freshSignIn(WHO), 'a trusted device signs in without a code');
    check(await account() && /Backup codes left: 8/.test(await text()), '8 backup codes left');
    await click('Make new backup codes');
    check(await waitText(/Backup codes left: 10/), 'new backup codes: 10 left');
    const fresh = (await text()).match(/[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}/g) ?? [];
    check(fresh.length === 10 && !fresh.includes(codes[2]), 'the new codes replace the old ones');
    // The daily logging reminder.
    check(/Daily logging reminder/.test(await text()), 'Notifications card shows the daily logging reminder');
    await typeInto('Reminder time (24-hour, like 14:45)', '25:00'); await click('Daily logging reminder');
    check(await waitText(/Pick a time like 14:45/), 'a bad time is refused');
    await typeInto('Reminder time (24-hour, like 14:45)', '15:30'); await click('Daily logging reminder');
    await waitText(/✓ Saved/);
    const saved = (await gqlAs(await loginAs(WHO), '{ binderPrefs }')).binderPrefs;  // a trusted device: no code asked
    check(saved.reminder_on === !prefsBefore.reminder_on && saved.reminder_time === '15:30', `reminder saved on the server (${saved.reminder_on}, ${saved.reminder_time})`);
    await click('Turn off');
    check(await waitText(/Off\. With it on/), '2-step turned off');
    check(await freshSignIn(WHO), 'signs in with just the password again');
} catch (e) { fail(e); }
try { await cleanUp(); } catch (e) { console.log('CLEANUP failed:', e.message); }
finish();
