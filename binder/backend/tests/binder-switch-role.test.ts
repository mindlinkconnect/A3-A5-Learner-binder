// #36 One account, two roles: a staff member with a live guardian link opens the family pages without a role grant,
// and nothing else; the switch itself is logged.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const count = vi.fn(async (_: any) => 0);
const emitAudit = vi.fn(async (_: any) => {});
let off = new Set<string>();
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: { securityAccessPermission: { findMany: vi.fn(async () => []) }, binderGuardian: { count }, securityGroup: { findFirst: vi.fn(async () => ({ id: 'g-family' })) } } }));
vi.mock('@tracker/platform/core/org/context.js', async (orig) => ({ ...(await orig<any>()), getCompanyId: () => 'c1' }));
vi.mock('@tracker/platform/core/org/apps.js', () => ({ offGroupIds: async () => off }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit }));
vi.mock('@tracker/platform/lib/notification.js', () => ({ sendNotification: vi.fn(async () => {}) }));
const { assertPageAccess } = await import('@tracker/platform/core/org/page-guard.js');
const { switchRole } = await import('../src/modules/binder/family.js');
const teacher = { id: 'u1', permission_id: 'teacher-perm' };

beforeEach(() => { count.mockReset(); emitAudit.mockReset(); off = new Set(); });

describe('the family pages for a staff member who is a parent', () => {
    it('opens them with a live guardian link, checked once per request', async () => {
        count.mockResolvedValue(1);
        await expect(assertPageAccess(teacher, 'query', ['familyHome', 'familyWeek'])).resolves.toBeUndefined();
        await expect(assertPageAccess(teacher, 'mutation', ['answerFamilyForm'])).resolves.toBeUndefined();
        expect(count).toHaveBeenCalledTimes(2);
        expect(count.mock.calls[0][0].where).toEqual({ user_id: 'u1', access: 'full', paused_at: null, learner: { deleted_at: null } });
    });
    it('refuses them without one', async () => {
        await expect(assertPageAccess(teacher, 'query', ['familyHome'])).rejects.toThrow(/can't open/);
    });
    it('opens nothing else: a staff page stays closed even for a guardian', async () => {
        count.mockResolvedValue(1);
        await expect(assertPageAccess(teacher, 'query', ['binderHome'])).rejects.toThrow(/can't open/);
        await expect(assertPageAccess(teacher, 'query', ['familyHome', 'binderHome'])).rejects.toThrow(/can't open/);
    });
});

describe('Apps in use (#36)', () => {
    it('closes the family pages to a guardian link while the school has the family app off, as for a Guardian role', async () => {
        count.mockResolvedValue(1);
        off = new Set(['g-pos']);
        await expect(assertPageAccess(teacher, 'query', ['familyHome'])).resolves.toBeUndefined();
        off = new Set(['g-family']);
        await expect(assertPageAccess(teacher, 'query', ['familyHome'])).rejects.toThrow(/switched off/);
        await expect(switchRole({ user: { id: 'u1' } } as any, 'family')).rejects.toThrow(/switched off/);
        expect(emitAudit).not.toHaveBeenCalled();
    });
});

describe('switching (#36)', () => {
    it('logs the switch, and refuses the family app with no child linked', async () => {
        const ctx = { user: { id: 'u1' } } as any;
        await expect(switchRole(ctx, 'family')).rejects.toThrow(/no children/);
        count.mockResolvedValue(1);
        await expect(switchRole(ctx, 'family')).resolves.toBe(true);
        await expect(switchRole(ctx, 'admin')).rejects.toThrow();
        expect(emitAudit).toHaveBeenCalledTimes(1);
        expect(emitAudit.mock.calls[0][0]).toMatchObject({ action: 'open', entity: 'User', entity_id: 'u1', target_label: 'Switched to the family app' });
    });
});
