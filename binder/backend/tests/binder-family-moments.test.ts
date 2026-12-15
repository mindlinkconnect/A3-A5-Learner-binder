// #8 "Share a moment from home" and "Ask Lia": a guardian's photo arrives as a draft from home for their own child only,
// and the teacher's question for home is saved when a piece is shared.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const guardian = vi.fn(async (_: any) => null as any);
const create = vi.fn(async (a: any) => ({ ...a.data }));
const update = vi.fn(async (_: any) => ({}));
const notify = vi.fn(async (_: any) => {});
let ticket: any;
const db = {
    binderGuardian: { findFirst: guardian },
    binderTerm: { findFirst: vi.fn(async () => ({ id: 't3', theme: 'Life in the pond' })) },
    binderClassStaff: { findMany: vi.fn(async () => [{ user_id: 'teach1' }, { user_id: 'teach1' }, { user_id: 'teach2' }]) },
    binderEvidence: { create, update, findMany: vi.fn(async (_: any) => [] as any[]), findFirst: vi.fn(async () => ({ id: 'e1', learner_id: 'l1', status: 'approved', mime_type: 'application/pdf', title: 'Pond map' })) },
    binderStoryReply: { create: vi.fn(async (a: any) => ({ id: 'r1', created_at: new Date('2026-11-22'), ...a.data })) },
    user: { findMany: vi.fn(async () => [{ id: 'parent1', first_name: 'Mila', last_name: 'B.' }]) },
    binderDimensionScore: { findMany: vi.fn(async () => []) },
    binderConsent: { findMany: vi.fn(async () => []) },
    $transaction: async (f: any) => f(db),
};
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: db }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/notification.js', () => ({ sendNotification: notify }));
vi.mock('@tracker/platform/core/org/context.js', async (orig) => ({ ...(await orig<any>()), getOrgContext: () => ({ companyId: 'c1' }) }));
vi.mock('@tracker/platform/lib/private-files.js', () => ({ issueUploadTicket: (o: any) => { ticket = o; return { url: '/upload/x' }; }, signedQuery: () => 'q' }));
vi.mock('../src/modules/binder/progress.js', () => ({ DIMENSIONS: ['aptitude', 'attitude', 'academic'], learnerFor: async () => ({ user: { id: 'teach1' }, learner: { id: 'l1', first_name: 'Lia' } }) }));
const fam = await import('../src/modules/binder/family.js');
const ctx = { user: { id: 'parent1' }, companyId: 'c1' } as any;

beforeEach(() => { vi.clearAllMocks(); ticket = null; });

describe('a moment from home', () => {
    it('is only for the parent\'s own child', async () => {
        await expect(fam.startFamilyMomentUpload(ctx, { learner_id: 'l9', file_name: 'a.jpg', mime_type: 'image/jpeg', size: 10 })).rejects.toThrow('Not found');
    });
    it('takes photos only, arrives as a draft from home, and tells each teacher once', async () => {
        guardian.mockResolvedValue({ company_id: 'c1', learner: { id: 'l1', first_name: 'Lia' } });
        await fam.startFamilyMomentUpload(ctx, { learner_id: 'l1', file_name: 'pond.jpg', mime_type: 'image/jpeg', size: 10, note: 'She found tadpoles' });
        expect(ticket.accept('image/png')).toBe(true);
        expect(ticket.accept('video/mp4')).toBe(false);
        await ticket.onStored({ id: 'e9', mime_type: 'image/jpeg', size: 10, sha256: 'h', storage_key: 'k', scan_status: 'clean' });
        expect(create.mock.calls[0][0].data).toMatchObject({ learner_id: 'l1', from_home: true, created_by_id: 'parent1', title: 'A moment from home', description: 'She found tadpoles', term_id: 't3' });
        expect(create.mock.calls[0][0].data.status).toBeUndefined();  // the default: draft
        expect(notify.mock.calls.map((c) => c[0].target_user_id)).toEqual(['teach1', 'teach2']);
    });
});

describe('Ask Lia', () => {
    it('saves the question for home when the piece is shared, and leaves it when only unsharing', async () => {
        await fam.shareEvidence(ctx, 'e1', true, 'Which animal would you add?');
        expect(update.mock.calls[0][0].data).toMatchObject({ ask_at_home: 'Which animal would you add?' });
        await fam.shareEvidence(ctx, 'e1', false, 'ignored');
        expect(update.mock.calls[1][0].data).toEqual({ shared_at: null });
    });
});

describe("the moments a parent has sent", () => {
    it('lists only the ones this guardian sent for this child, with their status', async () => {
        guardian.mockResolvedValue({ company_id: 'c1', learner: { id: 'l1', first_name: 'Lia' } });
        db.binderTerm.findFirst.mockResolvedValueOnce(null as any);
        db.binderEvidence.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'e9', title: 'Tadpoles', description: 'At the creek', status: 'draft', created_at: new Date('2026-11-21'), mime_type: 'image/jpeg' }]);
        const w = await fam.familyWeek(ctx, 'l1');
        expect(db.binderEvidence.findMany.mock.calls[1][0].where).toEqual({ learner_id: 'l1', from_home: true, created_by_id: 'parent1', deleted_at: null });
        expect(w.moments).toMatchObject([{ id: 'e9', title: 'Tadpoles', note: 'At the creek', status: 'draft' }]);
    });
});

describe('a parent removes a moment', () => {
    it('only one they sent from home themselves; it is kept for the audit trail, not erased', async () => {
        db.binderEvidence.findFirst.mockResolvedValueOnce(null as any);
        await expect(fam.removeFamilyMoment(ctx, 'e1')).rejects.toThrow('Not found');
        expect(db.binderEvidence.findFirst.mock.calls[0][0].where).toEqual({ id: 'e1', from_home: true, created_by_id: 'parent1', deleted_at: null });
        db.binderEvidence.findFirst.mockResolvedValueOnce({ id: 'e9', learner_id: 'l1', title: 'Tadpoles' } as any);
        guardian.mockResolvedValue({ company_id: 'c1', learner: { id: 'l1', first_name: 'Lia' } });
        await expect(fam.removeFamilyMoment(ctx, 'e9')).resolves.toBe(true);
        expect(update.mock.calls[0][0]).toMatchObject({ where: { id: 'e9' }, data: { deleted_at: expect.any(Date) } });
        // Each of the child's teachers is told once.
        expect(notify.mock.calls.map((c) => [c[0].target_user_id, c[0].title])).toEqual([['teach1', 'A moment from home was removed'], ['teach2', 'A moment from home was removed']]);
    });
    it('not after their link to the child is paused or removed', async () => {
        db.binderEvidence.findFirst.mockResolvedValueOnce({ id: 'e9', learner_id: 'l1', title: 'Tadpoles' } as any);
        guardian.mockResolvedValue(null);
        await expect(fam.removeFamilyMoment(ctx, 'e9')).rejects.toThrow('Not found');
        expect(update).not.toHaveBeenCalled();
    });
});

describe('a family replies to a story (#37)', () => {
    it('only on a shared, not-removed piece of their own child, and the teachers are told', async () => {
        db.binderEvidence.findFirst.mockResolvedValueOnce(null as any);
        await expect(fam.replyToStory(ctx, 'e1', 'Love this!')).rejects.toThrow('Not found');
        expect(db.binderEvidence.findFirst.mock.calls[0][0].where).toEqual({ id: 'e1', shared_at: { not: null }, deleted_at: null });

        db.binderEvidence.findFirst.mockResolvedValueOnce({ id: 'e1', learner_id: 'l1', title: 'Life in the pond' } as any);
        guardian.mockResolvedValue({ company_id: 'c1', learner: { id: 'l1', first_name: 'Lia' } });
        const r = await fam.replyToStory(ctx, 'e1', '  She told us about the frogs at dinner!  ');
        expect(db.binderStoryReply.create.mock.calls[0][0].data).toMatchObject({ evidence_id: 'e1', learner_id: 'l1', author_id: 'parent1', body: 'She told us about the frogs at dinner!' });
        expect(r).toMatchObject({ body: 'She told us about the frogs at dinner!', by: 'Mila B.', mine: true });
        expect(notify.mock.calls.map((c) => [c[0].target_user_id, c[0].title])).toEqual([['teach1', 'Mila B. replied to "Life in the pond"'], ['teach2', 'Mila B. replied to "Life in the pond"']]);
    });
    it("not on another family's child", async () => {
        db.binderEvidence.findFirst.mockResolvedValueOnce({ id: 'e2', learner_id: 'l9', title: 'x' } as any);
        guardian.mockResolvedValue(null);
        await expect(fam.replyToStory(ctx, 'e2', 'hi')).rejects.toThrow('Not found');
        expect(db.binderStoryReply.create).not.toHaveBeenCalled();
    });
});
