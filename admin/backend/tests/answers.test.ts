// What admin does for the other apps, which can't write its tables (database per app: writes are requests to the owner).
import { beforeEach, expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
vi.mock('../src/platform/lib/prisma.js', () => ({ default: db }));
await import('../src/platform/config/index.js');
const { answers } = await import('../src/answers.js');

beforeEach(async () => {
    await db.payment.deleteMany({});
    await db.company.deleteMany({});
    await db.user.deleteMany({});
});

it('makes a system account once, and only on the system domain', async () => {
    const a = await answers['user.ensureSystem']({ email: 'ai_assistant@system.local', username: 'ai_assistant', first_name: 'AI', last_name: 'Assistant' });
    const b = await answers['user.ensureSystem']({ email: 'ai_assistant@system.local', username: 'ai_assistant', first_name: 'AI', last_name: 'Assistant' });
    expect(b).toEqual(a);
    expect(await db.user.count()).toBe(1);
    await db.user.create({ data: { email: 'boss@acme.com', username: 'boss', first_name: 'B', last_name: 'Oss' } });
    await expect(answers['user.ensureSystem']({ email: 'boss@acme.com', username: 'x', first_name: 'x', last_name: 'x' })).rejects.toThrow(/system\.local/);
});

it("makes a workspace's chat user by its key only, never matching a real account", async () => {
    const a = await answers['user.ensureExternal']({ external_key: 'c1:cust-7', name: 'Ann' });
    const b = await answers['user.ensureExternal']({ external_key: 'c1:cust-7', name: 'Ann B' });
    expect(b.id).toBe(a.id);
    expect((await db.user.findUnique({ where: { id: a.id } }))?.first_name).toBe('Ann B');
    expect((await db.user.findUnique({ where: { id: a.id } }))?.email).toMatch(/@users\.invalid$/);
    await expect(answers['user.ensureExternal']({ external_key: 'no-company', name: 'x' })).rejects.toThrow(/external_key/);
});

it('moves a workspace onto a plan, recording a purchase once', async () => {
    const owner = await db.user.create({ data: { email: 'o@acme.com', username: 'o', first_name: 'O', last_name: 'W' } });
    const c = await db.company.create({ data: { name: 'Acme', created_by_id: owner.id } });
    const payment = { user_id: owner.id, amount: 49, currency: 'USD', reference: 'cs_1', notes: 'Pro plan for Acme' };
    expect(await answers['workspace.setPlan']({ company_id: c.id, usage_plan_id: 'p1', stripe_subscription_id: 'sub_1', payment })).toEqual({ recorded: true });
    expect(await answers['workspace.setPlan']({ company_id: c.id, usage_plan_id: 'p1', stripe_subscription_id: 'sub_1', payment })).toEqual({ recorded: false });
    expect(await db.payment.count()).toBe(1);
    expect(await db.company.findUnique({ where: { id: c.id } })).toMatchObject({ usage_plan_id: 'p1', stripe_subscription_id: 'sub_1' });

    expect(await answers['workspace.endSubscription']({ stripe_subscription_id: 'sub_1' })).toBe(1);
    expect(await db.company.findUnique({ where: { id: c.id } })).toMatchObject({ usage_plan_id: null, stripe_subscription_id: null });
});

// The Binder (database per app, step 3): accounts, requests to join and the school's Binder settings are admin's rows.
const setUpBinder = async () => {
    await db.company.create({ data: { id: 'c1', name: 'School' } });
    await db.securityGroup.create({ data: { id: 'g-binder', name: 'Binder', domain: 'binder', is_active: true } });
    await db.securityGroup.create({ data: { id: 'g-family', name: 'Family', domain: 'family', is_active: true } });
    await db.securityPermission.create({ data: { id: 'p-t', name: 'Teacher', is_active: true } });
    await db.securityPermission.create({ data: { id: 'p-fam', name: 'Family', is_active: true } });
    await db.securityRole.create({ data: { id: 'r-member', name: 'Member', group_id: 'g-binder', is_active: true } });
    await db.securityRole.create({ data: { id: 'r-guardian', name: 'Guardian', group_id: 'g-family', is_active: true } });
    await db.securityPermissionRole.create({ data: { id: 'pr1', role_id: 'r-guardian', permission_id: 'p-fam' } });
    await db.branch.create({ data: { id: 'b1', name: 'Main', company_id: 'c1' } });
};
const member = { company_id: 'c1', group_id: 'g-binder', role_id: 'r-member', permission_id: 'p-t', branch_ids: ['b1'] };
const HASH = '$2b$10$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz12345';

it('makes a new account for an invite and joins it to the school, answering the rows it wrote', async () => {
    db._reset();
    await setUpBinder();
    const r = await answers['account.join']({ email: 'ana@school.io', fresh: { password: HASH, first_name: 'Ana', last_name: 'Cruz' }, ...member });
    const u = db._rows('user').find((x: any) => x.email === 'ana@school.io');
    expect(u).toMatchObject({ password: HASH, email_verified: true, role_id: 'r-member', permission_id: 'p-t' });
    expect(r).toMatchObject({ user_id: u.id, created: true, member_id: db._rows('userCompanyRole')[0].id });
    expect(r.member_branch_ids).toEqual(db._rows('memberBranch').map((m: any) => m.id));
    expect(r.member_branch_ids).toHaveLength(1);
    // The same email again links the account it made
    expect(await answers['account.join']({ email: 'ana@school.io', ...member })).toMatchObject({ user_id: u.id, created: false });
    expect(db._rows('user')).toHaveLength(1);
});

it("won't make an account without a hashed password, or join a role outside its app", async () => {
    db._reset();
    await setUpBinder();
    await expect(answers['account.join']({ email: 'x@school.io', ...member })).rejects.toThrow(/No account/);
    await expect(answers['account.join']({ email: 'x@school.io', fresh: { password: 'plain-text', first_name: 'X', last_name: 'Y' }, ...member })).rejects.toThrow(/hashed/);
    await expect(answers['account.join']({ email: 'x@school.io', fresh: { password: HASH, first_name: 'X', last_name: 'Y' }, ...member, role_id: 'r-guardian' })).rejects.toThrow(/role/);
    expect(db._rows('user')).toHaveLength(0);
});

it('decides a request to join once, granting the membership only when approved', async () => {
    db._reset();
    await setUpBinder();
    await db.user.create({ data: { id: 'u1', email: 'u1@x.io', username: 'u1' } });
    await db.user.create({ data: { id: 'u2', email: 'u2@x.io', username: 'u2' } });
    await db.joinRequest.create({ data: { id: 'j1', company_id: 'c1', group_id: 'g-binder', user_id: 'u1', status: 'pending' } });
    await db.joinRequest.create({ data: { id: 'j2', company_id: 'c1', group_id: 'g-binder', user_id: 'u2', status: 'pending' } });
    const r = await answers['joinRequest.decide']({ id: 'j1', status: 'approved', decided_by_id: 'admin1', grant: member });
    expect(r).toMatchObject({ user_id: 'u1', member_id: expect.any(String) });
    expect(db._rows('joinRequest').find((j: any) => j.id === 'j1')).toMatchObject({ status: 'approved', decided_by_id: 'admin1' });
    expect(db._rows('user').find((u: any) => u.id === 'u1')).toMatchObject({ role_id: 'r-member' });
    await expect(answers['joinRequest.decide']({ id: 'j1', status: 'rejected', decided_by_id: 'admin2' })).rejects.toThrow(/already decided/);

    expect(await answers['joinRequest.decide']({ id: 'j2', status: 'rejected', decided_by_id: 'admin1' })).toMatchObject({ user_id: 'u2', member_id: null });
    expect(db._rows('user').find((u: any) => u.id === 'u2').role_id ?? null).toBeNull();
    expect(db._rows('userCompanyRole')).toHaveLength(1);
});

it("changes only the school's Binder settings, keeping the rest", async () => {
    db._reset();
    await db.company.create({ data: { id: 'c1', name: 'School', settings: { theme: 'blue', binder_ai: false } } });
    await answers['company.setSettings']({ company_id: 'c1', settings: { binder_ai: true, binder_retention: { years: 7 } } });
    expect(db._rows('company')[0].settings).toEqual({ theme: 'blue', binder_ai: true, binder_retention: { years: 7 } });
    await expect(answers['company.setSettings']({ company_id: 'c1', settings: { theme: 'red' } })).rejects.toThrow(/theme/);
});

it("answers the family app's Guardian role, or says the family app isn't set up", async () => {
    db._reset();
    await expect(answers['family.guardianRole']({})).rejects.toThrow(/isn't set up/);
    await setUpBinder();
    expect(await answers['family.guardianRole']({})).toEqual({ role_id: 'r-guardian', group_id: 'g-family', permission_id: 'p-fam' });
});

// HR's LinkedIn connection (database per app, step 4): a row of admin's integrations, one per company, kept here.
it("keeps a company's LinkedIn connection for HR, and only that kind of integration", async () => {
    db._reset();
    const key = { kind: 'recruiting', provider: 'linkedin', tenant_id: 'c1' };
    expect(await answers['integration.find'](key)).toBeNull();
    await answers['integration.save']({ ...key, credentials: 'sealed-1', display_name: 'LinkedIn Recruiting' });
    await answers['integration.save']({ ...key, credentials: 'sealed-2', display_name: 'LinkedIn Recruiting' });
    await answers['integration.save']({ ...key, tenant_id: 'c2', credentials: 'other', display_name: 'LinkedIn Recruiting' });
    expect(db._rows('integrationProvider')).toHaveLength(2);
    expect(await answers['integration.find'](key)).toEqual({ credentials: 'sealed-2', is_active: true });
    await answers['integration.disable'](key);
    expect(await answers['integration.find'](key)).toEqual({ credentials: 'sealed-2', is_active: false });
    expect((await answers['integration.find']({ ...key, tenant_id: 'c2' }))?.is_active).toBe(true);
    await expect(answers['integration.find']({ ...key, kind: 'email', provider: 'smtp' })).rejects.toThrow(/integration/);
});

// The POS's manager approval (discounts.ts): admin keeps the passwords and the login lockout, the till only asks
it("checks a manager's password for another app, with the login lockout", async () => {
    const bcrypt = (await import('bcryptjs')).default;
    await db.securityLoginAttempt.deleteMany({}); await db.securityLoginLock.deleteMany({});
    const boss = await db.user.create({ data: { email: 'boss@acme.com', username: 'boss', first_name: 'B', last_name: 'Oss', password: await bcrypt.hash('right-one', 4) } });
    const ask = (login: string, password: string) => answers['password.check']({ login, password, via: 'pos-discount-approval', max_attempts: 2, lock_minutes: 15 });
    expect(await ask('boss', 'right-one')).toEqual({ user_id: boss.id });
    expect(await ask('boss@acme.com', 'right-one')).toEqual({ user_id: boss.id });
    await expect(ask('boss', 'wrong')).rejects.toMatchObject({ status: 400, message: 'Wrong login or password' });
    await expect(ask('nobody', 'wrong')).rejects.toMatchObject({ message: 'Wrong login or password' });
    await expect(ask('boss', 'wrong')).rejects.toMatchObject({ message: 'Wrong login or password' });
    // Two wrong ones locked it: even the right password is refused now
    await expect(ask('boss', 'right-one')).rejects.toMatchObject({ status: 400, message: /Too many wrong passwords/ });
    expect(await db.securityLoginAttempt.count({ where: { email: 'boss', ip_address: 'pos-discount-approval' } })).toBe(3);
    await expect(answers['password.check']({ login: '', password: 'x' })).rejects.toMatchObject({ status: 400 });
});
