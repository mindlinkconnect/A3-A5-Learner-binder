import { describe, expect, it, vi } from 'vitest';

const findFirst = vi.fn(async (_: any) => null as any);
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: { binderGuardian: { findFirst } } }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/notification.js', () => ({ sendNotification: vi.fn(async () => {}) }));
const { workingDaysFrom, formFingerprint } = await import('../src/modules/binder/forms.js');
const { guardianOf } = await import('../src/modules/binder/family.js');

describe('privacy request due dates (#66)', () => {
    it('counts 15 working days, skipping weekends', () => {
        // Thursday 12 Nov 2026 → Thursday 3 Dec 2026
        expect(workingDaysFrom(new Date('2026-11-12T15:00:00Z'), 15).toISOString().slice(0, 10)).toBe('2026-12-03');
        // A request on Saturday starts counting from Monday
        expect(workingDaysFrom(new Date('2026-11-14T09:00:00Z'), 1).toISOString().slice(0, 10)).toBe('2026-11-16');
    });
});

describe('signed form fingerprint (#77)', () => {
    const base = { form: { title: 'Trips', sections: [{ heading: 'What', body: 'Lia may join trips.' }], question: null, consent: 'I agree.' }, version: '1', lang: 'en', learner_id: 'l1', name: 'Mila Bautista', answers: { allergies: 'None' }, at: '2026-11-12T12:00:00.000Z' };
    it('is stable for the same signature and changes with any word of the form, the signer, the answers or the time', () => {
        const fp = formFingerprint(base);
        expect(formFingerprint({ ...base })).toBe(fp);
        expect(formFingerprint({ ...base, form: { ...base.form, consent: 'I agree!' } })).not.toBe(fp);
        expect(formFingerprint({ ...base, name: 'Mario Bautista' })).not.toBe(fp);
        expect(formFingerprint({ ...base, answers: { allergies: 'Yes' } })).not.toBe(fp);
        expect(formFingerprint({ ...base, lang: 'fil' })).not.toBe(fp);
        expect(formFingerprint({ ...base, at: '2026-11-12T12:00:01.000Z' })).not.toBe(fp);
    });
});

describe('what a guardian reaches', () => {
    it('only their own link with full access, not paused, the child not removed; anything else looks like a missing child', async () => {
        await expect(guardianOf({ user: { id: 'u1' } } as any, 'l9')).rejects.toThrow('Not found');
        expect(findFirst.mock.calls[0][0].where).toEqual({ user_id: 'u1', learner_id: 'l9', access: 'full', paused_at: null, learner: { deleted_at: null } });
    });
});
