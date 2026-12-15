// A learner profile is assigned and co-signed only while the family's learner-profile consent is signed (OLPMC user
// flow: "Consent Granted -> Review & Confirm Profile"). Withdrawing it stops a pending co-sign too.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';

vi.mock('@tracker/platform/config/index.js', async (load) => {
    const real: any = await load();
    real.config.storage = { ...real.config.storage, key: crypto.randomBytes(32).toString('base64') };
    return real;
});
let consents: any[] = [];
const profiles: any[] = [];
const db: any = {
    binderConsent: { findMany: vi.fn(async () => consents) },
    binderProfile: {
        create: vi.fn(async ({ data }: any) => { const p = { id: `p${profiles.length + 1}`, cosigned_at: null, ...data }; profiles.push(p); return p; }),
        findFirst: vi.fn(async ({ where }: any) => profiles.find((p) => p.id === where.id) ?? null),
        update: vi.fn(async ({ where, data }: any) => Object.assign(profiles.find((p) => p.id === where.id), data)),
    },
};
db.$transaction = async (fn: any) => fn(db);
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: db }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
// Access is tested in binder-safeguarding; here every caller may see the learner's restricted content.
const learner = { id: 'l1', first_name: 'Lia', last_name: 'Cruz', enrolled_on: new Date(Date.now() - 400 * 864e5), created_at: new Date() };
vi.mock('../src/modules/binder/safeguarding.js', async (load) => ({
    ...(await load<any>()),
    restrictedFor: vi.fn(async (ctx: any) => ({ user: ctx.user, companyId: 'c1', learner, roles: ['counselor'], via: 'counselor' })),
}));
const { assignProfile, cosignProfile } = await import('../src/modules/binder/profiles.js');
const { runWithOrgContext } = await import('@tracker/platform/core/org/context.js');

const as = (id: string) => ({ user: { id, permission: { hierarchy_rank: 50 } }, req: {}, res: {} });
const inCompany = <T>(fn: () => Promise<T>) => runWithOrgContext({ companyId: 'c1', branchId: null, userId: null }, fn);
const signed = { learner_id: 'l1', type: 'profile', status: 'signed', signed_at: new Date(Date.now() - 864e5), withdrawn_at: null };
const pick = { personality: 'The Secure Explorer' };

beforeEach(() => { consents = []; profiles.length = 0; });

describe('learner profile consent', () => {
    it('refuses to assign without the family\'s signed consent, and when it is only sent', async () => {
        await expect(assignProfile(as('u1'), 'l1', pick)).rejects.toThrow(/signed learner profile consent/);
        consents = [{ ...signed, status: 'sent', signed_at: null }];
        await expect(assignProfile(as('u1'), 'l1', pick)).rejects.toThrow(/signed learner profile consent/);
        expect(profiles).toHaveLength(0);
    });
    it('assigns with consent, and a second person co-signs', async () => {
        consents = [signed];
        await assignProfile(as('u1'), 'l1', pick);
        await inCompany(() => cosignProfile(as('u2'), 'p1'));
        expect(profiles[0]).toMatchObject({ personality: 'The Secure Explorer', cosigned_by_id: 'u2' });
    });
    it('refuses the co-sign once the family has withdrawn', async () => {
        consents = [signed];
        await assignProfile(as('u1'), 'l1', pick);
        consents = [{ ...signed, status: 'withdrawn', withdrawn_at: new Date(Date.now() - 1000) }];
        await expect(inCompany(() => cosignProfile(as('u2'), 'p1'))).rejects.toThrow(/signed learner profile consent/);
        expect(profiles[0].cosigned_at).toBeNull();
    });
});
