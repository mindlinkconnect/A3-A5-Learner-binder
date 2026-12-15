// grantAppMembership: what approving a request to join gives, the same way accepting an invite does today
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
vi.mock('../src/platform/lib/prisma.js', () => ({ default: db }));
const { grantAppMembership } = await import('../src/platform/core/org/membership.js');

const grant = (userId: string, branchIds: string[] = []) => db.$transaction((tx: any) =>
    grantAppMembership(tx, { userId, companyId: 'c1', groupId: 'g-binder', roleId: 'r-binder', permissionId: 'p-emp', branchIds }));

beforeEach(async () => {
    db._reset();
    for (const id of ['c1', 'c2']) await db.company.create({ data: { id, name: id } });
    await db.securityGroup.create({ data: { id: 'g-binder', name: 'Binder', domain: 'binder', is_active: true } });
    await db.securityGroup.create({ data: { id: 'g-hr', name: 'HR', domain: 'hr', is_active: true } });
    await db.securityPermission.create({ data: { id: 'p-emp', name: 'Employee', is_active: true } });
    await db.securityRole.create({ data: { id: 'r-binder', name: 'Member', group_id: 'g-binder', is_active: true } });
    await db.securityRole.create({ data: { id: 'r-hr', name: 'Member', group_id: 'g-hr', is_active: true } });
    await db.user.create({ data: { id: 'u-new', email: 'new@x.io', username: 'new' } });
    await db.user.create({ data: { id: 'u-hr', email: 'hr@x.io', username: 'hr', role_id: 'r-hr', permission_id: 'p-emp' } });
    await db.branch.create({ data: { id: 'b1', name: 'Main', company_id: 'c1' } });
    await db.branch.create({ data: { id: 'b2', name: 'Other school', company_id: 'c2' } });
});

describe('grantAppMembership', () => {
    it('grants a role-less user the role on their account and joins the company', async () => {
        const { memberId } = await grant('u-new');
        expect(db._rows('user').find((u: any) => u.id === 'u-new')).toMatchObject({ role_id: 'r-binder', permission_id: 'p-emp' });
        expect(db._rows('userCompanyRole')).toEqual([expect.objectContaining({ id: memberId, user_id: 'u-new', company_id: 'c1', role_id: 'r-binder', permission_id: 'p-emp' })]);
        expect(db._rows('userGroupRole')).toEqual([]);
    });

    it('gives a user who already has a role a waiting UserGroupRole instead', async () => {
        await grant('u-hr');
        expect(db._rows('user').find((u: any) => u.id === 'u-hr')).toMatchObject({ role_id: 'r-hr' });
        expect(db._rows('userGroupRole')).toEqual([expect.objectContaining({ user_id: 'u-hr', group_id: 'g-binder', role_id: 'r-binder', permission_id: 'p-emp' })]);
        expect(db._rows('userCompanyRole')).toHaveLength(1);
    });

    it('adds only teams of that company', async () => {
        const { memberId } = await grant('u-new', ['b1', 'b2', 'missing']);
        expect(db._rows('memberBranch').map((m: any) => [m.member_id, m.branch_id])).toEqual([[memberId, 'b1']]);
    });

    it('keeps an existing membership as it is', async () => {
        await db.userCompanyRole.create({ data: { id: 'm-old', user_id: 'u-hr', company_id: 'c1', role_id: 'r-hr', permission_id: 'p-emp' } });
        const { memberId } = await grant('u-hr');
        expect(memberId).toBe('m-old');
        expect(db._rows('userCompanyRole')).toEqual([expect.objectContaining({ id: 'm-old', role_id: 'r-hr' })]);
    });

    it("parks no copy of the role the account already has (a guardian invited again)", async () => {
        await db.user.update({ where: { id: 'u-new' }, data: { role_id: 'r-binder', permission_id: 'p-emp' } });
        await grant('u-new');
        expect(db._rows('userGroupRole')).toEqual([]);
    });
});
