import prisma from '../../platform/lib/prisma.js';
import { requireUser, Ctx } from '../../platform/modules/_shared.js';
import { requireTenantId, requireCompanyId } from '../../platform/core/tenancy/context.js';
import { offDomains } from '../../platform/core/org/apps.js';
import { askOwner } from '../../platform/core/requests/index.js';
export const setupTypeDefs =  `
  type SetupStepT {
    key: String!
    label: String!
    done: Boolean!
    "How many of the relevant records exist (0/1 for singletons)"
    count: Int!
    "Where to complete this step"
    route: String!
    hint: String!
  }
  type SetupStatusT {
    steps: [SetupStepT!]!
    completed: Int!
    total: Int!
    percent: Int!
  }
  extend type Query {
    setupStatus: SetupStatusT!
  }
`;
export const setupResolvers = {
    Query: {
        setupStatus: async (_: unknown, __: unknown, ctx: Ctx) => {
            requireUser(ctx);
            const tenantId = requireTenantId();
            requireCompanyId(); // the owning apps count in the asking user's company
            const none = { warehouses: 0, products: 0, customers: 0, accounts: 0, tax_profiles: 0 };
            const [tenant, stock, ledger, posOrders, salesOrders, invoices] = await Promise.all([
                prisma.company.findUnique({ where: { id: tenantId }, select: { settings: true } }),
                // Everything counted here is another app's, in its own database; an app unreachable counts as none, not a broken checklist
                askOwner<typeof none>('ops', 'setup.counts', {}).catch(() => none),
                askOwner<typeof none>('finance', 'setup.counts', {}).catch(() => none),
                askOwner<number>('pos', 'orders.count', {}).catch(() => 0),
                askOwner<number>('sales', 'orders.count', {}).catch(() => 0),
                askOwner<number>('finance', 'invoices.count', {}).catch(() => 0),
            ]);
            const { warehouses, products, customers } = stock, { accounts, tax_profiles: taxProfiles } = ledger;
            const industries: string[] = ((tenant?.settings as any)?.industries ?? []) as string[];
            const off = new Set(offDomains(tenant?.settings));
            const salesCount = posOrders + salesOrders + invoices;
            const steps = [
                { key: 'industry', label: 'Choose your industry', count: industries.length, route: '/settings/setup', hint: 'Enable the specializations for your business (F&B, pharmacy, retail…).' },
                { key: 'chart_of_accounts', label: 'Set up the chart of accounts', count: accounts, route: '/finance/general-ledger/ledger-inquiry', apps: ['finance'], hint: 'Accounts the ledger posts to. Finance → General Ledger.' },
                { key: 'tax_profile', label: 'Configure a tax profile', count: taxProfiles, route: '/finance/tax-management/tax-configuration', apps: ['finance', 'pos', 'sales'], hint: "Your country's tax regime and rates." },
                { key: 'warehouse', label: 'Create a warehouse', count: warehouses, route: '/inventory/warehouses', apps: ['ops', 'pos'], hint: 'At least one stock location. Inventory → Warehouses.' },
                { key: 'products', label: 'Add products', count: products, route: '/inventory/products', apps: ['ops', 'pos', 'sales'], hint: 'The items you buy, make or sell.' },
                { key: 'customers', label: 'Add a customer', count: customers, route: '/sales/customers', apps: ['sales', 'finance', 'pos'], hint: 'Who you sell to (also created automatically at POS/e-commerce).' },
                { key: 'first_sale', label: 'Record your first sale', count: salesCount, route: '/pos', apps: ['pos', 'sales', 'finance'], hint: 'Ring up a POS sale or raise a sales order to go live.' },
            ] as { key: string; label: string; count: number; route: string; hint: string; apps?: string[] }[];
            // A step only for apps the company switched off (Apps in use) isn't one of its steps
            const mine = steps.filter((s) => !s.apps || s.apps.some((a) => !off.has(a))).map(({ apps: _a, ...s }) => ({ ...s, done: s.count > 0 }));
            const completed = mine.filter((s) => s.done).length;
            return {
                steps: mine,
                completed,
                total: mine.length,
                percent: mine.length ? Math.round((completed / mine.length) * 100) : 100,
            };
        },
    },
};