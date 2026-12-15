// Admin as the Binder asks it (askOwner): the answers it gives (admin's src/answers.ts, tested there), done on the
// test's own database. failNext makes the next ask (of that operation) fail the way an unreachable or refusing admin does.
type Db = any;
export function fakeAdmin(db: Db) {
    const asked: [string, any][] = [];
    let fail: { e: Error; op?: string } | null = null;
    const join = async (userId: string, companyId: string, m: any) => {
        const u = await db.user.findUnique({ where: { id: userId } });
        if (!u.role_id) await db.user.update({ where: { id: userId }, data: { role_id: m.role_id, permission_id: m.permission_id } });
        const member = await db.userCompanyRole.upsert({ where: { user_id_company_id: { user_id: userId, company_id: companyId } }, update: {}, create: { user_id: userId, company_id: companyId, role_id: m.role_id, permission_id: m.permission_id } });
        for (const branch_id of m.branch_ids ?? []) await db.memberBranch.create({ data: { member_id: member.id, branch_id } });
        return { user_id: userId, member_id: member.id, member_branch_ids: [] };
    };
    const answers: Record<string, (i: any) => Promise<unknown>> = {
        'account.join': async ({ email, fresh, company_id, ...m }) => {
            let u = await db.user.findUnique({ where: { email } });
            const created = !u;
            if (!u) u = await db.user.create({ data: { email, username: email.split('@')[0], ...fresh, email_verified: true } });
            return { created, ...(await join(u.id, company_id, m)) };
        },
        'joinRequest.decide': async ({ id, status, decided_by_id, grant }) => {
            const { count } = await db.joinRequest.updateMany({ where: { id, status: 'pending' }, data: { status, decided_by_id, decided_at: new Date() } });
            if (!count) throw new Error('This request was already decided');
            const r = await db.joinRequest.findUnique({ where: { id } });
            return status === 'approved' ? join(r.user_id, r.company_id, grant) : { user_id: r.user_id, member_id: null, member_branch_ids: [] };
        },
        'company.setSettings': async ({ company_id, settings }) => {
            const c = await db.company.findUnique({ where: { id: company_id } });
            await db.company.update({ where: { id: company_id }, data: { settings: { ...(c.settings ?? {}), ...settings } } });
            return true;
        },
        'family.guardianRole': async () => ({ role_id: 'r-guardian', group_id: 'g-family', permission_id: 'p-fam' }),
    };
    return {
        asked,
        failNext: (e: Error, op?: string) => { fail = { e, op }; },
        askOwner: async (app: string, op: string, input: any) => {
            asked.push([op, input]);
            if (fail && (!fail.op || fail.op === op)) { const { e } = fail; fail = null; throw e; }
            if (app !== 'admin' || !answers[op]) throw new Error(`${app} doesn't answer ${op}`);
            return answers[op](input);
        },
    };
}
