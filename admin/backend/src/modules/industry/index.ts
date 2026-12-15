import prisma from '../../platform/lib/prisma.js';
import { requireUser, requireRank, Ctx } from '../../platform/modules/_shared.js';
import { requireTenantId } from '../../platform/core/tenancy/context.js';
import { emitAudit } from '../../platform/core/audit/emit.js';
import { invalidateIndustryFlags } from '../../platform/core/industry/flags.js';
export const INDUSTRY_MODULES = ['restaurant', 'pharmacy', 'retail', 'construction'] as const;
export const industryTypeDefs =  `
  type IndustryModule {
    key: String!
    enabled: Boolean!
    description: String!
  }
  extend type Query {
    industryModules: [IndustryModule!]!
  }
  extend type Mutation {
    "Enable/disable industry specializations for the active tenant (pure settings)"
    setIndustryModules(enabled: [String!]!): [IndustryModule!]!
  }
`;
const DESCRIPTIONS: Record<string, string> = {
    restaurant: 'Recipes (BOM), food costing, waste tracking, FEFO picking',
    pharmacy: 'Drug catalog, enforced batch/expiry tracking, controlled substances',
    retail: 'POS integration, promotions, loyalty',
    construction: 'Site inventory, project costing, equipment tracking',
};
async function getFlags(tenantId: string) {
    const tenant = await prisma.company.findUnique({ where: { id: tenantId } });
    const enabled: string[] = ((tenant?.settings as any)?.industries ?? []) as string[];
    return INDUSTRY_MODULES.map((key) => ({ key, enabled: enabled.includes(key), description: DESCRIPTIONS[key] }));
}
export const industryResolvers = {
    Query: {
        industryModules: (_: unknown, __: unknown, ctx: Ctx) => (requireUser(ctx), getFlags(requireTenantId())),
    },
    Mutation: {
        setIndustryModules: async (_: unknown, { enabled }: { enabled: string[] }, ctx: Ctx) => {
            const user = requireRank(ctx, 90);
            const tenantId = requireTenantId();
            const invalid = enabled.filter((e) => !INDUSTRY_MODULES.includes(e as any));
            if (invalid.length) throw new Error(`Unknown industry modules: ${invalid.join(', ')}`);
            const tenant = await prisma.company.findUnique({ where: { id: tenantId } });
            const settings = { ...((tenant?.settings as any) ?? {}), industries: enabled };
            await prisma.company.update({ where: { id: tenantId }, data: { settings } });
            invalidateIndustryFlags(tenantId);
            await emitAudit({ actor: user, action: 'update', entity: 'Company', entity_id: tenantId, target_label: `Industries: ${enabled.join(', ') || 'none'}`, route_path: '/organization/tenants' });
            return getFlags(tenantId);
        },
    },
};