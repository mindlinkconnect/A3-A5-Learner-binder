// Requests to join on the company Members page (mcp): an admin of the school (rank 90+) approves with the same
// choices as an invite, or rejects. Binder's requests are approved on Binder's Staff page instead.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
const mails: any[] = [];
vi.mock('../src/platform/lib/prisma.js', () => ({ default: db }));
vi.mock('../src/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('../src/platform/core/providers/registry.js', () => ({ resolveDriver: vi.fn(async () => ({ send: vi.fn(async (m: any) => { mails.push(m); }) })) }));
const { orgResolvers } = await import('../src/modules/org/resolvers.js');
const Q: any = orgResolvers.Query, M: any = orgResolvers.Mutation;

const as = (id: string, rank = 90) => ({ user: { id, permission: { hierarchy_rank: rank } }, req: {}, res: {} });
const admin = as('u-admin');
const approve = (id: string, over: Record<string, unknown> = {}, who = admin) =>
    M.approveJoinRequest(null, { id, role_id: 'r-hr', permission_id: 'p-emp', branch_ids: ['b1'], ...over }, who);
const request = (id: string) => db._rows('joinRequest').find((r: any) => r.id === id) as any;

beforeEach(async () => {
    db._reset();
    mails.length = 0;
    await db.company.create({ data: { id: 'c1', name: 'Acme Retail' } });
    await db.company.create({ data: { id: 'c2', name: 'Other Co' } });
    for (const [id, name, domain] of [['g-hr', 'HR', 'hr'], ['g-binder', 'Binder', 'binder'], ['g-pos', 'POS', 'pos']]) {
        await db.securityGroup.create({ data: { id, name, domain, is_active: true } });
    }
    await db.securityPermission.create({ data: { id: 'p-admin', name: 'Administrator', hierarchy_rank: 90, is_active: true } });
    await db.securityPermission.create({ data: { id: 'p-emp', name: 'Employee', hierarchy_rank: 10, is_active: true } });
    await db.securityRole.create({ data: { id: 'r-owner', name: 'Owner', group_id: 'g-hr', is_active: true } });
    await db.securityRole.create({ data: { id: 'r-hr', name: 'Member', group_id: 'g-hr', is_active: true } });
    await db.securityRole.create({ data: { id: 'r-pos', name: 'Cashier', group_id: 'g-pos', is_active: true } });
    // The admin's role + permission invites as HR Member or POS Cashier, each with the Employee tier
    await db.securityPermissionRole.create({ data: { role_id: 'r-owner', permission_id: 'p-admin', invite_role_ids: ['r-hr', 'r-pos'] } });
    await db.securityPermissionRole.create({ data: { role_id: 'r-hr', permission_id: 'p-emp' } });
    await db.securityPermissionRole.create({ data: { role_id: 'r-pos', permission_id: 'p-emp' } });
    await db.user.create({ data: { id: 'u-admin', email: 'boss@acme.io', username: 'boss', role_id: 'r-owner', permission_id: 'p-admin' } });
    await db.userCompanyRole.create({ data: { user_id: 'u-admin', company_id: 'c1', role_id: 'r-owner', permission_id: 'p-admin' } });
    await db.user.create({ data: { id: 'u-weak', email: 'staff@acme.io', username: 'staff', role_id: 'r-hr', permission_id: 'p-emp' } });
    await db.userCompanyRole.create({ data: { user_id: 'u-weak', company_id: 'c1', role_id: 'r-hr', permission_id: 'p-emp' } });
    await db.user.create({ data: { id: 'u-new', email: 'nina@gmail.com', username: 'nina', first_name: 'Nina', last_name: 'Cruz' } });
    await db.branch.create({ data: { id: 'b1', name: 'Main store', company_id: 'c1' } });
    await db.site.create({ data: { id: 's1', code: 'acme', name: 'Acme site', company_id: 'c1' } });
    await db.joinRequest.create({ data: { id: 'jr-hr', company_id: 'c1', site_id: 's1', user_id: 'u-new', group_id: 'g-hr' } });
    await db.joinRequest.create({ data: { id: 'jr-binder', company_id: 'c1', site_id: 's1', user_id: 'u-new', group_id: 'g-binder' } });
    await db.joinRequest.create({ data: { id: 'jr-done', company_id: 'c1', site_id: 's1', user_id: 'u-new', group_id: 'g-pos', status: 'approved' } });
    await db.joinRequest.create({ data: { id: 'jr-c2', company_id: 'c2', user_id: 'u-new', group_id: 'g-hr' } });
});

describe('joinRequests', () => {
    it('lists only pending, non-Binder requests of that company', async () => {
        const rows = await Q.joinRequests(null, { company_id: 'c1' }, admin);
        expect(rows).toEqual([expect.objectContaining({ id: 'jr-hr', user_id: 'u-new', email: 'nina@gmail.com', first_name: 'Nina', app_name: 'HR', site_name: 'Acme site' })]);
    });

    it('is refused below rank 90 and to other companies', async () => {
        await expect(Q.joinRequests(null, { company_id: 'c1' }, as('u-weak', 10))).rejects.toThrow(/rank 90/);
        await expect(Q.joinRequests(null, { company_id: 'c2' }, admin)).rejects.toThrow(/not a member of this company/);
    });
});

describe('approveJoinRequest', () => {
    it('grants the chosen role, permission and teams and marks it approved', async () => {
        expect(await approve('jr-hr')).toBe(true);
        expect(request('jr-hr')).toMatchObject({ status: 'approved', decided_by_id: 'u-admin' });
        expect(request('jr-hr').decided_at).toBeInstanceOf(Date);
        expect(db._rows('user').find((u: any) => u.id === 'u-new')).toMatchObject({ role_id: 'r-hr', permission_id: 'p-emp' });
        const member = db._rows('userCompanyRole').find((m: any) => m.user_id === 'u-new') as any;
        expect(member).toMatchObject({ company_id: 'c1', role_id: 'r-hr', permission_id: 'p-emp' });
        expect(db._rows('memberBranch')).toEqual([expect.objectContaining({ member_id: member.id, branch_id: 'b1' })]);
        expect(mails).toEqual([expect.objectContaining({ to: 'nina@gmail.com', subject: "You've joined Acme Retail" })]);
    });

    it("refuses a role/permission the approver can't give, or a role of another app", async () => {
        await expect(approve('jr-hr', { role_id: 'r-owner' })).rejects.toThrow(/Pick a role and one of its permissions that you can give/);
        await expect(approve('jr-hr', { permission_id: 'p-admin' })).rejects.toThrow(/Pick a role and one of its permissions that you can give/);
        await expect(approve('jr-hr', { role_id: 'r-pos' })).rejects.toThrow(/Pick a role in HR/);
        await expect(approve('jr-hr', { branch_ids: [] })).rejects.toThrow(/at least one of this company's teams/);
        expect(request('jr-hr').status).toBe('pending');
    });

    it("is refused below rank 90, for another company's request, and for Binder's", async () => {
        await expect(approve('jr-hr', {}, as('u-weak', 10))).rejects.toThrow(/rank 90/);
        await expect(approve('jr-c2')).rejects.toThrow(/not a member of this company/);
        await expect(approve('jr-binder')).rejects.toThrow(/Binder's Staff page/);
        await expect(approve('missing')).rejects.toThrow(/Request not found/);
    });

    it('fails the second time: the request was already decided', async () => {
        await approve('jr-hr');
        await expect(approve('jr-hr')).rejects.toThrow(/already decided/);
        await expect(approve('jr-done')).rejects.toThrow(/already decided/);
        expect(db._rows('userCompanyRole').filter((m: any) => m.user_id === 'u-new')).toHaveLength(1);
    });
});

describe('rejectJoinRequest', () => {
    it('marks it rejected, grants nothing and tells them', async () => {
        expect(await M.rejectJoinRequest(null, { id: 'jr-hr' }, admin)).toBe(true);
        expect(request('jr-hr')).toMatchObject({ status: 'rejected', decided_by_id: 'u-admin' });
        expect(db._rows('userCompanyRole').filter((m: any) => m.user_id === 'u-new')).toEqual([]);
        expect(mails).toEqual([expect.objectContaining({ to: 'nina@gmail.com', subject: 'Your request to join Acme Retail' })]);
        await expect(M.rejectJoinRequest(null, { id: 'jr-hr' }, admin)).rejects.toThrow(/already decided/);
    });
});
