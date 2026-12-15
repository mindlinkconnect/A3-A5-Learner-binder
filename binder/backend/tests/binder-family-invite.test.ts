// A guardian accepts the school's emailed invite (#102): the account and the school membership are admin's rows
// (database per app), asked of admin; the link to the child is the Binder's. The link works once.
import crypto from 'node:crypto';
import { beforeEach, expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';
import { fakeAdmin } from './helpers/admin.js';

const db = memoryPrisma();
const admin = fakeAdmin(db);
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: db }));
vi.mock('@tracker/platform/core/requests/index.js', async (load) => ({ ...(await load<any>()), askOwner: (...a: [string, string, any]) => admin.askOwner(...a) }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));

const fam = await import('../src/modules/binder/family.js');
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const rows = (m: string) => db._rows(m) as any[];
const accept = (code = 'the-code') => fam.acceptInvite(code, { agree: true, password: 'Maple-Leaf-Tree-42!', first_name: 'Mila', last_name: 'Bautista' });

beforeEach(async () => {
    db._reset();
    admin.asked.length = 0;
    await db.company.create({ data: { id: 'c1', name: 'OLPMC' } });
    await db.binderLearner.create({ data: { id: 'lia', company_id: 'c1', first_name: 'Lia', last_name: 'Bautista' } });
    await db.binderGuardian.create({ data: { id: 'g1', company_id: 'c1', learner_id: 'lia', name: 'Mila Bautista', email: 'mila@mail.ph', access: 'full' } });
    await db.binderGuardianInvite.create({ data: { id: 'inv', company_id: 'c1', guardian_id: 'g1', code_hash: sha256('the-code'), email: 'mila@mail.ph', expires_at: new Date(Date.now() + 86400000), invited_by_id: 'u-admin' } });
});

it('asks admin for the account and the Guardian role, links the child, and works once', async () => {
    expect(await accept()).toEqual({ created: true, email: 'mila@mail.ph' });
    const [op, input] = admin.asked.find(([o]) => o === 'account.join')!;
    expect(op).toBe('account.join');
    expect(input).toMatchObject({ email: 'mila@mail.ph', company_id: 'c1', group_id: 'g-family', role_id: 'r-guardian', permission_id: 'p-fam', branch_ids: [] });
    expect(input.fresh.password).toMatch(/^\$2[aby]\$/);
    const mila = rows('user').find((u) => u.email === 'mila@mail.ph');
    expect(rows('binderGuardian')[0].user_id).toBe(mila.id);
    await expect(accept()).rejects.toThrow(/expired or was already used/);
});

it("frees the link when admin couldn't make the account", async () => {
    admin.failNext(new Error('admin is unreachable'), 'account.join');
    await expect(accept()).rejects.toThrow(/unreachable/);
    expect(rows('binderGuardianInvite')[0].used_at).toBeNull();
    expect(rows('binderGuardian')[0].user_id ?? null).toBeNull();
    await expect(accept()).resolves.toMatchObject({ created: true });
});

it('refuses a guardian already linked to another account, before anything is asked of admin', async () => {
    await db.binderGuardian.update({ where: { id: 'g1' }, data: { user_id: 'someone-else' } });
    await expect(accept()).rejects.toThrow(/already linked to another account/);
    expect(admin.asked.filter(([o]) => o === 'account.join')).toEqual([]);
    expect(rows('binderGuardianInvite')[0].used_at ?? null).toBeNull();
});
