// #42 Privacy & my data for staff: a request about their own data, confirmed with a password re-check, tracked like a
// family's (the DPO's list, 15 working days), and only ever theirs.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const create = vi.fn(async (a: any) => ({ id: 'r1', ...a.data }));
const findMany = vi.fn(async (_: any) => [] as any[]);
const findFirst = vi.fn(async (_: any) => null as any);
const update = vi.fn(async (_: any) => ({}));
const alerts = vi.fn(async (..._: any[]) => {});
let steppedUp = true;
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: { binderDataRequest: { create, findMany, findFirst, update }, user: { findMany: vi.fn(async () => [{ id: 'ana', first_name: 'Ana', last_name: 'Reyes' }]) } } }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/notification.js', () => ({ sendNotification: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/core/org/context.js', async (orig) => ({ ...(await orig<any>()), getOrgContext: () => ({ companyId: 'c1' }) }));
vi.mock('@tracker/platform/core/auth/security.js', async (orig) => ({ ...(await orig<any>()), requireStepUp: async () => { if (!steppedUp) throw new Error('STEP_UP_REQUIRED'); } }));
vi.mock('../src/modules/binder/safeguarding.js', async (orig) => ({ ...(await orig<any>()), alert: alerts, staffWith: async () => ['dpo1'], rolesOf: async () => ['dpo'] }));
const fm = await import('../src/modules/binder/forms.js');
const ctx = { user: { id: 'ana' } } as any;

beforeEach(() => { vi.clearAllMocks(); steppedUp = true; });

describe('a staff member asks about their own data', () => {
    it('needs a fresh password check first', async () => {
        steppedUp = false;
        await expect(fm.requestOwnData(ctx, { kind: 'copy' })).rejects.toThrow('STEP_UP_REQUIRED');
        expect(create).not.toHaveBeenCalled();
    });
    it('is filed about themselves, with no learner, due in 15 working days, and the DPO is told', async () => {
        await fm.requestOwnData(ctx, { kind: 'correction', record: 'Profile', wrong: 'My surname is misspelled', correct: 'Reyes' });
        const data = create.mock.calls[0][0].data;
        expect(data).toMatchObject({ company_id: 'c1', learner_id: null, subject: 'self', requested_by: 'ana', kind: 'correction' });
        expect(+data.due_on).toBeGreaterThan(Date.now() + 14 * 864e5);
        expect(alerts.mock.calls[0][0]).toEqual(['dpo1']);
    });
    it('lists only their own requests about themselves', async () => {
        await fm.myDataRequests(ctx);
        expect(findMany.mock.calls[0][0].where).toEqual({ requested_by: 'ana', subject: 'self' });
    });
    it('writes messages as staff, and the DPO sees whose own data it is', async () => {
        findFirst.mockResolvedValueOnce({ id: 'r1', company_id: 'c1', subject: 'self', status: 'received', messages: [] });
        await fm.familyRequestMessage(ctx, 'r1', 'Any update?');
        expect(update.mock.calls[0][0].data.messages[0]).toMatchObject({ from: 'staff', text: 'Any update?' });
        findMany.mockResolvedValueOnce([{ id: 'r1', subject: 'self', learner: null, requested_by: 'ana', kind: 'copy', status: 'received', details: (await import('@tracker/platform/lib/sealed.js')).seal('{}'), due_on: new Date(Date.now() + 864e6), messages: [], created_at: new Date() }]);
        const rows = await fm.dpoRequests(ctx);
        expect(rows[0]).toMatchObject({ subject: 'self', learner_name: 'Ana Reyes (their own data)' });
    });
});
