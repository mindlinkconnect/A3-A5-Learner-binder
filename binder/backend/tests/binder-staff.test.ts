// Staff & roles: the rules that decide who gets restricted access (SECURITY-PHASES S1.4, S2.3, S2.6, S3.5).
// Administrators only, with a fresh password re-check; nobody grants or reviews their own access; restricted roles need
// 2-step sign-in; invitation links are stored hashed and work once; the audit log is for the lead, the DPO and admins.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';
import { fakeAdmin } from './helpers/admin.js';

// ---- a small in-memory database: equality, null, in, not, gt/gte/lt/lte, OR/AND; relation filters are not modelled
type Row = Record<string, any>;
let store: Record<string, Row[]> = {};
const cmp = (a: any, b: any) => +new Date(a) - +new Date(b);
function matches(row: Row, where: any): boolean {
    return Object.entries(where ?? {}).every(([k, v]: [string, any]) => {
        if (k === 'OR') return v.some((w: any) => matches(row, w));
        if (k === 'AND') return v.every((w: any) => matches(row, w));
        if (v === null) return row[k] == null;
        if (v instanceof Date) return row[k] != null && cmp(row[k], v) === 0;
        if (typeof v !== 'object') return row[k] === v;
        if ('in' in v) return v.in.includes(row[k]);
        if ('not' in v) return v.not === null ? row[k] != null : row[k] !== v.not;
        if (['gt', 'gte', 'lt', 'lte'].some((o) => o in v)) return row[k] != null && (!('gt' in v) || cmp(row[k], v.gt) > 0) && (!('gte' in v) || cmp(row[k], v.gte) >= 0) && (!('lt' in v) || cmp(row[k], v.lt) < 0) && (!('lte' in v) || cmp(row[k], v.lte) <= 0);
        if ('startsWith' in v) return String(row[k] ?? '').startsWith(v.startsWith);
        if (!(k in row) && Object.keys(v).every((f) => f in row)) return matches(row, v);  // compound unique keys
        return true;
    });
}
const table = (name: string) => {
    const rows = () => (store[name] ??= []);
    const one = async ({ where }: any) => rows().find((r) => matches(r, where)) ?? null;
    return {
        findFirst: one, findUnique: one,
        findUniqueOrThrow: async (a: any) => { const r = await one(a); if (!r) throw new Error(`${name} not found`); return r; },
        findMany: async ({ where }: any = {}) => rows().filter((r) => matches(r, where)),
        count: async ({ where }: any = {}) => rows().filter((r) => matches(r, where)).length,
        create: async ({ data }: any) => { const r = { id: crypto.randomUUID(), created_at: new Date(), ...data }; rows().push(r); return r; },
        update: async ({ where, data }: any) => { const r = rows().find((x) => matches(x, where)); if (!r) throw new Error(`${name} not found`); return Object.assign(r, data); },
        updateMany: async ({ where, data }: any) => { const hit = rows().filter((r) => matches(r, where)); hit.forEach((r) => Object.assign(r, data)); return { count: hit.length }; },
        upsert: async ({ where, create, update }: any) => { const r = rows().find((x) => matches(x, where)); if (r) return Object.assign(r, update); const n = { id: crypto.randomUUID(), ...create }; rows().push(n); return n; },
        deleteMany: async ({ where }: any = {}) => { const before = rows().length; store[name] = rows().filter((r) => !matches(r, where)); return { count: before - store[name].length }; },
    };
};
const db: any = new Proxy({}, { get: (t: any, k: string) => (k === '$transaction' ? (fn: any) => fn(db) : (t[k] ??= table(k))) });
const owner = fakeAdmin(db);
vi.mock('@tracker/platform/core/requests/index.js', async (load) => ({ ...(await load<any>()), askOwner: (...a: [string, string, any]) => owner.askOwner(...a) }));
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: db }));
vi.mock('@tracker/platform/config/index.js', async (load) => { const real: any = await load(); real.config.corsOrigin = ['https://binder.test']; return real; });
const audits: { action: string; label: string }[] = [];
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async (a: any) => { audits.push({ action: a.action, label: a.target_label }); }) }));
const mailed: string[] = [];
const mail = vi.fn(async (_to: string, _subject: string, html: string) => { mailed.push(html); });
vi.mock('../src/modules/binder/family.js', async (load) => ({ ...(await load<any>()), mail: (...a: [string, string, string]) => mail(...a), auditIn: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/notification.js', async (load) => ({ ...(await load<any>()), sendNotification: vi.fn(async () => {}) }));

const sg = await import('../src/modules/binder/safeguarding.js');
const st = await import('../src/modules/binder/staff.js');
const { runWithOrgContext } = await import('@tracker/platform/core/org/context.js');
const { STEP_UP_REQUIRED } = await import('@tracker/platform/core/auth/security.js');

const person = (id: string, rank: number, two_fa_enabled = true, extra: Row = {}) => ({ id, first_name: id, last_name: 'Cruz', email: `${id}@school.ph`, permission: { hierarchy_rank: rank }, two_fa_enabled, is_active: 1, role_id: 'member', ...extra });
const admin = person('admin', 90), admin2 = person('admin2', 90), teacher = person('teacher', 50, false), dpo = person('dpo', 50), outsider = person('outsider', 10);
const as = (user: Row, session = 'fresh') => ({ user, sessionId: session, req: {}, res: {} }) as any;
const inSchool = <T>(fn: () => Promise<T>) => runWithOrgContext({ companyId: 'c1', branchId: null, userId: null }, fn);
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

beforeEach(() => {
    audits.length = 0; mailed.length = 0; mail.mockClear(); owner.asked.length = 0;
    store = {
        user: [admin, admin2, teacher, dpo, outsider],
        userCompanyRole: [admin, admin2, teacher, dpo].map((u) => ({ id: `m-${u.id}`, company_id: 'c1', user_id: u.id, user: u })),
        company: [{ id: 'c1', name: 'OLPMC', settings: {} }],
        securityLogin: [{ id: 'fresh', stepped_up_at: new Date(), revoked_at: null }, { id: 'stale', stepped_up_at: null, revoked_at: null }],
        binderStaffRole: [
            { id: 'role-dpo', company_id: 'c1', user_id: 'dpo', role: 'dpo', revoked_at: null, starts_on: null, ends_on: null },
            { id: 'role-lead', company_id: 'c1', user_id: 'admin', role: 'safeguarding_lead', revoked_at: null, starts_on: null, ends_on: null },
        ],
        securityGroup: [{ id: 'g-binder', domain: 'binder' }],
        securityRole: [{ id: 'member', name: 'Member', company_id: null, group_id: 'g-binder' }],
        securityPermission: [{ id: 'emp', name: 'Employee', company_id: null, is_active: true }],
        binderClass: [{ id: 'cls', company_id: 'c1', name: 'Grade 2 Maple', is_active: true }],
    };
});

describe('the 2-step rule for restricted roles', () => {
    it("is admin's company setting: asked of admin, after the re-check, and audited", async () => {
        await expect(inSchool(() => st.setRoleTwoFaRule(as(admin, 'stale'), false))).rejects.toThrow();
        expect(owner.asked).toEqual([]);
        await inSchool(() => st.setRoleTwoFaRule(as(admin), false));
        expect(owner.asked).toEqual([['company.setSettings', { company_id: 'c1', settings: { binder_role_2fa: false } }]]);
        expect(store.company[0].settings).toEqual({ binder_role_2fa: false });
        expect(audits.at(-1)?.label).toMatch(/2-step sign-in: off/);
    });
});

describe('granting school roles (S2.3)', () => {
    it('is for administrators, after a fresh password re-check', async () => {
        await expect(inSchool(() => sg.grantStaffRole(as(teacher), { user_id: 'dpo', role: 'curriculum_lead' }))).rejects.toThrow(/Permission denied/);
        await expect(inSchool(() => sg.grantStaffRole(as(admin, 'stale'), { user_id: 'teacher', role: 'curriculum_lead' }))).rejects.toThrow(STEP_UP_REQUIRED);
    });
    it('never to yourself, never to someone outside the school, never twice', async () => {
        await expect(inSchool(() => sg.grantStaffRole(as(admin), { user_id: 'admin', role: 'counselor' }))).rejects.toThrow(/to yourself/);
        await expect(inSchool(() => sg.grantStaffRole(as(admin), { user_id: 'outsider', role: 'curriculum_lead' }))).rejects.toThrow(/member of this company/);
        await expect(inSchool(() => sg.grantStaffRole(as(admin), { user_id: 'dpo', role: 'dpo' }))).rejects.toThrow(/already have this role/);
    });
    it('a restricted role needs 2-step sign-in first; others are saved and audited', async () => {
        await expect(inSchool(() => sg.grantStaffRole(as(admin), { user_id: 'teacher', role: 'counselor' }))).rejects.toThrow(/2-step sign-in/);
        await inSchool(() => sg.grantStaffRole(as(admin), { user_id: 'teacher', role: 'curriculum_lead' }));
        expect(store.binderStaffRole.find((r) => r.user_id === 'teacher')).toMatchObject({ role: 'curriculum_lead', granted_by_id: 'admin' });
        expect(audits).toContainEqual({ action: 'role_grant', label: 'curriculum_lead to teacher Cruz' });
    });
    it('revoking also needs the re-check, and is audited', async () => {
        await expect(inSchool(() => sg.revokeStaffRole(as(admin2, 'stale'), 'role-dpo'))).rejects.toThrow(STEP_UP_REQUIRED);
        await inSchool(() => sg.revokeStaffRole(as(admin2), 'role-dpo'));
        expect(store.binderStaffRole.find((r) => r.id === 'role-dpo')).toMatchObject({ revoked_by_id: 'admin2' });
        expect(audits).toContainEqual({ action: 'role_revoke', label: 'dpo from dpo Cruz' });
    });
});

describe('access reviews (S2.6)', () => {
    it('someone else reviews your own access', async () => {
        await expect(inSchool(() => st.reviewRole(as(admin), 'role-lead', true))).rejects.toThrow(/Someone else reviews your own access/);
        await inSchool(() => st.reviewRole(as(admin2), 'role-lead', true));
        expect(store.binderStaffRole.find((r) => r.id === 'role-lead')).toMatchObject({ reviewed_by_id: 'admin2', revoked_at: null });
    });
});

describe('staff invitations (#82)', () => {
    const invite = (input: Row, who = admin) => inSchool(() => st.inviteStaff(as(who), { name: 'Rosa Diaz', email: 'outsider@school.ph', kind: 'guidance', ...input }));
    const codeIn = (html: string) => /code=([\w-]+)/.exec(html)![1];
    it('checks who invites and what for', async () => {
        await expect(invite({}, teacher)).rejects.toThrow(/Permission denied/);
        await expect(invite({ email: 'not-an-email' })).rejects.toThrow(/not valid/);
        await expect(invite({ kind: 'homeroom' })).rejects.toThrow(/Pick the class/);
        await expect(invite({ starts_on: '2026-12-10', ends_on: '2026-12-01' })).rejects.toThrow(/before the start date/);
        await expect(invite({ email: 'teacher@school.ph' })).rejects.toThrow(/already staff here/);
    });
    it('stores only a hash of the emailed link, and a new invite cancels the last one', async () => {
        await invite({});
        const first = codeIn(mailed[0]);
        expect(store.binderStaffInvite[0].code_hash).toBe(sha256(first));
        expect(JSON.stringify(store.binderStaffInvite)).not.toContain(first);
        await invite({});
        expect(+store.binderStaffInvite[0].expires_at).toBeLessThanOrEqual(Date.now());
        await expect(st.staffInvitePreview(first)).rejects.toThrow(/expired or was already used/);
        expect((await st.staffInvitePreview(codeIn(mailed[1]))).kind).toBe('guidance');
    });
    it('an invitation that could not be emailed is cancelled', async () => {
        mail.mockRejectedValueOnce(new Error('mail server down'));
        await expect(invite({})).rejects.toThrow(/Could not send the invitation email/);
        expect(+store.binderStaffInvite[0].expires_at).toBeLessThanOrEqual(Date.now());
    });
    it('works once: joins the school with its role, which still has to meet the 2-step rule', async () => {
        await invite({});
        const code = codeIn(mailed[0]);
        await expect(st.acceptStaffInvite(code, {})).rejects.toThrow(/Agree to the terms/);
        await st.acceptStaffInvite(code, { agree: true });
        expect(store.userCompanyRole.some((m) => m.user_id === 'outsider' && m.company_id === 'c1')).toBe(true);
        expect(store.binderStaffRole.find((r) => r.user_id === 'outsider')).toMatchObject({ role: 'counselor', granted_by_id: 'admin' });
        await expect(st.acceptStaffInvite(code, { agree: true })).rejects.toThrow(/expired or was already used/);
    });
    it("can be used again when admin couldn't make the account", async () => {
        await invite({});
        const code = codeIn(mailed[0]);
        owner.failNext(new Error('admin is unreachable'));
        await expect(st.acceptStaffInvite(code, { agree: true })).rejects.toThrow(/unreachable/);
        expect(store.binderStaffInvite[0].used_at).toBeNull();
        expect(store.binderStaffRole.some((r) => r.user_id === 'outsider')).toBe(false);
        await st.acceptStaffInvite(code, { agree: true });
        expect(owner.asked.at(-1)).toEqual(['account.join', expect.objectContaining({ email: 'outsider@school.ph', company_id: 'c1', group_id: 'g-binder', role_id: 'member', permission_id: 'emp' })]);
        expect(store.binderStaffRole.find((r) => r.user_id === 'outsider')).toMatchObject({ role: 'counselor' });
    });
    it('an expired invitation is refused', async () => {
        await invite({});
        store.binderStaffInvite[0].expires_at = new Date(Date.now() - 1000);
        await expect(st.acceptStaffInvite(codeIn(mailed[0]), { agree: true })).rejects.toThrow(/expired or was already used/);
    });
});

describe('the audit log (S3.5)', () => {
    it('is for the safeguarding lead, the DPO and administrators', async () => {
        await expect(inSchool(() => st.binderAudit(as(teacher)))).rejects.toThrow(/audit log is for/);
        await expect(inSchool(() => st.binderAudit(as(dpo)))).resolves.toEqual([]);
        await expect(inSchool(() => st.binderAudit(as(admin2)))).resolves.toEqual([]);
    });
});
