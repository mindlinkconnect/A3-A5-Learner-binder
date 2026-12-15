import { beforeEach, expect, it, vi } from 'vitest';

let invite: any;
const APPS: Record<string, any> = {
    'member-role': { group_id: 'app', group: { is_selectable: false, is_active: true } },
    cashier: { group_id: 'pos', group: { is_selectable: true, is_active: true } },
    'super-admin': { group_id: 'admin', group: { is_selectable: false, is_active: true } },
};
const joined: any[] = [];
const sent: any[] = [];
const removed: string[] = [];
const teamsAdded: any[] = [];
const created: any[] = [];
let hasAccount = true;
vi.mock('../src/platform/lib/prisma.js', () => {
    const tx = {
        companyInvite: {
            // Mirrors the DB: the conditional bump only lands while use_count still matches.
            updateMany: vi.fn(async ({ where }: any) => (where.use_count !== undefined && where.use_count === invite?.use_count ? (invite.use_count++, { count: 1 }) : { count: 0 })),
        },
        userCompanyRole: { upsert: vi.fn(async (a: any) => (joined.push(a.create), { id: 'm-new' })) },
        user: { create: vi.fn(async ({ data }: any) => (created.push(data), { id: 'u-new' })) },
        branch: { findMany: vi.fn(async ({ where }: any) => where.id.in.filter((id: string) => id === 'b1').map((id: string) => ({ id }))) },
        memberBranch: { createMany: vi.fn(async ({ data }: any) => teamsAdded.push(...data)) },
    };
    return {
        default: {
            ...tx,
            companyInvite: {
                ...tx.companyInvite,
                findUnique: vi.fn(async () => invite),
                create: vi.fn(async ({ data }: any) => (invite = { id: 'i1', use_count: 0, is_active: true, ...data })),
                update: vi.fn(async ({ data }: any) => Object.assign(invite, data)),
            },
            company: { findFirst: vi.fn(async () => ({ id: 'c1', name: 'ESCOBARS', kind: 'company', created_by_id: 'owner' })) },
            // The inviter's own role and rank (their company row has none), or the invitee by email.
            user: {
                ...tx.user,
                findUnique: vi.fn(async ({ where }: any) => (where.id ? { role_id: 'owner-role', permission_id: 'p-admin', permission: { hierarchy_rank: where.id === 'weak' ? 50 : 90 } } : hasAccount ? { id: 'u2', email: 'new@x.io' } : null)),
            },
            // Owner + Administrator invites as Member, whose one permission is Contributor.
            securityPermissionRole: { findUnique: vi.fn(async () => ({ invite_role_ids: ['member-role'] })) },
            securityRole: {
                // The inviter's list (active roles), else the apps of the roles being set as "invites as".
                findMany: vi.fn(async ({ where }: any) => where.is_active
                    ? [{ id: 'member-role', name: 'Member', permissions: [{ permission: { id: 'p-contrib', name: 'Contributor', hierarchy_rank: 50 } }] }]
                    : where.id.in.map((id: string) => APPS[id]).filter(Boolean)),
                findUnique: vi.fn(async () => ({ group_id: 'app' })),
            },
            branch: { findMany: vi.fn(async () => [{ id: 'b1', name: 'Inventory' }, { id: 'b2', name: 'Kitchen' }]) },
            userCompanyRole: {
                ...tx.userCompanyRole,
                findUnique: vi.fn(async ({ where }: any) => ({ admin: { id: 'm' }, weak: { id: 'mw' }, owner: { id: 'mo' }, u3: { id: 'm3', user: { email: 'u3@x.io' } } } as any)[where.user_id_company_id.user_id] ?? null),
                delete: vi.fn(async ({ where }: any) => removed.push(where.id)),
            },
            $transaction: vi.fn(async (fn: any) => fn(tx)),
        },
    };
});
vi.mock('../src/platform/core/events/bus.js', () => ({ eventBus: { publish: vi.fn() } }));
vi.mock('../src/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn() }));
vi.mock('../src/platform/config/index.js', () => ({ config: { corsOrigin: ['http://app.test'] } }));
vi.mock('../src/platform/core/providers/registry.js', () => ({ resolveDriver: async () => ({ send: async (m: any) => sent.push(m) }) }));

const bcrypt = (await import('bcryptjs')).default;
const { inviteMember, acceptMemberInvite, memberInvitePreview, removeMember, assertInviteRoles } = await import('../src/modules/org/service.js');
const admin = { id: 'admin' };
beforeEach(() => { joined.length = 0; sent.length = 0; teamsAdded.length = 0; });

it('adds nobody until the emailed link is clicked, then only once, with the role, permission and teams picked', async () => {
    await inviteMember(admin, 'c1', 'new@x.io', 'member-role', 'p-contrib', ['b1', 'b1']);
    expect(joined).toEqual([]);
    expect(invite).toMatchObject({ email: 'new@x.io', max_uses: 1, role_id: 'member-role', permission_id: 'p-contrib', branch_ids: ['b1'] });
    expect(invite.expires_at.getTime() - Date.now()).toBeGreaterThan(8 * 3600_000 - 5000);
    expect(sent[0].to).toBe('new@x.io');
    expect(sent[0].html).toContain(`http://app.test/invite?code=${invite.code}`);

    expect(await acceptMemberInvite(invite.code)).toBe('ESCOBARS');
    expect(joined).toEqual([{ user_id: 'u2', company_id: 'c1', role_id: 'member-role', permission_id: 'p-contrib' }]);
    expect(teamsAdded).toEqual([{ member_id: 'm-new', branch_id: 'b1' }]);
    await expect(acceptMemberInvite(invite.code)).rejects.toThrow(/invalid, used or expired/);
});

it("invites only as the inviter's invite role, with one of its permissions and this company's teams, at rank 90+", async () => {
    await expect(inviteMember(admin, 'c1', 'new@x.io', 'owner-role', 'p-admin', ['b1'])).rejects.toThrow(/Pick a role/);
    await expect(inviteMember(admin, 'c1', 'new@x.io', 'member-role', 'p-admin', ['b1'])).rejects.toThrow(/Pick a role/);
    await expect(inviteMember(admin, 'c1', 'new@x.io', 'member-role', 'p-contrib', [])).rejects.toThrow(/teams/);
    await expect(inviteMember(admin, 'c1', 'new@x.io', 'member-role', 'p-contrib', ['elsewhere'])).rejects.toThrow(/teams/);
    await expect(inviteMember({ id: 'weak' }, 'c1', 'new@x.io', 'member-role', 'p-contrib', ['b1'])).rejects.toThrow(/rank 90/);
    expect(sent).toEqual([]);
});

it('invites an email with no account; opening the link creates it, verified, and joins', async () => {
    hasAccount = false;
    await expect(inviteMember(admin, 'c1', 'not-an-email', 'member-role', 'p-contrib', ['b1'])).rejects.toThrow(/valid email/);
    await inviteMember(admin, 'c1', ' new@x.io ', 'member-role', 'p-contrib', ['b1']);
    expect(sent[0].to).toBe('new@x.io');
    expect(await memberInvitePreview(invite.code)).toEqual({ company_name: 'ESCOBARS', email: 'new@x.io', has_account: false });
    // Bad details don't use up the link.
    await expect(acceptMemberInvite(invite.code)).rejects.toThrow(/name/);
    await expect(acceptMemberInvite(invite.code, { first_name: 'Ana', last_name: 'Cruz', password: '123' })).rejects.toThrow(/6 characters/);
    expect(await acceptMemberInvite(invite.code, { first_name: ' Ana ', last_name: 'Cruz', password: 'secret1' })).toBe('ESCOBARS');
    expect(created).toEqual([expect.objectContaining({ email: 'new@x.io', username: 'new', first_name: 'Ana', last_name: 'Cruz', email_verified: true })]);
    expect(await bcrypt.compare('secret1', created[0].password)).toBe(true);
    expect(joined).toEqual([{ user_id: 'u-new', company_id: 'c1', role_id: 'member-role', permission_id: 'p-contrib' }]);
    hasAccount = true;
});

it('rejects an expired or non-email invite', async () => {
    invite = { id: 'i2', code: 'X', email: 'new@x.io', is_active: true, use_count: 0, max_uses: 1, expires_at: new Date(Date.now() - 1) };
    await expect(acceptMemberInvite('X')).rejects.toThrow(/expired/);
    invite = { ...invite, email: null, expires_at: new Date(Date.now() + 1000) };
    await expect(acceptMemberInvite('X')).rejects.toThrow(/expired/);
    expect(joined).toEqual([]);
});

it('removes a member, but never yourself or the owner', async () => {
    await expect(removeMember(admin, 'c1', 'admin')).rejects.toThrow(/yourself/);
    await expect(removeMember(admin, 'c1', 'owner')).rejects.toThrow(/owner/);
    await expect(removeMember(admin, 'c1', 'nobody')).rejects.toThrow(/Not a member/);
    expect(removed).toEqual([]);
    expect(await removeMember(admin, 'c1', 'u3')).toBe(true);
    expect(removed).toEqual(['m3']);
});
it("invites as roles from the inviter's own app or a public one, never a hidden app like Admin", async () => {
    await expect(assertInviteRoles('owner-role', ['member-role', 'cashier'])).resolves.toBeUndefined();
    await expect(assertInviteRoles('owner-role', ['cashier', 'super-admin'])).rejects.toThrow(/sign up/);
    await expect(assertInviteRoles('owner-role', ['owner-role'])).rejects.toThrow(/sign up/);
});
