// M3 devices: photo to the portfolio, register, wipe a lost tablet (session revoked, data erased).
// Run: node e2e/devices.mjs (see e2e/README.md).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { start, API, APP, sleep, gqlAs, loginAs } from './harness.mjs';
import { SHOTS } from './harness.mjs';
const { on, send, ev, text, waitText, labels, click, disabled, typeInto, shot, check, back, login, skipTour, freshSignIn, finish, fail } = await start('devices');
// A small real PNG (a green square) to upload.
const png = (() => {
    const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
    const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
    const w = 32, h = 32, ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
    const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([47, 93, 80], y * (w * 3 + 1) + 1 + x * 3);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
})();
fs.mkdirSync(SHOTS, { recursive: true });
const PHOTO = path.join(SHOTS, 'work-sample.png'); fs.writeFileSync(PHOTO, png);
let chooser = null;
on('Page.fileChooserOpened', (p) => { chooser = p; });
await send('DOM.enable'); await send('Page.setInterceptFileChooserDialog', { enabled: true });

try {
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: APP }); await sleep(1500); await ev('localStorage.clear()'); await send('Page.navigate', { url: APP });
    await waitText(/Education Binder/);
    await login('teacher@workstation.local'); await skipTour();
    check(await waitText(/Good (morning|afternoon|evening)|Magandang (umaga|tanghali|hapon|gabi)/), 'teacher signed in');
    const dev = JSON.parse((await ev(`localStorage.getItem('binder.device')`)) ?? 'null');
    check(!!dev?.id && !!dev?.secret, 'device registered, id and secret kept on the device');
    const staffToken = await ev(`localStorage.getItem('binder.token')`);
    await click('More'); await waitText(/Account & security/);
    await click('📱 Devices');
    check(await waitText(/this device/), 'Devices lists this device'); await shot('devices');
    // Photo to portfolio.
    await back(); await back(); await waitText(/Good/);  // Devices → More → Today
    const lname = await ev(`[...document.querySelectorAll('[role=link]')].map((b) => b.getAttribute('aria-label')).find(Boolean)`);
    const lid = (await gqlAs(staffToken, '{ binderHome }')).binderHome.classes[0].learners.find((l) => l.name === lname).learner_id;
    const before = (await gqlAs(staffToken, 'query($l:ID){ binderEvidence(learner_id:$l) }', { l: lid })).binderEvidence.length;
    await click(lname); await waitText(/Add to portfolio/);
    await click('📷 Add to portfolio'); await waitText(/Choose a photo/);
    chooser = null; await click('Choose a photo');
    for (let t = 0; t < 30 && !chooser; t++) await sleep(200);
    check(!!chooser, 'the file chooser opened');
    if (chooser) await send('DOM.setFileInputFiles', { files: [PHOTO], backendNodeId: chooser.backendNodeId });
    check(await waitText(/Send to portfolio/), 'photo previewed'); await typeInto('Title', 'Fractions poster'); await click('Math'); await shot('capture');
    await click('Send to portfolio');
    check(await waitText(/Added to the portfolio/), 'photo sent');
    const after = (await gqlAs(staffToken, 'query($l:ID){ binderEvidence(learner_id:$l) }', { l: lid })).binderEvidence;
    check(after.length === before + 1 && after.some((e) => e.title === 'Fractions poster'), `portfolio has the photo (${before} → ${after.length})`);
    // The tablet is lost: an administrator wipes it.
    const admin = await loginAs('binder@workstation.local');
    const devs = (await gqlAs(admin, '{ binderDevices }')).binderDevices;
    check(devs.some((d) => d.id === dev.id), 'administrator sees the tablet');
    await gqlAs(admin, 'mutation($id:ID!){ wipeBinderDevice(id:$id) }', { id: dev.id });
    let revoked = false; try { await gqlAs(staffToken, '{ binderHome }'); } catch (e) { revoked = /Not authenticated/.test(e.message); }
    check(revoked, "the tablet's session is revoked at once");
    await send('Page.navigate', { url: APP }); // the app starts again: it checks with its device secret
    check(await waitText(/This tablet was wiped by the school/), 'the app wipes itself on start'); await shot('wiped');
    const keys = await ev(`Object.keys(localStorage)`);
    check(!keys.some((k) => /binder\.(token|user|device|kidToken|u\.)/.test(k)), `nothing left but the server address (${JSON.stringify(keys)})`);
    const row = (await gqlAs(admin, '{ binderDevices }')).binderDevices.find((d) => d.id === dev.id);
    check(!!row?.wiped_at, 'server shows the wipe confirmed');
} catch (e) { fail(e); }
finish();
