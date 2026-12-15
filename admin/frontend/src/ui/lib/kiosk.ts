/**
 * The attendance kiosk's logic, kept apart from the screen so it can be tested: the device key, telling a card
 * reader's typing from a person's, matching a face against the templates kept on this kiosk, and the queue of
 * clock-ins waiting for the network.
 */
const KEY = 'kiosk.key';
const FACES = 'kiosk.faces';
const QUEUE = 'kiosk.queue';
const store = () => { try { return window.localStorage; } catch { return null; } };
const read = <T,>(k: string, fallback: T): T => { try { const v = store()?.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
const write = (k: string, v: unknown) => { try { store()?.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

export const deviceKey = (): string | null => { try { return store()?.getItem(KEY) ?? null; } catch { return null; } };
export const setDeviceKey = (key: string | null) => { try { key ? store()?.setItem(KEY, key.trim()) : store()?.removeItem(KEY); } catch { /* private window */ } };

/** A pairing link carries the key after # (never sent to a server): take it, then clear it from the address bar */
export function keyFromHash(hash: string): string | null {
    const m = /(?:^#|&)key=([A-Za-z0-9_]+)/.exec(hash);
    return m ? m[1] : null;
}

/**
 * USB card readers "type" the card number and press Enter, far faster than a person can. A burst counts as a card when
 * it has 4+ characters and the whole burst came in at under ~35 ms a key; anything slower is someone typing.
 */
export class CardWedge {
    private buf = '';
    private first = 0;
    private last = 0;
    constructor(private maxGapMs = 60, private maxAvgMs = 35) {}
    /** Feed one key; returns the card number when Enter ends a card-like burst */
    key(k: string, at: number): string | null {
        if (this.buf && at - this.last > this.maxGapMs) this.buf = '';
        if (k === 'Enter') {
            const card = this.buf, span = this.last - this.first;
            this.buf = '';
            return card.length >= 4 && span / Math.max(1, card.length - 1) <= this.maxAvgMs ? card : null;
        }
        if (k.length !== 1 || !/[0-9A-Za-z]/.test(k)) return null;
        if (!this.buf) this.first = at;
        this.buf += k;
        this.last = at;
        return null;
    }
}

// Faces: a template is a few 128-number descriptors of one person, kept only on this kiosk
export type FaceTemplate = { ref: string; employee_id: string; name: string; samples: number[][] };
export const MATCH_DISTANCE = 0.5;
export const distance = (a: ArrayLike<number>, b: ArrayLike<number>) => {
    let s = 0;
    for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
    return Math.sqrt(s);
};
/** The closest enrolled person, if close enough; two people both close is no match (ask for a card or PIN instead) */
export function bestMatch(descriptor: ArrayLike<number>, templates: FaceTemplate[], max = MATCH_DISTANCE) {
    const scored = templates.map((t) => ({ t, d: Math.min(...t.samples.map((s) => distance(descriptor, s))) })).sort((a, b) => a.d - b.d);
    const [best, next] = scored;
    if (!best || best.d > max) return null;
    if (next && next.t.employee_id !== best.t.employee_id && next.d - best.d < 0.06) return null;
    return { template: best.t, distance: best.d, score: Math.max(0, Math.min(1, 1 - best.d)) };
}
export const faceTemplates = () => read<FaceTemplate[]>(FACES, []);
export const saveFaceTemplates = (t: FaceTemplate[]) => write(FACES, t);
/** Keeps only the faces HR still has enrolled on this kiosk (GET /kiosk/info), with their current names */
export function pruneFaces(local: FaceTemplate[], server: { ref: string | null; employee_id: string; name: string }[]) {
    const live = new Map(server.filter((s) => s.ref).map((s) => [s.ref!, s]));
    return local.filter((t) => live.has(t.ref)).map((t) => ({ ...t, name: live.get(t.ref)!.name, employee_id: live.get(t.ref)!.employee_id }));
}

// Clock-ins taken while the network is down: sent later with the time they happened and their own idempotency key
export type QueuedPunch = { body: Record<string, unknown>; queued_at: string };
const MAX_QUEUE = 300;
export const queued = () => read<QueuedPunch[]>(QUEUE, []);
export function enqueue(body: Record<string, unknown>) {
    const q = [...queued(), { body, queued_at: new Date().toISOString() }].slice(-MAX_QUEUE);
    // Snapshots are the first thing to go when the browser's storage is full
    if (!write(QUEUE, q)) write(QUEUE, q.map((p) => ({ ...p, body: { ...p.body, photo: undefined } })));
}
export const setQueue = (q: QueuedPunch[]) => write(QUEUE, q);
export const newIdempotencyKey = () => `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
