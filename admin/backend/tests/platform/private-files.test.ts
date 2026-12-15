import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import type { AddressInfo } from 'node:net';

// Real encryption, real disk (a temp folder), real HTTP. Ported from the therapy app's file-store tests.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'private-files-'));
vi.mock('../../src/platform/config/index.js', async (load) => {
    const real: any = await load();
    real.config.storage = { dir, key: crypto.randomBytes(32).toString('base64'), clamav: '' };
    return real;
});
const files = await import('../../src/platform/lib/private-files.js');
const stored: any[] = [];
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), crypto.randomBytes(5000)]);
let base = '';
let server: ReturnType<typeof express.prototype.listen>;
beforeAll(async () => {
    const app = express();
    app.post('/files/upload/:code', files.uploadRoute);
    app.get('/f/:id', async (req, res) => {
        if (!files.linkValid('test', req.params.id, req.query as Record<string, unknown>)) { res.status(403).end(); return; }
        const f = stored.find((x) => x.id === req.params.id);
        await files.streamFile(res, { ...f, file_name: 'photo.png' }, false);
    });
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
beforeEach(() => { stored.length = 0; });

const upload = async (bytes: Buffer, extra: Partial<Parameters<typeof files.issueUploadTicket>[0]> = {}, body: Buffer = bytes) => {
    const t = files.issueUploadTicket({
        folder: 'test/c1/s1', size: bytes.length, file_name: 'photo.png', declared: 'image/png',
        accept: (m) => m.startsWith('image/'), reject_message: "This kind of file can't be stored here.",
        onStored: async (f) => { stored.push(f); return { id: f.id, mime_type: f.mime_type }; }, ...extra,
    });
    const res = await fetch(base + t.url, { method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' }, duplex: 'half' } as RequestInit);
    return { res, json: await res.json(), url: t.url };
};
const leftovers = () => fs.readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith('.part'));
const link = (id: string, now?: number) => `${base}/f/${id}?${files.signedQuery('test', id, 'u1', now)}`;

describe('file types', () => {
    it('reads the real type from the first bytes, whatever the uploader says', () => {
        expect(files.sniff(PNG, 'application/pdf')).toBe('image/png');
        expect(files.sniff(Buffer.from('%PDF-1.7'), '')).toBe('application/pdf');
        expect(files.sniff(Buffer.from('\0\0\0\x18ftypmp42'), '')).toBe('video/mp4');
        expect(files.sniff(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), 'audio/webm')).toBe('audio/webm');
    });
    it('refuses executables, HTML and bare zips', () => {
        expect(files.sniff(Buffer.from('MZ\x90\0'), 'application/pdf')).toBeNull();
        expect(files.sniff(Buffer.from('<html><script>'), 'text/html')).toBeNull();
        expect(files.sniff(Buffer.from('PK\x03\x04....'), 'application/zip')).toBeNull();
    });
});

describe('upload and download', () => {
    it('stores the file encrypted and gives the exact bytes back through a signed link', async () => {
        const { res, json } = await upload(PNG);
        expect(res.status).toBe(201);
        expect(json).toMatchObject({ mime_type: 'image/png' });
        const f = stored[0];
        expect(f.sha256).toBe(crypto.createHash('sha256').update(PNG).digest('hex'));
        expect(f.storage_key.startsWith('private/test/c1/s1/')).toBe(true);
        const onDisk = fs.readFileSync(path.join(dir, f.storage_key));
        expect(onDisk.subarray(0, 4).toString()).toBe('TBF1');
        expect(onDisk.includes(PNG.subarray(8, 200))).toBe(false); // not stored in the clear
        const got = await fetch(link(f.id));
        expect(got.status).toBe(200);
        expect(got.headers.get('content-type')).toBe('image/png');
        expect(got.headers.get('x-content-type-options')).toBe('nosniff');
        expect(Buffer.from(await got.arrayBuffer()).equals(PNG)).toBe(true);
    });

    it('refuses an expired, forged or other-scope link', async () => {
        await upload(PNG);
        const id = stored[0].id;
        expect((await fetch(link(id, Date.now() - 11 * 60_000))).status).toBe(403);
        expect((await fetch(link(id).replace(/s=[^&]+/, 's=AAAA'))).status).toBe(403);
        const other = files.signedQuery('another-app', id, 'u1');
        expect((await fetch(`${base}/f/${id}?${other}`)).status).toBe(403);
    });

    it('never serves a file whose stored bytes were changed', async () => {
        await upload(PNG);
        const p = path.join(dir, stored[0].storage_key);
        const bytes = fs.readFileSync(p);
        bytes[100] ^= 0xff;
        fs.writeFileSync(p, bytes);
        const got = await fetch(link(stored[0].id)).then(async (r) => ({ ok: true, body: Buffer.from(await r.arrayBuffer()) })).catch(() => ({ ok: false, body: Buffer.alloc(0) }));
        expect(got.ok && got.body.equals(PNG)).toBe(false);
    });

    it('accepts each upload code once', async () => {
        const { url } = await upload(PNG);
        const again = await fetch(base + url, { method: 'POST', body: PNG, headers: { 'Content-Type': 'application/octet-stream' }, duplex: 'half' } as RequestInit);
        expect(again.status).toBe(404);
    });

    it("rejects a wrong size or a type this use won't take, keeping nothing", async () => {
        expect((await upload(PNG, { size: PNG.length + 10 })).res.status).toBe(400);
        const pdf = await upload(Buffer.from('%PDF-1.7 ' + 'x'.repeat(100)));
        expect(pdf.res.status).toBe(415);
        expect(pdf.json.error).toMatch("can't be stored here");
        expect(stored).toHaveLength(0);
        expect(leftovers()).toEqual([]);
    });

    it('removes the file when recording it fails', async () => {
        const filesOnDisk = () => fs.readdirSync(dir, { recursive: true }).filter((f) => fs.statSync(path.join(dir, String(f))).isFile()).length;
        const before = filesOnDisk();
        const r = await upload(PNG, { onStored: async () => { throw new Error('db down'); } });
        expect(r.res.status).toBe(500);
        expect(filesOnDisk()).toBe(before);
    });

    it("won't issue a ticket over the limit or outside its folder", () => {
        const t = { folder: 'test/c1/s1', size: files.MAX_BYTES + 1, file_name: 'a', declared: '', accept: () => true, reject_message: '', onStored: async () => ({}) };
        expect(() => files.issueUploadTicket(t)).toThrow('at most 100 MB');
        expect(() => files.issueUploadTicket({ ...t, size: 10, folder: 'test/../../etc' })).toThrow('Bad folder');
    });
});
