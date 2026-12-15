// Admin's setup checklist counts what the other apps own by asking them (database per app): an app down counts as none.
import { expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
const asked: Record<string, unknown> = {
    'ops setup.counts': { warehouses: 1, products: 3, customers: 0 },
    'finance setup.counts': { accounts: 12, tax_profiles: 0 },
    'finance invoices.count': 0, 'pos orders.count': 2, 'sales orders.count': 0,
};
let down = '';
vi.mock('../src/platform/lib/prisma.js', () => ({ default: db }));
vi.mock('../src/platform/core/tenancy/context.js', async (real) => ({ ...(await real<any>()), requireTenantId: () => 't1', requireCompanyId: () => 't1' }));
vi.mock('../src/platform/core/requests/index.js', () => ({
    askOwner: async (app: string, op: string) => { if (app === down) throw new Error(`${app} is down`); return asked[`${app} ${op}`]; },
}));
const { setupResolvers } = await import('../src/modules/setup/index.js');
const status = () => setupResolvers.Query.setupStatus(null, null, { user: { id: 'u1' } } as any);
const done = (s: any) => Object.fromEntries(s.steps.map((x: any) => [x.key, x.done]));

it('marks the steps the owning apps count as done', async () => {
    await db.company.create({ data: { id: 't1', name: 'Acme', settings: { industries: ['retail'] } } });
    expect(done(await status())).toEqual({ industry: true, chart_of_accounts: true, tax_profile: false, warehouse: true, products: true, customers: false, first_sale: true });
    down = 'ops';
    expect(done(await status())).toMatchObject({ warehouse: false, products: false, customers: false, chart_of_accounts: true });
});
