import prisma from '../../lib/prisma.js';
type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
const D = (v: any) => Number(v ?? 0);
export interface IngredientNeed {
    component_product_id: string;
    qty: number;
}
export async function explodeRecipe(
    tx: Tx,
    tenantId: string,
    productId: string,
    saleQty: number
): Promise<IngredientNeed[]> {
    const bom = await (tx as any).billOfMaterials.findFirst({
        where: { tenant_id: tenantId, product_id: productId, is_active: true, deleted_at: null },
        orderBy: { version: 'desc' },
        include: { lines: true },
    });
    if (!bom) throw new Error(`Product ${productId} is a recipe but has no active bill of materials`);
    const runs = saleQty / (D(bom.output_qty) || 1);
    return bom.lines.map((l: any) => ({
        component_product_id: l.component_product_id,
        qty: D(l.qty) * runs * (1 + D(l.scrap_pct) / 100),
    }));
}
export async function isRecipeProduct(tx: Tx, tenantId: string, productId: string): Promise<boolean> {
    const p = await (tx as any).product.findFirst({ where: { id: productId, tenant_id: tenantId }, select: { is_recipe: true } });
    return !!p?.is_recipe;
}