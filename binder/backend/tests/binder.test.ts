import { beforeEach, describe, expect, it, vi } from 'vitest';

const org = { companyId: 'c1' as string | null, branchId: null, userId: null };
let careTeam: { learner_id: string; user_id: string; role: string }[] = [];
let classStaff: { learner_id: string; user_id: string }[] = [];

vi.mock('@tracker/platform/core/org/context.js', async (load) => ({ ...(await load() as object), getOrgContext: () => org }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/core/events/bus.js', () => ({ eventBus: { publish: vi.fn(async () => ({})) } }));
vi.mock('@tracker/platform/lib/prisma.js', () => ({
    default: {
        binderLearner: { findFirst: vi.fn(async ({ where }: any) => (where.id === 's1' && where.company_id === 'c1' ? { id: 's1', company_id: 'c1', first_name: 'Ana', last_name: 'Cruz' } : null)) },
        binderCareTeamMember: { findMany: vi.fn(async ({ where }: any) => careTeam.filter((m) => m.learner_id === where.learner_id && m.user_id === where.user_id)) },
        binderClassLearner: { findFirst: vi.fn(async ({ where }: any) => (classStaff.some((c) => c.learner_id === where.learner_id && c.user_id === where.class.staff.some.user_id) ? { class_id: 'k1' } : null)) },
        binderObservation: { findUnique: vi.fn(async ({ where }: any) => (where.company_id_client_id.client_id === 'q-1' && where.company_id_client_id.company_id === 'c1' ? { id: 'o1', created_by_id: 'homeroom', learner_id: 's1' } : null)) },
    },
}));

const { DEFAULT_RULES: R, ratingsPct, bandOf, academicQuarter, entryPct, quarterScores, checkRules, learnerFor, attentionFor, logObservation, recentlyWithdrawn } = await import('../src/modules/binder/progress.js');
const ctx = (id: string, rank: number) => ({ user: { id, permission: { hierarchy_rank: rank } }, req: {}, res: {} });

// The fixtures of the binder's developer document, section 6.
describe('binder scoring', () => {
    it('scores a dimension as the sum of its ratings over the most they could be, and bands it', () => {
        expect([ratingsPct([4, 3, 3, 3], R), bandOf(81.25, R)]).toEqual([81.25, 'proficient']);
        expect([ratingsPct([3, 2, 2, 2], R), bandOf(56.25, R)]).toEqual([56.25, 'beginner']);
        expect([ratingsPct([3, 3, 3, 3], R), bandOf(75, R)]).toEqual([75, 'approaching']);
        expect([bandOf(80, R), bandOf(60, R), bandOf(59.99, R)]).toEqual(['proficient', 'approaching', 'beginner']);
    });

    it('weighs formative 40% against summative 60%, and uses the one kind there is', () => {
        expect(academicQuarter(78, 70, R.academic_weights)).toBeCloseTo(73.2);
        expect(academicQuarter(78, null, R.academic_weights)).toBe(78);
        expect(academicQuarter(null, null, R.academic_weights)).toBeNull();
    });

    it('averages an entry\'s rubric with its quiz score, for academic only', () => {
        const e = { kind: 'formative', ratings: { academic: [3, 3, 3, 3], attitude: [3, 3, 3, 3] }, points: 18, total: 20 };
        expect(entryPct(e, 'academic', R)).toBe(82.5);
        expect(entryPct(e, 'attitude', R)).toBe(75);
        expect(entryPct(e, 'aptitude', R)).toBeNull();
    });

    it('averages a quarter\'s entries per dimension and leaves an untouched dimension without a score', () => {
        const q = quarterScores([
            { kind: 'formative', ratings: { academic: [3, 3, 3, 3] }, points: 81, total: 100 },   // (75 + 81) / 2 = 78
            { kind: 'summative', points: 70, total: 100 },
            { kind: 'formative', ratings: { attitude: [3, 2, 2, 2] } },
            { kind: 'summative', ratings: { attitude: [4, 3, 3, 3] } },                           // kinds don't matter outside academic
        ], R);
        expect(q.academic).toEqual({ score_pct: 73.2, band: 'approaching', entries: 2 });
        expect(q.attitude).toEqual({ score_pct: 68.75, band: 'approaching', entries: 2 });
        expect(q.aptitude).toBeNull();
    });

    it('follows a school\'s own cutoffs and scale', () => {
        const mine = checkRules({ ...R, scale_max: 5, bands: { proficient_min_pct: 90, approaching_min_pct: 70 }, academic_weights: { formative: 0.5 } });
        expect(mine.academic_weights).toEqual({ formative: 0.5, summative: 0.5 });
        expect(ratingsPct([5, 4, 4, 4], mine)).toBe(85);
        expect(bandOf(85, mine)).toBe('approaching');
    });

    it('refuses rules that can\'t score', () => {
        expect(() => checkRules({ ...R, bands: { proficient_min_pct: 60, approaching_min_pct: 60 } })).toThrow(/below the Proficient/);
        expect(() => checkRules({ ...R, academic_weights: { formative: 1.2 } })).toThrow(/Formative weight/);
        expect(() => checkRules({ ...R, criteria: { ...R.criteria, attitude: [] } })).toThrow(/attitude criteria/);
        expect(() => checkRules({ ...R, observation_options: { attention: ['Only one'] } })).toThrow(/attention options/);
    });
});

// Needs attention (mockup #24): a learner nobody has observed lately, or one who fell since last quarter.
describe('needs attention', () => {
    const today = new Date('2026-11-11T00:00:00Z');
    const daysAgo = (n: number) => new Date(+today - n * 864e5);
    const s = (pct: number | null) => (pct == null ? null : { score_pct: pct, band: bandOf(pct, R), entries: 1 });
    const scores = (aptitude: number | null, attitude: number | null, academic: number | null) => ({ aptitude: s(aptitude), attitude: s(attitude), academic: s(academic) });

    it('flags 14 days without an entry, and a learner never observed', () => {
        expect(attentionFor(daysAgo(13), today, null, null)).toEqual([]);
        expect(attentionFor(daysAgo(14), today, null, null)).toEqual([{ kind: 'gap', days: 14 }]);
        expect(attentionFor(null, today, null, null)).toEqual([{ kind: 'gap', days: null }]);
    });

    it('flags a fall of 10 points or more since last quarter, and nothing for a rise or a missing score', () => {
        expect(attentionFor(daysAgo(1), today, scores(80, 68.75, 70), scores(85, 56.25, null))).toEqual([{ kind: 'drop', dimension: 'attitude', from: 69, to: 56 }]);
        expect(attentionFor(daysAgo(1), today, scores(80, 70, 70), scores(71, 75, 70))).toEqual([]);
    });

    it('flags three or more worried, sad or angry check-ins in a week', () => {
        expect(attentionFor(daysAgo(1), today, null, null, 2)).toEqual([]);
        expect(attentionFor(daysAgo(1), today, null, null, 3)).toEqual([{ kind: 'feelings', count: 3 }]);
    });
});

// The binder's role matrix for A³ scores and observation logs: rank opens nothing.
describe('binder access', () => {
    beforeEach(() => {
        org.companyId = 'c1';
        careTeam = [{ learner_id: 's1', user_id: 'counselor', role: 'counselor' }, { learner_id: 's1', user_id: 'tutor', role: 'teacher' }];
        classStaff = [{ learner_id: 's1', user_id: 'homeroom' }];
    });

    it('lets the class teacher and a care-team teacher log', async () => {
        await expect(learnerFor(ctx('homeroom', 60), 's1', true)).resolves.toMatchObject({ learner: { id: 's1' } });
        await expect(learnerFor(ctx('tutor', 60), 's1', true)).resolves.toMatchObject({ learner: { id: 's1' } });
    });

    it('lets a counselor read but not log', async () => {
        await expect(learnerFor(ctx('counselor', 60), 's1')).resolves.toMatchObject({ learner: { id: 's1' } });
        await expect(learnerFor(ctx('counselor', 60), 's1', true)).rejects.toThrow(/Only the learner's teachers/);
    });

    it('hides a learner from an administrator who isn\'t on their team, and from another company', async () => {
        await expect(learnerFor(ctx('admin', 100), 's1')).rejects.toThrow('Learner not found');
        org.companyId = 'c2';
        await expect(learnerFor(ctx('homeroom', 60), 's1')).rejects.toThrow('Learner not found');
    });

    it('returns the first entry when the mobile queue resends it, and refuses someone else\'s id', async () => {
        await expect(logObservation(ctx('homeroom', 60), { learner_id: 's1', client_id: 'q-1' })).resolves.toEqual({ id: 'o1', term: null, repeat: true });
        await expect(logObservation(ctx('tutor', 60), { learner_id: 's1', client_id: 'q-1' })).rejects.toThrow('already taken');
    });
});

describe('needs attention: consent withdrawn lately (#24)', () => {
    const at = (s: string) => new Date(`${s}T09:00:00Z`);
    const since = at('2026-10-23');
    it("lists a consent whose latest state is withdrawn within the window, not one signed again or withdrawn long ago", () => {
        const rows = [
            { learner_id: 'pia', type: 'mlcat', status: 'signed', withdrawn_at: null, created_at: at('2026-08-01') },
            { learner_id: 'pia', type: 'mlcat', status: 'withdrawn', withdrawn_at: at('2026-11-10'), created_at: at('2026-09-01') },
            { learner_id: 'jae', type: 'photos', status: 'withdrawn', withdrawn_at: at('2026-11-01'), created_at: at('2026-08-01') },
            { learner_id: 'jae', type: 'photos', status: 'signed', withdrawn_at: null, created_at: at('2026-11-05') },
            { learner_id: 'lia', type: 'mlcat', status: 'withdrawn', withdrawn_at: at('2026-09-01'), created_at: at('2026-08-01') },
        ];
        expect(recentlyWithdrawn(rows, since).map((c) => `${c.learner_id}:${c.type}`)).toEqual(['pia:mlcat']);
    });
});
