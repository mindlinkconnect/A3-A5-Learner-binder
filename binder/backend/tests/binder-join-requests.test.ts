// Requests to join the Binder through a school's site (Sites): an administrator (rank 90) approves them on the Staff
// page with the same choices as a staff invite (kind, class, dates), or rejects them. The requester gets one email.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';
import { fakeAdmin } from './helpers/admin.js';

const db = memoryPrisma();
const admin = fakeAdmin(db);
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: db }));
vi.mock('@tracker/platform/core/requests/index.js', async (load) => ({ ...(await load<any>()), askOwner: (...a: [string, string, any]) => admin.askOwner(...a) }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
const mails: { to: string; subject: string }[] = [];
vi.mock('../src/modules/binder/family.js', async (load) => ({ ...(await load<any>()), mail: vi.fn(async (to: string, subject: string) => { mails.push({ to, subject }); }), auditIn: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/notification.js', async (load) => ({ ...(await load<any>()), sendNotification: vi.fn(async () => {}) }));

const st = await import('../src/modules/binder/staff.js');
const { runWithOrgContext } = await import('@tracker/platform/core/org/context.js');

const as = (id: string, rank = 90) => ({ user: { id, permission: { hierarchy_rank: rank } }, req: {}, res: {} }) as any;
const boss = as('u-admin');
const inSchool = <T>(fn: () => Promise<T>) => runWithOrgContext({ companyId: 'c1', branchId: null, userId: null }, fn);
const approve = (id: string, input: Record<string, unknown>, who = boss) => inSchool(() => st.approveBinderJoinRequest(who, id, input));
const rows = (m: string) => db._rows(m) as any[];

beforeEach(async () => {
    db._reset();
    mails.length = 0;
    admin.asked.length = 0;
    await db.company.create({ data: { id: 'c1', name: 'OLPMC' } });
    await db.company.create({ data: { id: 'c2', name: 'Other School' } });
    await db.securityGroup.create({ data: { id: 'g-binder', name: 'Binder', domain: 'binder', is_active: true } });
    await db.securityGroup.create({ data: { id: 'g-hr', name: 'HR', domain: 'hr', is_active: true } });
    await db.securityRole.create({ data: { id: 'r-member', name: 'Member', group_id: 'g-binder', is_active: true } });
    await db.securityPermission.create({ data: { id: 'p-emp', name: 'Employee', hierarchy_rank: 50, is_active: true } });
    await db.securityPermission.create({ data: { id: 'p-admin', name: 'Administrator', hierarchy_rank: 90, is_active: true } });
    await db.securityPermission.create({ data: { id: 'p-mgr', name: 'Manager', hierarchy_rank: 70, is_active: true } });
    await db.user.create({ data: { id: 'u-admin', email: 'admin@school.ph', username: 'admin', role_id: 'r-member', permission_id: 'p-admin' } });
    await db.userCompanyRole.create({ data: { user_id: 'u-admin', company_id: 'c1', role_id: 'r-member', permission_id: 'p-admin' } });
    await db.user.create({ data: { id: 'u-new', email: 'ana@gmail.com', username: 'ana', first_name: 'Ana', last_name: 'Reyes' } });
    await db.branch.create({ data: { id: 'b1', name: 'Main campus', company_id: 'c1' } });
    await db.binderClass.create({ data: { id: 'cls', company_id: 'c1', name: 'Grade 2 Maple', created_by_id: 'u-admin' } });
    await db.site.create({ data: { id: 's1', code: 'olpmc', name: 'OLPMC staff', company_id: 'c1', created_by_id: 'u-admin' } });
    await db.joinRequest.create({ data: { id: 'jr-1', company_id: 'c1', site_id: 's1', user_id: 'u-new', group_id: 'g-binder' } });
    await db.joinRequest.create({ data: { id: 'jr-hr', company_id: 'c1', site_id: 's1', user_id: 'u-new', group_id: 'g-hr' } });
    await db.joinRequest.create({ data: { id: 'jr-c2', company_id: 'c2', user_id: 'u-new', group_id: 'g-binder' } });
    await db.joinRequest.create({ data: { id: 'jr-old', company_id: 'c1', user_id: 'u-new', group_id: 'g-binder', status: 'rejected' } });
});

describe('binderJoinRequests', () => {
    it('lists pending Binder requests of the active school', async () => {
        const list = await inSchool(() => st.listBinderJoinRequests(boss));
        expect(list).toEqual([expect.objectContaining({ id: 'jr-1', user_id: 'u-new', name: 'Ana Reyes', email: 'ana@gmail.com', site_name: 'OLPMC staff' })]);
    });

    it('rank below 90 is refused', async () => {
        await expect(inSchool(() => st.listBinderJoinRequests(as('u-teacher', 50)))).rejects.toThrow(/rank 90/);
        await expect(approve('jr-1', { kind: 'homeroom', class_id: 'cls' }, as('u-teacher', 50))).rejects.toThrow(/rank 90/);
        await expect(inSchool(() => st.rejectBinderJoinRequest(as('u-teacher', 50), 'jr-1'))).rejects.toThrow(/rank 90/);
        expect(rows('userCompanyRole').some((m) => m.user_id === 'u-new')).toBe(false);
    });
});

describe('approveBinderJoinRequest', () => {
    it('approve as homeroom grants the Binder role, joins the school, and creates the class assignment', async () => {
        expect(await approve('jr-1', { kind: 'homeroom', class_id: 'cls', starts_on: '2026-01-05' })).toBe(true);
        expect(rows('joinRequest').find((r) => r.id === 'jr-1')).toMatchObject({ status: 'approved', decided_by_id: 'u-admin' });
        expect(rows('user').find((u) => u.id === 'u-new')).toMatchObject({ role_id: 'r-member', permission_id: 'p-emp' });
        const m = rows('userCompanyRole').find((x) => x.user_id === 'u-new');
        expect(m).toMatchObject({ company_id: 'c1', role_id: 'r-member' });
        expect(rows('memberBranch')).toEqual([expect.objectContaining({ member_id: m.id, branch_id: 'b1' })]);
        expect(rows('binderStaffAssignment')).toEqual([expect.objectContaining({ user_id: 'u-new', class_id: 'cls', company_id: 'c1', created_by_id: 'u-admin' })]);
        // The start day has passed, so the teacher is on the class list now
        expect(rows('binderClassStaff')).toEqual([expect.objectContaining({ class_id: 'cls', user_id: 'u-new' })]);
        expect(mails).toEqual([expect.objectContaining({ to: 'ana@gmail.com' })]);
    });

    it('approve as guidance adds the counselor school role', async () => {
        await approve('jr-1', { kind: 'guidance' });
        expect(rows('binderStaffRole')).toEqual([expect.objectContaining({ user_id: 'u-new', role: 'counselor', company_id: 'c1', granted_by_id: 'u-admin' })]);
        expect(rows('binderStaffAssignment')).toEqual([]);
    });

    it('validates the choices like an invite', async () => {
        await expect(approve('jr-1', { kind: 'janitor' })).rejects.toThrow(/Role/);
        await expect(approve('jr-1', { kind: 'homeroom' })).rejects.toThrow('Pick the class');
        await expect(approve('jr-1', { kind: 'hr', starts_on: '2026-03-01', ends_on: '2026-02-01' })).rejects.toThrow('The end date is before the start date');
        expect(rows('joinRequest').find((r) => r.id === 'jr-1').status).toBe('pending');
    });

    it('approving twice fails', async () => {
        await approve('jr-1', { kind: 'hr' });
        await expect(approve('jr-1', { kind: 'hr' })).rejects.toThrow('This request was already decided');
        expect(mails).toHaveLength(1);
    });

    it("won't decide another school's or another app's request", async () => {
        await expect(approve('jr-c2', { kind: 'hr' })).rejects.toThrow('Request not found');
        await expect(approve('jr-hr', { kind: 'hr' })).rejects.toThrow('Request not found');
    });
});

describe('rejectBinderJoinRequest', () => {
    it('reject grants nothing', async () => {
        expect(await inSchool(() => st.rejectBinderJoinRequest(boss, 'jr-1'))).toBe(true);
        expect(rows('joinRequest').find((r) => r.id === 'jr-1')).toMatchObject({ status: 'rejected', decided_by_id: 'u-admin' });
        expect(rows('userCompanyRole').some((m) => m.user_id === 'u-new')).toBe(false);
        expect(rows('user').find((u) => u.id === 'u-new').role_id ?? null).toBeNull();
        expect(mails).toEqual([expect.objectContaining({ to: 'ana@gmail.com' })]);
        await expect(inSchool(() => st.rejectBinderJoinRequest(boss, 'jr-1'))).rejects.toThrow('This request was already decided');
    });
});

describe("admin's rows (database per app)", () => {
    it('approving asks admin to decide the request and grant the Binder role, in one step', async () => {
        await approve('jr-1', { kind: 'guidance' });
        expect(admin.asked).toEqual([['joinRequest.decide', { id: 'jr-1', status: 'approved', decided_by_id: 'u-admin', grant: { role_id: 'r-member', permission_id: 'p-emp', branch_ids: ['b1'] } }]]);
    });

    it("rejecting asks admin, and a request decided meanwhile is told, with nothing of the Binder's written", async () => {
        await inSchool(() => st.rejectBinderJoinRequest(boss, 'jr-1'));
        expect(admin.asked).toEqual([['joinRequest.decide', { id: 'jr-1', status: 'rejected', decided_by_id: 'u-admin' }]]);
        admin.failNext(new Error('This request was already decided'));
        await db.joinRequest.update({ where: { id: 'jr-1' }, data: { status: 'pending' } });
        await expect(approve('jr-1', { kind: 'guidance' })).rejects.toThrow(/already decided/);
        expect(rows('binderStaffRole')).toEqual([]);
    });
});
