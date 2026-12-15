import prisma from '../../lib/prisma.js';
/** Tables in the calling app's own database (finance's, ops's), not in admin's schema: untyped here */
const appDb: any = prisma;
export interface ResolvedTax {
    rate: number;        
    tax_type: string;    
    is_inclusive: boolean;
    rule_id: string | null;
}
const NO_TAX: ResolvedTax = { rate: 0, tax_type: 'NONE', is_inclusive: false, rule_id: null };
export async function resolveTax(
    tenantId: string,
    taxCategoryId: string | null | undefined,
    opts: { companyId?: string | null; date?: Date } = {}
): Promise<ResolvedTax> {
    if (!taxCategoryId) return NO_TAX;
    const date = opts.date ?? new Date();
    const profile =
        (opts.companyId
            ? await appDb.taxProfile.findFirst({ where: { tenant_id: tenantId, company_id: opts.companyId, deleted_at: null } })
            : null) ??
        (await appDb.taxProfile.findFirst({ where: { tenant_id: tenantId, is_default: true, deleted_at: null } }));
    if (!profile) return NO_TAX;
    const rule = await appDb.taxRule.findFirst({
        where: {
            tenant_id: tenantId,
            profile_id: profile.id,
            category_id: taxCategoryId,
            valid_from: { lte: date },
            OR: [{ valid_to: null }, { valid_to: { gte: date } }],
        },
        orderBy: { valid_from: 'desc' },
    });
    if (!rule) return NO_TAX;
    return { rate: Number(rule.rate), tax_type: rule.tax_type, is_inclusive: rule.is_inclusive, rule_id: rule.id };
}
export function computeLineTax(qty: number, unitPrice: number, tax: ResolvedTax) {
    const amount = qty * unitPrice;
    if (tax.rate <= 0) return { net: amount, tax: 0, gross: amount };
    if (tax.is_inclusive) {
        const net = amount / (1 + tax.rate);
        return { net, tax: amount - net, gross: amount };
    }
    return { net: amount, tax: amount * tax.rate, gross: amount * (1 + tax.rate) };
}