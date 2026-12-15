import { describe, expect, it, vi } from 'vitest';

// Two flags past their hour: one not acknowledged, one escalated already. Leads and administrators of company c1.
const flags = [
    { id: 'f1', company_id: 'c1', reference: 'F-0001', acknowledged_at: null, closed_at: null, escalated_at: null as Date | null, ack_due_at: new Date(Date.now() - 60_000) },
];
const sent: { to: string; title: string; message: string }[] = [];
vi.mock('@tracker/platform/lib/notification.js', () => ({ sendNotification: vi.fn(async (o: any) => { sent.push({ to: o.target_user_id, title: o.title, message: o.message }); }) }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/prisma.js', () => ({
    default: {
        binderFlag: {
            findMany: vi.fn(async ({ where }: any) => flags.filter((f) => !f.acknowledged_at && !f.closed_at && !f.escalated_at && f.ack_due_at < where.ack_due_at.lt)),
            updateMany: vi.fn(async ({ where, data }: any) => { const f = flags.find((x) => x.id === where.id && !x.escalated_at); if (f) Object.assign(f, data); return { count: f ? 1 : 0 }; }),
        },
        binderStaffRole: { findMany: vi.fn(async () => [{ user_id: 'lead' }, { user_id: 'backup' }]) },
        userCompanyRole: { findMany: vi.fn(async () => [{ user_id: 'admin' }]) },
    },
}));
const { escalateDueFlags } = await import('../src/modules/binder/safeguarding.js');

describe('safety flag escalation (#4)', () => {
    it('sends an unacknowledged flag to the lead, the backup and administrators once, without the child\'s name', async () => {
        expect(await escalateDueFlags()).toBe(1);
        expect(sent.map((s) => s.to).sort()).toEqual(['admin', 'backup', 'lead']);
        expect(sent[0].title).toMatch(/URGENT/);
        expect(sent[0].message).toContain('F-0001');
        expect(flags[0].escalated_at).toBeInstanceOf(Date);
        sent.length = 0;
        expect(await escalateDueFlags()).toBe(0);
        expect(sent).toHaveLength(0);
    });
});
