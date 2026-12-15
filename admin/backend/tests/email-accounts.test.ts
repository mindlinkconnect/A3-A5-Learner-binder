import { expect, it, vi } from 'vitest';
// In-memory integration_providers table.
const rows = vi.hoisted(() => [] as any[]);
vi.mock('../src/platform/lib/prisma.js', () => ({
    default: {
        integrationProvider: {
            findFirst: async ({ where }: any) => rows.find((r) => r.id === where.id && r.kind === where.kind && where.provider.in.includes(r.provider)) ?? null,
            findMany: async () => rows,
            create: async ({ data }: any) => {
                const row = { id: `acc${rows.length + 1}`, is_default: false, is_active: false, created_at: new Date(), updated_at: new Date(), ...data };
                rows.push(row);
                return row;
            },
            update: async ({ where, data }: any) => Object.assign(rows.find((r) => r.id === where.id), data, { updated_at: new Date() }),
        },
    },
}));
vi.mock('../src/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn() }));
const { emailResolvers } = await import('../src/modules/email/index.js');
const ctx = { user: { id: 'u1', permission: { hierarchy_rank: 100 } }, req: {}, res: {} };
const { saveEmailAccount } = emailResolvers.Mutation;

it('keeps any number of accounts per provider, each named and with its own secret', async () => {
    const support = await saveEmailAccount(null, { provider: 'gmail', input: { name: 'Support', user: 'support@acme.com', secret: 'one' } }, ctx);
    const sales = await saveEmailAccount(null, { provider: 'gmail', input: { user: 'sales@acme.com', secret: 'two' } }, ctx);
    expect(support.id).not.toBe(sales.id);
    expect([support.name, sales.name]).toEqual(['Support', 'sales@acme.com']);
    // Editing one with a blank secret keeps its own secret and leaves the other account alone.
    const edited = await saveEmailAccount(null, { id: support.id, provider: 'gmail', input: { name: 'Help desk', user: 'support@acme.com' } }, ctx);
    expect(edited).toMatchObject({ id: support.id, name: 'Help desk', has_secret: true });
    expect((await emailResolvers.Query.emailAccounts(null, null, ctx)).map((a: any) => a.name)).toEqual(['Help desk', 'sales@acme.com']);
});

it('will not move a saved account to another provider, or touch a missing one', async () => {
    const smtp = await saveEmailAccount(null, { provider: 'smtp', input: { host: 'smtp.acme.com', user: 'me', secret: 'x' } }, ctx);
    await expect(saveEmailAccount(null, { id: smtp.id, provider: 'resend', input: { secret: 'k' } }, ctx)).rejects.toThrow('add a new account');
    await expect(saveEmailAccount(null, { id: 'nope', provider: 'smtp', input: { host: 'h' } }, ctx)).rejects.toThrow('Email account not found');
});
