import prisma from '../../lib/prisma.js';
/** Tables in the calling app's own database (finance's, ops's), not in admin's schema: untyped here */
const appDb: any = prisma;
import { resolveTax, computeLineTax, ResolvedTax } from './service.js';
export interface DetermineTaxInput {
    tenantId: string;
    companyId?: string | null;
    explicitCategoryId?: string | null;
    productId?: string | null;
    entityType?: 'customer' | 'supplier';
    entityId?: string | null;
    date?: Date;
}
export interface DeterminedTax extends ResolvedTax {
    category_id: string | null;
    source: 'override' | 'exemption' | 'product' | 'category' | 'company_default' | 'none';
}
const NONE: DeterminedTax = { category_id: null, rate: 0, tax_type: 'NONE', is_inclusive: false, rule_id: null, source: 'none' };
async function categoryByCode(tenantId: string, code: string): Promise<string | null> {
    const cat = await appDb.taxCategory.findFirst({ where: { tenant_id: tenantId, code } });
    return cat?.id ?? null;
}
export async function determineTaxCategory(input: DetermineTaxInput): Promise<{ category_id: string | null; source: DeterminedTax['source'] }> {
    if (input.explicitCategoryId) return { category_id: input.explicitCategoryId, source: 'override' };
    if (input.entityType && input.entityId) {
        const exempt = input.entityType === 'customer'
            ? await appDb.customer.findFirst({ where: { id: input.entityId, tenant_id: input.tenantId }, select: { tax_exempt: true } })
            : await appDb.supplier.findFirst({ where: { id: input.entityId, tenant_id: input.tenantId }, select: { tax_exempt: true } });
        if (exempt?.tax_exempt) {
            const exemptCat = await categoryByCode(input.tenantId, 'EXEMPT');
            return { category_id: exemptCat, source: 'exemption' };
        }
    }
    if (input.productId) {
        const product = await appDb.product.findFirst({
            where: { id: input.productId, tenant_id: input.tenantId },
            select: { tax_category_id: true, category_id: true },
        });
        if (product?.tax_category_id) return { category_id: product.tax_category_id, source: 'product' };
        // By id, not the relation: on an app's own database the product and its category are copies, without relations
        const category = product?.category_id ? await appDb.productCategory.findFirst({ where: { id: product.category_id, tenant_id: input.tenantId }, select: { tax_category_id: true } }) : null;
        if (category?.tax_category_id) return { category_id: category.tax_category_id, source: 'category' };
    }
    const std = await categoryByCode(input.tenantId, 'STANDARD');
    if (std) return { category_id: std, source: 'company_default' };
    return { category_id: null, source: 'none' };
}
export async function determineTax(input: DetermineTaxInput): Promise<DeterminedTax> {
    const { category_id, source } = await determineTaxCategory(input);
    if (!category_id) return NONE;
    const resolved = await resolveTax(input.tenantId, category_id, { companyId: input.companyId ?? undefined, date: input.date });
    return { ...resolved, category_id, source };
}
export async function determineWithholding(input: {
    tenantId: string;
    companyId?: string | null;
    explicitCategoryId?: string | null;
    entityType: 'customer' | 'supplier';
    entityId?: string | null;
    netAmount: number;
    date?: Date;
}): Promise<{ category_id: string | null; rate: number; amount: number; tax_type: string }> {
    let categoryId = input.explicitCategoryId ?? null;
    if (!categoryId && input.entityId) {
        const entity = input.entityType === 'customer'
            ? await appDb.customer.findFirst({ where: { id: input.entityId, tenant_id: input.tenantId }, select: { withholding_tax_category_id: true } })
            : await appDb.supplier.findFirst({ where: { id: input.entityId, tenant_id: input.tenantId }, select: { withholding_tax_category_id: true } });
        categoryId = entity?.withholding_tax_category_id ?? null;
    }
    if (!categoryId) return { category_id: null, rate: 0, amount: 0, tax_type: 'WITHHOLDING' };
    const resolved = await resolveTax(input.tenantId, categoryId, { companyId: input.companyId ?? undefined, date: input.date });
    const amount = +(input.netAmount * resolved.rate).toFixed(4);
    return { category_id: categoryId, rate: resolved.rate, amount, tax_type: resolved.tax_type };
}
export async function determineLineTax(
    input: DetermineTaxInput & { qty: number; unit_price: number }
): Promise<{ category_id: string | null; rate: number; source: DeterminedTax['source']; net: number; tax: number; gross: number }> {
    const det = await determineTax(input);
    const amounts = computeLineTax(input.qty, input.unit_price, det);
    return { category_id: det.category_id, rate: det.rate, source: det.source, ...amounts };
}