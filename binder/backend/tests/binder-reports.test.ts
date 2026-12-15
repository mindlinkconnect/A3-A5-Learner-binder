import { describe, expect, it, vi } from 'vitest';

vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: {} }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/notification.js', () => ({ sendNotification: vi.fn(async () => {}) }));
const { strongAndGrowing, draftText, explain, reportFingerprint } = await import('../src/modules/binder/reports.js');
const { maskNumber } = await import('../src/modules/binder/enrollment.js');

const lia = { aptitude: { score_pct: 81.25, band: 'proficient' }, attitude: { score_pct: 68.75, band: 'approaching' }, academic: { score_pct: 75, band: 'approaching' } };

describe('report drafts (#14)', () => {
    it('names the strongest and the growing dimension from the stored scores', () => {
        expect(strongAndGrowing(lia)).toEqual({ strong: 'aptitude', growing: 'attitude' });
        expect(strongAndGrowing({ academic: lia.academic })).toEqual({ strong: 'academic', growing: null });
        expect(strongAndGrowing({})).toEqual({ strong: null, growing: null });
    });
    it('drafts words from the data and a portfolio piece, for the teacher to rewrite', () => {
        const d = draftText('Lia', lia, { title: 'Pond diagram', description: 'Explained the food chain to her group.' });
        expect(d.strengths).toBe('Lia is strongest in taking up new ideas this quarter. In "Pond diagram", Explained the food chain to her group.');
        expect(d.next_steps).toMatch(/share their own questions/);
    });
    it('fingerprints the exact locked report', () => {
        const r = { learner_id: 'l1', term_id: 't1', strengths: 'a', next_steps: 'b', built_from: { bands: lia }, at: '2026-11-12T00:00:00.000Z' };
        expect(reportFingerprint(r)).toBe(reportFingerprint({ ...r }));
        expect(reportFingerprint({ ...r, strengths: 'a.' })).not.toBe(reportFingerprint(r));
    });
});

describe('explain this report (#116)', () => {
    it('says it in plain words in English or Filipino, with how to help at home for the growing area', () => {
        const fil = explain('fil', 'Lia', lia);
        expect(fil.in_short).toBe('Mahusay si Lia sa pagkatuto ng bagong ideya. Lumalago pa si Lia sa paraan ng pagkatuto.');
        expect(fil.home).toMatch(/opinyon niya sa hapunan/);
        expect(fil.note).toMatch(/hindi nito binabago ang ulat/);
        expect(explain('en', 'Lia', lia).in_short).toBe('Lia is doing well in taking up new ideas. Lia is still growing in how they approach learning.');
    });
});

describe('enrollment (#101)', () => {
    it('shows only the last four of the learner number', () => {
        expect(maskNumber('1200452290')).toBe('•••• 2290');
        expect(maskNumber(null)).toBeNull();
    });
});
