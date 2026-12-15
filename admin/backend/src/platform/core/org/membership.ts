// What joining a company for one app gives, the same rules an accepted invite follows (admin's acceptMemberInvite,
// binder's acceptStaffInvite): the app's role (on the account if it has none yet, else waiting in UserGroupRole for
// switchApp), the company membership (an existing one is kept as it is), and the picked teams of that company.
// Used when a school admin approves a request to join (Sites).
import type { Prisma } from '../../generated/prisma/client.js';
import { copyNow } from '../replica/index.js';

export type AppMembership = {
    userId: string;
    companyId: string;
    groupId: string;
    roleId: string;
    permissionId: string;
    branchIds?: string[];
};

export async function grantAppMembership(tx: Prisma.TransactionClient, m: AppMembership): Promise<{ memberId: string }> {
    const user = await tx.user.findUnique({ where: { id: m.userId }, select: { role_id: true } });
    if (!user) throw new Error('That account no longer exists');
    if (!user.role_id) {
        await tx.user.update({ where: { id: m.userId }, data: { role_id: m.roleId, permission_id: m.permissionId } });
    } else if (user.role_id !== m.roleId) {
        await tx.userGroupRole.upsert({
            where: { user_id_group_id: { user_id: m.userId, group_id: m.groupId } },
            update: {},
            create: { user_id: m.userId, group_id: m.groupId, role_id: m.roleId, permission_id: m.permissionId },
        });
    }
    const member = await tx.userCompanyRole.upsert({
        where: { user_id_company_id: { user_id: m.userId, company_id: m.companyId } },
        update: {},
        create: { user_id: m.userId, company_id: m.companyId, role_id: m.roleId, permission_id: m.permissionId },
    });
    const ids = [...new Set(m.branchIds ?? [])];
    const teams = ids.length ? await tx.branch.findMany({ where: { id: { in: ids }, company_id: m.companyId }, select: { id: true } }) : [];
    if (teams.length) await tx.memberBranch.createMany({ data: teams.map((t) => ({ member_id: member.id, branch_id: t.id })), skipDuplicates: true });
    return { memberId: member.id };
}

/** What admin answers after joining someone for another app (account.join, joinRequest.decide): the rows it wrote. */
export type Joined = { user_id: string; member_id: string | null; member_branch_ids: string[] };
/** On an app with its own database: brings those rows into its copies now, so the person can sign in to it straight away. */
export async function copyJoined(j: Joined, groupId: string) {
    await copyNow('User', [{ id: j.user_id }]);
    await copyNow('UserGroupRole', [{ user_id: j.user_id, group_id: groupId }]);
    if (j.member_id) await copyNow('UserCompanyRole', [{ id: j.member_id }]);
    if (j.member_branch_ids.length) await copyNow('MemberBranch', j.member_branch_ids.map((id) => ({ id })));
}
