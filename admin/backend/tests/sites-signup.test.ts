// Signing in and up through a school's site (?site=): a new person gets an account and a request to join, never a role
// or the membership; a member signs in as before; everyone without a site link is unaffected
import { beforeEach, describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
const notified: any[] = [];
vi.mock('../src/platform/lib/prisma.js', () => ({ default: db }));
vi.mock('../src/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('../src/platform/lib/notification.js', async (orig) => ({
    ...(await orig<any>()),
    sendNotification: vi.fn(async (n: any) => { notified.push(n); }),
}));
// The leaked-password lookup goes to the network; the rest of the password rules stay.
vi.mock('../src/platform/core/auth/security.js', async (orig) => {
    const real = await orig<any>();
    return { ...real, assertPasswordAllowed: vi.fn(async (p: string) => { if (p.length < 8) throw new Error('too short'); }) };
});
// The provider's answer for a Google sign-in (normally checked with Google)
vi.mock('../src/platform/lib/oauth-verify.js', () => ({
    verifyProviderToken: vi.fn(async (_p: string, token: string) => ({ provider_id: `g-${token}`, email: `${token}@gmail.com`, email_verified: true, first_name: 'G', last_name: 'User' })),
}));
const { default: resolvers } = await import('../src/graphql/resolvers.js');
const { sitesResolvers } = await import('../src/modules/sites/index.js');
const R: any = resolvers;

const ctx = (user?: any) => ({ user, req: { ip: '10.0.0.9', headers: {}, socket: {} }, res: { cookie: vi.fn(), clearCookie: vi.fn() } });
const PASSWORD = 'correct horse 42';
const signUp = (over: Record<string, unknown> = {}) => R.Mutation.register(null, {
    email: 'new@stmarys.edu', password: PASSWORD, username: 'newteacher', first_name: 'Nina', last_name: 'Cruz',
    group_ids: ['g-binder'], site_code: 'stmarys', ...over,
}, ctx());
const logIn = (identifier: string, over: Record<string, unknown> = {}) => R.Mutation.login(null, { identifier, password: PASSWORD, group_id: 'g-binder', site_code: 'stmarys', ...over }, ctx());
const user = (email: string) => db._rows('user').find((u: any) => u.email === email) as any;
const status = (u: any, site_code: string | null = 'stmarys') => sitesResolvers.Query.myJoinStatus(null, { site_code }, ctx({ id: u.id }));

beforeEach(async () => {
    db._reset();
    notified.length = 0;
    await db.company.create({ data: { id: 'c1', name: "St. Mary's School" } });
    for (const [id, name, domain, selectable] of [['g-binder', 'Binder', 'binder', false], ['g-hr', 'HR', 'hr', true], ['g-pos', 'POS', 'pos', true]] as const) {
        await db.securityGroup.create({ data: { id, name, domain, is_active: true, is_selectable: selectable } });
    }
    await db.securityPermission.create({ data: { id: 'p-emp', name: 'Employee', hierarchy_rank: 10, is_active: true } });
    await db.securityPermission.create({ data: { id: 'p-admin', name: 'Administrator', hierarchy_rank: 90, is_active: true } });
    await db.securityRole.create({ data: { id: 'r-binder', name: 'Member', group_id: 'g-binder', is_active: true, is_default: true, permission_id: 'p-emp' } });
    await db.securityRole.create({ data: { id: 'r-hr', name: 'Member', group_id: 'g-hr', is_active: true, is_default: true, permission_id: 'p-emp' } });
    await db.site.create({ data: { id: 's1', code: 'stmarys', name: "St. Mary's", company_id: 'c1' } });
    for (const g of ['g-binder', 'g-hr']) await db.siteApp.create({ data: { site_id: 's1', group_id: g } });
    const hash = await bcrypt.hash(PASSWORD, 4);
    // The principal approves; the teacher is already staff; the stranger has an account but nothing at the school.
    await db.user.create({ data: { id: 'u-principal', email: 'principal@stmarys.edu', username: 'principal', password: hash, role_id: 'r-binder', permission_id: 'p-admin' } });
    await db.userCompanyRole.create({ data: { user_id: 'u-principal', company_id: 'c1', role_id: 'r-binder', permission_id: 'p-admin' } });
    await db.user.create({ data: { id: 'u-teacher', email: 'teacher@stmarys.edu', username: 'teacher', password: hash, role_id: 'r-binder', permission_id: 'p-emp' } });
    await db.userCompanyRole.create({ data: { user_id: 'u-teacher', company_id: 'c1', role_id: 'r-binder', permission_id: 'p-emp' } });
    await db.user.create({ data: { id: 'u-stranger', email: 'stranger@gmail.com', username: 'stranger', password: hash } });
});

describe('sign-up through a site', () => {
    it('creates the account with no role, no membership and one pending request', async () => {
        const { token } = await signUp();
        expect(token).toBeTruthy();
        const u = user('new@stmarys.edu');
        expect(u.role_id ?? null).toBeNull();
        expect(db._rows('userCompanyRole').filter((m: any) => m.user_id === u.id)).toEqual([]);
        expect(db._rows('userGroupRole')).toEqual([]);
        expect(db._rows('joinRequest')).toEqual([expect.objectContaining({ user_id: u.id, company_id: 'c1', site_id: 's1', group_id: 'g-binder', status: 'pending' })]);
        // The school's approvers hear about it, on the page where they approve Binder staff
        expect(notified).toEqual([expect.objectContaining({ scope: 'self', target_user_id: 'u-principal', url: '/binder/staff' })]);
    });

    it('asks for every picked app of the site', async () => {
        await signUp({ group_ids: ['g-binder', 'g-hr'] });
        expect(db._rows('joinRequest').map((r: any) => r.group_id).sort()).toEqual(['g-binder', 'g-hr']);
    });

    it("refuses an app the site doesn't offer, or an inactive site, and leaves no account", async () => {
        await expect(signUp({ group_ids: ['g-pos'] })).rejects.toThrow(/not offered by this school/);
        await expect(signUp({ group_ids: [] })).rejects.toThrow(/Pick the app/);
        await db.site.update({ where: { id: 's1' }, data: { is_active: false } });
        await expect(signUp()).rejects.toThrow(/sign-in link isn't active/);
        expect(user('new@stmarys.edu')).toBeUndefined();
        expect(db._rows('joinRequest')).toEqual([]);
    });

    it('is refused when self-service sign-up is off', async () => {
        await db.authPolicy.create({ data: { id: 'singleton', allow_signup: false } });
        await expect(signUp()).rejects.toThrow(/signup is disabled/i);
        expect(user('new@stmarys.edu')).toBeUndefined();
    });

    it('is unchanged without a site link', async () => {
        await signUp({ site_code: null, group_ids: ['g-hr'] });
        expect(user('new@stmarys.edu')).toMatchObject({ role_id: 'r-hr' });
        expect(db._rows('joinRequest')).toEqual([]);
    });
});

describe('sign-in through a site', () => {
    it('never grants a role to a non-member', async () => {
        const { token } = await logIn('stranger@gmail.com');
        expect(token).toBeTruthy();
        expect(user('stranger@gmail.com').role_id ?? null).toBeNull();
        expect(db._rows('userGroupRole')).toEqual([]);
        expect(db._rows('userCompanyRole').filter((m: any) => m.user_id === 'u-stranger')).toEqual([]);
        expect(db._rows('joinRequest')).toEqual([]);
    });

    it('signs a member into the app as today', async () => {
        const { token, user: u } = await logIn('teacher@stmarys.edu');
        expect(token).toBeTruthy();
        expect(u.role_id).toBe('r-binder');
    });

    it("refuses a forged app for the site, and an inactive site's link", async () => {
        await expect(logIn('teacher@stmarys.edu', { group_id: 'g-pos' })).rejects.toThrow(/not offered by this school/);
        await db.site.update({ where: { id: 's1' }, data: { is_active: false } });
        await expect(logIn('teacher@stmarys.edu')).rejects.toThrow(/sign-in link isn't active/);
    });
});

describe('Google, Facebook or GitHub through a site', () => {
    const viaGoogle = (token: string, over: Record<string, unknown> = {}) => R.Mutation.loginWithProvider(null, { provider: 'google', access_token: token, group_ids: ['g-binder'], site_code: 'stmarys', ...over }, ctx());

    it('makes a new account a pending request, with no role', async () => {
        const { token } = await viaGoogle('newbie');
        expect(token).toBeTruthy();
        const u = user('newbie@gmail.com');
        expect(u.role_id ?? null).toBeNull();
        expect(db._rows('joinRequest')).toEqual([expect.objectContaining({ user_id: u.id, group_id: 'g-binder', status: 'pending' })]);
    });

    it("signs an existing non-member in without a role or a request, unless they're signing up", async () => {
        await db.oAuthAccount.create({ data: { user_id: 'u-stranger', provider: 'google', provider_id: 'g-stranger', access_token: 'x' } });
        await viaGoogle('stranger');
        expect(user('stranger@gmail.com').role_id ?? null).toBeNull();
        expect(db._rows('joinRequest')).toEqual([]);
        await viaGoogle('stranger', { signup: true });
        expect(user('stranger@gmail.com').role_id ?? null).toBeNull();
        expect(db._rows('joinRequest')).toEqual([expect.objectContaining({ user_id: 'u-stranger', status: 'pending' })]);
    });
});

describe('asking to join and the join status', () => {
    it('requestToJoin creates one pending request; asking again keeps one', async () => {
        const me = ctx({ id: 'u-stranger' });
        const first = await sitesResolvers.Mutation.requestToJoin(null, { site_code: 'stmarys', group_id: 'g-hr' }, me);
        await sitesResolvers.Mutation.requestToJoin(null, { site_code: 'stmarys', group_id: 'g-hr' }, me);
        expect(first).toMatchObject({ school: "St. Mary's School", status: 'pending', app_name: 'HR' });
        expect(db._rows('joinRequest')).toHaveLength(1);
        expect(notified).toEqual([expect.objectContaining({ target_user_id: 'u-principal', url: '/mcp/member' })]);
        await expect(sitesResolvers.Mutation.requestToJoin(null, { site_code: 'stmarys', group_id: 'g-pos' }, me)).rejects.toThrow(/not offered by this school/);
        await expect(sitesResolvers.Mutation.requestToJoin(null, { site_code: 'stmarys', group_id: 'g-hr' }, ctx())).rejects.toThrow(/Not authenticated/);
    });

    it('reports member, pending, rejected and none', async () => {
        expect(await status({ id: 'u-teacher' })).toMatchObject({ status: 'member', app_name: 'Binder' });
        expect(await status({ id: 'u-stranger' })).toMatchObject({ status: 'none', school: "St. Mary's School" });
        expect((await status({ id: 'u-stranger' }))!.apps.map((a: any) => a.name)).toEqual(['Binder', 'HR']);
        await db.joinRequest.create({ data: { id: 'jr1', company_id: 'c1', site_id: 's1', user_id: 'u-stranger', group_id: 'g-binder', status: 'rejected' } });
        expect(await status({ id: 'u-stranger' })).toMatchObject({ status: 'rejected', app_name: 'Binder' });
        await db.joinRequest.create({ data: { id: 'jr2', company_id: 'c1', site_id: 's1', user_id: 'u-stranger', group_id: 'g-binder', status: 'pending', created_at: new Date(Date.now() + 1000) } });
        expect(await status({ id: 'u-stranger' })).toMatchObject({ status: 'pending', app_name: 'Binder' });
        expect(await status({ id: 'u-stranger' }, 'nope')).toBeNull();
    });

    it("without a code, finds a role-less person's pending request, and is null for anyone with a role", async () => {
        expect(await status({ id: 'u-stranger' }, null)).toBeNull();
        await db.joinRequest.create({ data: { company_id: 'c1', site_id: 's1', user_id: 'u-stranger', group_id: 'g-binder' } });
        expect(await status({ id: 'u-stranger' }, null)).toMatchObject({ status: 'pending', school: "St. Mary's School", app_name: 'Binder' });
        expect(await status({ id: 'u-teacher' }, null)).toBeNull();
    });
});
