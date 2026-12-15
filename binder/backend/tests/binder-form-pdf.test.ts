// #77 A copy (PDF) of a signed form: rebuilt from the record in the language it was signed in, its fingerprint checked
// again, and opened only through a signed link that expires.
import { describe, expect, it, vi } from 'vitest';

const findUnique = vi.fn(async (_: any) => null as any);
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: {
    binderConsent: { findUnique },
    company: { findUnique: vi.fn(async () => ({ name: 'OLPMC' })) },
    auditLog: { findFirst: vi.fn(async () => ({ changes: { after: { lang: 'fil', answers: { read_aloud: 'Yes' } } } })), create: vi.fn(async () => ({})) },
} }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/notification.js', () => ({ sendNotification: vi.fn(async () => {}) }));
const { signedCopy, formFingerprint, formPdfRoute, FORMS } = await import('../src/modules/binder/forms.js');
const { signedQuery } = await import('@tracker/platform/lib/private-files.js');

const at = new Date('2026-11-10T11:14:00Z');
const base = { type: 'privacy', learner_id: 'l1', signed_by_name: 'Mila Bautista', signed_at: at };

describe('rebuilding what was signed', () => {
    it('finds the language and confirms the fingerprint for a form signed in Filipino', () => {
        const form = signedCopy({ ...base, fingerprint: 'x' }, 'Lia', { lang: 'fil', answers: {} }).form;
        const fp = formFingerprint({ form, version: FORMS.privacy.version, lang: 'fil', learner_id: 'l1', name: 'Mila Bautista', answers: {}, at: at.toISOString() });
        const ok = signedCopy({ ...base, fingerprint: fp }, 'Lia', { lang: 'fil', answers: {} });
        expect(ok).toMatchObject({ lang: 'fil', verified: true });
        expect(ok.form.title).toBe('Abiso sa privacy sa pagpapatala');
        // The privacy notice's signing carries no language: both are tried, and Filipino is found.
        expect(signedCopy({ ...base, fingerprint: fp }, 'Lia', null)).toMatchObject({ lang: 'fil', verified: true });
    });
    it('says it could not check a record whose fingerprint does not match', () => {
        expect(signedCopy({ ...base, fingerprint: 'not-the-right-one' }, 'Lia', null).verified).toBe(false);
    });
});

describe('the PDF link', () => {
    const res = () => { const r: any = { statusCode: 200, headers: {} as Record<string, string>, chunks: [] as Buffer[] }; r.status = (n: number) => { r.statusCode = n; return r; }; r.type = (t: string) => { r.headers['content-type'] = t; return r; }; r.set = (k: string, v: string) => { r.headers[k.toLowerCase()] = v; return r; }; r.send = (b: string) => { r.body = b; return r; }; r.write = (c: Buffer) => { r.chunks.push(Buffer.from(c)); return true; }; r.end = (c?: Buffer) => { if (c) r.chunks.push(Buffer.from(c)); r.ended = true; }; r.on = () => r; r.once = () => r; r.emit = () => true; r.removeListener = () => r; return r; };
    it('refuses an expired or forged link', async () => {
        const r = res();
        await formPdfRoute({ params: { id: 'c1' }, query: { u: 'parent1', e: String(Date.now() - 1000), s: 'x' } } as any, r);
        expect(r.statusCode).toBe(403);
        expect(findUnique).not.toHaveBeenCalled();
    });
    it('renders a PDF for a signed form', async () => {
        findUnique.mockResolvedValueOnce({ id: 'c1', company_id: 'c', type: 'privacy', status: 'signed', signed_at: at, signed_by_name: 'Mila Bautista', signed_via: 'family_app', fingerprint: 'abc', learner_id: 'l1', learner: { first_name: 'Lia', last_name: 'B', preferred_name: null } });
        const q = Object.fromEntries(new URLSearchParams(signedQuery('binder-form', 'c1', 'parent1')));
        const r = res();
        await formPdfRoute({ params: { id: 'c1' }, query: q } as any, r);
        await new Promise((ok) => setTimeout(ok, 200));
        expect(r.headers['content-type']).toBe('application/pdf');
        expect(Buffer.concat(r.chunks).subarray(0, 5).toString()).toBe('%PDF-');
    });
});
