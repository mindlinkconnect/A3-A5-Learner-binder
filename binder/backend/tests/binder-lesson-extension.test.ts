// #87 A lesson's extension learners: chosen from the lesson's own class, each once; anyone else is refused.
import { describe, expect, it, vi } from 'vitest';

const create = vi.fn(async (a: any) => ({ id: 'lsn', ...a.data }));
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: {
    binderClass: { findFirst: vi.fn(async () => ({ id: 'maple', name: 'Grade 2 Maple', staff: [{ user_id: 't1' }] })) },
    binderStandard: { findMany: vi.fn(async () => []) },
    binderClassLearner: { findMany: vi.fn(async (a: any) => ['lia', 'marco', 'jae'].filter((id) => a.where.learner_id.in.includes(id)).map((learner_id) => ({ learner_id }))) },
    binderLesson: { create, findFirst: vi.fn(async () => null), update: vi.fn() },
} }));
vi.mock('@tracker/platform/core/org/context.js', async (orig) => ({ ...(await orig<any>()), getOrgContext: () => ({ companyId: 'c1' }) }));
vi.mock('../src/modules/binder/safeguarding.js', async (orig) => ({ ...(await orig<any>()), rolesOf: async () => [] }));
const { saveLesson } = await import('../src/modules/binder/curriculum.js');
const ctx = { user: { id: 't1', permission: { hierarchy_rank: 10 } } } as any;
const base = { on_date: '2026-11-25', title: "Learners' pond questions", approach: 'reggio', extension: 'Write a "why" question' };

describe('extension learners on a lesson', () => {
    it('keeps learners of the class, each once', async () => {
        await saveLesson(ctx, 'maple', null, { ...base, extension_learners: ['lia', 'marco', 'lia'] });
        expect(create.mock.calls[0][0].data.extension_learners).toEqual(['lia', 'marco']);
    });
    it("refuses a learner from another class", async () => {
        await expect(saveLesson(ctx, 'maple', null, { ...base, extension_learners: ['lia', 'someone-else'] })).rejects.toThrow(/from this class/);
    });
});
