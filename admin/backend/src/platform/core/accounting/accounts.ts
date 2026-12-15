import prisma from '../../lib/prisma.js';
/** Tables in the calling app's own database (finance's, ops's), not in admin's schema: untyped here */
const appDb: any = prisma;
export interface ProductRef {
    product_id?: string | null;
    category_id?: string | null;
}
export async function determineAccount(
    tenantId: string,
    companyId: string,
    key: string,
    ref: ProductRef = {}
): Promise<string | null> {
    const rows = await appDb.accountMapping.findMany({
        where: {
            tenant_id: tenantId,
            company_id: companyId,
            key,
            OR: [
                ...(ref.product_id ? [{ scope_type: 'product', scope_id: ref.product_id }] : []),
                ...(ref.category_id ? [{ scope_type: 'category', scope_id: ref.category_id }] : []),
                { scope_type: 'company', scope_id: '' },
            ],
        },
    });
    const pick = (t: string, id: string) => rows.find((r: any) => r.scope_type === t && r.scope_id === id)?.account_id ?? null;
    return (
        (ref.product_id && pick('product', ref.product_id)) ||
        (ref.category_id && pick('category', ref.category_id)) ||
        pick('company', '') ||
        null
    );
}
export async function hasCompanyAccounts(tenantId: string, companyId: string, keys: string[]): Promise<boolean> {
    const rows = await appDb.accountMapping.findMany({
        where: { tenant_id: tenantId, company_id: companyId, key: { in: keys }, scope_type: 'company', scope_id: '' },
        select: { key: true },
    });
    const have = new Set(rows.map((r: any) => r.key));
    return keys.every((k) => have.has(k));
}
export interface ProductAmount {
    product_id?: string | null;
    category_id?: string | null;
    amount: number;
}
export async function determinePostingSplit(
    tenantId: string,
    companyId: string,
    key: string,
    items: ProductAmount[]
): Promise<Map<string, number>> {
    const split = new Map<string, number>();
    for (const it of items) {
        if (!it.amount) continue;
        const account = await determineAccount(tenantId, companyId, key, { product_id: it.product_id, category_id: it.category_id });
        if (!account) continue;
        split.set(account, (split.get(account) ?? 0) + it.amount);
    }
    return split;
}
