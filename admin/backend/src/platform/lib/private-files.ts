// Private file storage for every app (SECURITY-PHASES S4.3; ported from the therapy app's file store). Files are
// encrypted on disk with AES-256-GCM, scanned by ClamAV while they stream in, typed by their own first bytes (never the
// uploader's word), and reachable only through an access check: a one-time code to upload, a signed link that expires
// to download. The app that owns a file decides who may upload or open it; this file never does.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { pipeline } from 'node:stream/promises';
import type { Request, Response } from 'express';
import { config } from '../config/index.js';
import { HttpError } from './http-error.js';
import { clamavScan } from './clamav.js';

export const MAX_BYTES = 100 * 1024 * 1024;
// Stored format, version 1: "TBF1" | 12-byte IV | ciphertext | 16-byte GCM tag (same as the therapy store's).
const MAGIC = Buffer.from('TBF1');
const HEADER = MAGIC.length + 12, TAG = 16;
const UPLOAD_TTL = 15 * 60_000;
export const LINK_TTL = 10 * 60_000;

function fileKey(): Buffer {
    const k = Buffer.from(config.storage.key, 'base64');
    if (k.length !== 32) throw new Error("File storage isn't set up: FILES_KEY must be 32 random bytes in base64 (openssl rand -base64 32)");
    return k;
}
const sign = (scope: string, data: string) => crypto.createHmac('sha256', crypto.createHmac('sha256', fileKey()).update(`${scope}-file-links`).digest()).update(data).digest('base64url');
const root = () => path.resolve(config.storage.dir, 'private');
/** A stored file's path, refusing anything outside the private folder. */
function fullPath(storageKey: string) {
    const p = path.resolve(config.storage.dir, storageKey);
    if (!p.startsWith(root() + path.sep)) throw new Error('Bad storage key');
    return p;
}

// ================= file types =================
const OFFICE_ZIP = ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'];
const OFFICE_OLE = ['application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint'];
/**
 * What a file really is, from its first bytes (up to 4 KB); null = not a type we store (executables, scripts, HTML, plain zips, ...).
 * The uploader's declared type only picks between look-alikes: which Office format a zip is, and plain text or CSV.
 */
export function sniff(head: Buffer, declared: string): string | null {
    const at = (i: number, s: string) => head.subarray(i, i + s.length).toString('latin1') === s;
    if (at(0, '%PDF')) return 'application/pdf';
    if (head[0] === 0x89 && at(1, 'PNG')) return 'image/png';
    if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
    if (at(0, 'GIF8')) return 'image/gif';
    if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp';
    if (at(0, 'RIFF') && at(8, 'WAVE')) return 'audio/wav';
    if (at(4, 'ftyp')) {
        const brand = head.subarray(8, 12).toString('latin1');
        if (/^(heic|heix|hevc|heim|heis|mif1|msf1)/.test(brand)) return 'image/heic';
        if (/^avi[fs]/.test(brand)) return 'image/avif';
        if (brand === 'qt  ') return 'video/quicktime';
        if (/^M4A/.test(brand)) return 'audio/mp4';
        return 'video/mp4';
    }
    if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return declared.startsWith('audio/') ? 'audio/webm' : 'video/webm';
    if (at(0, 'OggS')) return 'audio/ogg';
    if (at(0, 'ID3') || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
    if (at(0, 'PK\x03\x04')) return OFFICE_ZIP.includes(declared) ? declared : null;
    if (head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0) return OFFICE_OLE.includes(declared) ? declared : null;
    if ((declared === 'text/plain' || declared === 'text/csv') && head.length && !head.includes(0)) return declared;
    return null;
}
// Shown in the page (images, audio, video the browser can play); everything else downloads.
const inline = (mime: string) => /^(image\/(png|jpeg|gif|webp|avif)|video\/(mp4|webm|quicktime)|audio\/)/.test(mime);

// ================= upload =================
export type Stored = { id: string; mime_type: string; size: number; sha256: string; storage_key: string; scan_status: 'clean' | 'unscanned' };
export type UploadTicket = {
    /** Folder under private/: e.g. `binder/<company>/<learner>` */
    folder: string;
    size: number;
    file_name: string;
    declared: string;
    /** Which of the sniffed types this use accepts */
    accept: (mime: string) => boolean;
    /** What to say when the type isn't accepted */
    reject_message: string;
    /** Records the stored file (in a transaction with its audit row); its return value is sent back as JSON */
    onStored: (f: Stored) => Promise<unknown>;
};
type Pending = UploadTicket & { timer: ReturnType<typeof setTimeout> };
const uploads = new Map<string, Pending>();
/** Behind the gateway each app's server is reached at /<app>/... (caddy/Caddyfile.services): an upload code lives in the
 *  memory of the server that issued it, so its link must lead back there. */
let uploadPrefix = '';
export const setUploadUrlPrefix = (prefix: string) => { uploadPrefix = prefix.replace(/\/+$/, ''); };

/** A one-time upload code (15 minutes) for a file the caller has already checked access for. */
export function issueUploadTicket(t: UploadTicket) {
    if (!Number.isInteger(t.size) || t.size <= 0) throw new Error('The file is empty');
    if (t.size > MAX_BYTES) throw new Error(`Files can be at most ${MAX_BYTES / 1024 / 1024} MB`);
    if (/(^|[\\/])\.\.([\\/]|$)/.test(t.folder)) throw new Error('Bad folder');
    fileKey(); // fail before the bytes are sent when storage isn't set up
    const code = crypto.randomBytes(24).toString('base64url');
    const timer = setTimeout(() => uploads.delete(code), UPLOAD_TTL);
    timer.unref();
    uploads.set(code, { ...t, timer });
    return { url: `${uploadPrefix}/files/upload/${code}`, max_bytes: MAX_BYTES };
}

/**
 * POST /files/upload/:code with the file as the body. While it streams in: counted against the announced size,
 * hashed, scanned and encrypted to a temporary file. Only a clean file of an accepted type is kept and recorded.
 */
export async function uploadRoute(req: Request, res: Response) {
    const code = String(req.params.code);
    const t = uploads.get(code);
    if (!t) { res.status(404).json({ error: 'This upload link has expired. Start the upload again.' }); return; }
    uploads.delete(code);
    clearTimeout(t.timer);
    const dir = path.join(root(), t.folder);
    const id = crypto.randomUUID();
    const final = path.join(dir, id), tmp = `${final}.part`;
    const scan = config.storage.clamav ? clamavScan(config.storage.clamav) : null;
    let out: fs.WriteStream | null = null;
    try {
        if (Number(req.headers['content-length']) !== t.size) throw new HttpError(400, "The file size doesn't match what was announced");
        await fsp.mkdir(dir, { recursive: true });
        out = fs.createWriteStream(tmp, { flags: 'wx' });
        const stream = out;
        const write = async (b: Buffer) => { if (!stream.write(b)) await once(stream, 'drain'); };
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', fileKey(), iv);
        const hash = crypto.createHash('sha256');
        let received = 0;
        let head = Buffer.alloc(0);
        await write(Buffer.concat([MAGIC, iv]));
        // destroyOnReturn: false keeps the connection when we stop early, so the error below reaches the browser as JSON.
        for await (const chunk of req.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
            received += chunk.length;
            if (received > t.size) throw new HttpError(413, 'The file is bigger than announced');
            if (head.length < 4096) head = Buffer.concat([head, chunk]).subarray(0, 4096);
            hash.update(chunk);
            if (scan) await scan.send(chunk);
            await write(cipher.update(chunk));
        }
        if (received !== t.size) throw new HttpError(400, 'The upload was cut off. Try again.');
        const mime = sniff(head, t.declared);
        if (!mime || !t.accept(mime)) throw new HttpError(415, t.reject_message);
        await write(Buffer.concat([cipher.final(), cipher.getAuthTag()]));
        stream.end();
        await once(stream, 'finish');
        const verdict = scan ? await scan.result() : null;
        if (verdict && !verdict.clean) throw new HttpError(422, `This file was not stored: the virus scanner found ${verdict.found}.`);
        await fsp.rename(tmp, final);
        const storage_key = path.relative(path.resolve(config.storage.dir), final).split(path.sep).join('/');
        try {
            res.status(201).json(await t.onStored({ id, mime_type: mime, size: t.size, sha256: hash.digest('hex'), storage_key, scan_status: verdict ? 'clean' : 'unscanned' }));
        } catch (e) {
            await fsp.rm(final, { force: true }).catch(() => {});  // no record, no file
            throw e;
        }
    } catch (e: any) {
        scan?.abort();
        out?.destroy();
        await fsp.rm(tmp, { force: true }).catch(() => {});
        const status = e instanceof HttpError ? e.status : 500;
        if (status === 500) console.error('[files] upload failed:', e);
        if (!res.headersSent) {
            // Stop reading what's left of the body, and close the connection once the answer is out.
            res.setHeader('Connection', 'close');
            res.status(status).json({ error: status === 500 ? 'The upload failed. Try again.' : e.message });
        }
        req.resume();
    }
}

/** Removes a stored file for good (retention). A file that is already gone is fine. */
export async function removeStoredFile(storageKey: string) {
    await fsp.rm(fullPath(storageKey), { force: true });
}

// ================= download =================
/** A link to one file for this user, valid for 10 minutes. `scope` keeps one app's links from opening another's files. */
export function signedQuery(scope: string, fileId: string, userId: string, now = Date.now()) {
    const exp = now + LINK_TTL;
    return `u=${encodeURIComponent(userId)}&e=${exp}&s=${sign(scope, `${fileId}.${userId}.${exp}`)}`;
}
export function linkValid(scope: string, fileId: string, q: Record<string, unknown>, now = Date.now()) {
    const u = String(q.u ?? ''), e = Number(q.e), s = String(q.s ?? '');
    if (!u || !Number.isFinite(e) || e < now) return false;
    const want = Buffer.from(sign(scope, `${fileId}.${u}.${e}`)), got = Buffer.from(s);
    return want.length === got.length && crypto.timingSafeEqual(want, got);
}

/** Decrypts and streams a stored file; the content type is ours, never the uploader's. */
export async function streamFile(res: Response, f: { storage_key: string; mime_type: string; size: number; file_name: string }, download: boolean) {
    try {
        const file = fullPath(f.storage_key);
        const { size } = await fsp.stat(file);
        const head = Buffer.alloc(HEADER), tag = Buffer.alloc(TAG);
        const fh = await fsp.open(file, 'r');
        try {
            await fh.read(head, 0, HEADER, 0);
            await fh.read(tag, 0, TAG, size - TAG);
        } finally { await fh.close(); }
        if (!head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('not a stored file');
        const decipher = crypto.createDecipheriv('aes-256-gcm', fileKey(), head.subarray(MAGIC.length, HEADER));
        decipher.setAuthTag(tag);
        const show = inline(f.mime_type) && !download;
        res.setHeader('Content-Type', f.mime_type);
        res.setHeader('Content-Length', String(f.size));
        res.setHeader('Content-Disposition', `${show ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.file_name)}`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        // The app (binder.*, family.*) shows these from the API, which may be another site (localhost vs
        // family.localhost already is). Like a pre-signed storage URL, the link itself is the credential: signed for
        // one user and expiring in 10 minutes.
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        // Even a file that slipped through can't run script on our origin.
        res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox");
        await pipeline(fs.createReadStream(file, { start: HEADER, end: size - TAG - 1 }), decipher, res);
    } catch (e) {
        console.error('[files] download failed:', e);
        // Mid-stream (or a file that fails its integrity check): the browser sees a failed download, never half a file as whole.
        if (!res.headersSent) res.status(500).type('text/plain').send('The file could not be read.'); else res.destroy();
    }
}
