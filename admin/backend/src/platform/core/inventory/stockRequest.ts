// Stock is ops's (database per app, step 6). Another app moves it by event, saved in its own transaction:
// `stock.requested`, which ops posts (its modules/inventory/stockRequests.ts) and, when the request names a cost,
// passes to finance as `inventory.cost.moved`. What a till can refuse at once it still does, against its copy of
// stock levels (checkStock).
import prisma from '../../lib/prisma.js';
import { eventBus } from '../events/bus.js';
import { explodeRecipe } from './recipe.js';

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
const D = (v: unknown) => Number(v ?? 0);

/** What a request asks of ops, line by line */
export type StockLine =
    /** Issue or waste from a store's available (or reserved) stock: ops skips services, explodes recipes, picks lots first-expiry-first */
    | { op: 'take'; warehouse_id: string; product_id: string; qty: number; state?: 'available' | 'reserved'; movement: 'ISSUE' | 'WASTE'; notes?: string }
    /** Available → reserved (a confirmed sales order) */
    | { op: 'reserve'; warehouse_id: string; product_id: string; qty: number }
    /** Puts back what a reference issued, at the cost it left at (a POS refund) */
    | { op: 'return'; of: { ref_type: string; ref_id: string } }
    /** Takes a return into available or damaged stock, at the serial's or the average cost (a sales return) */
    | { op: 'receive'; warehouse_id: string; product_id: string; qty: number; state: 'available' | 'damaged'; serial_number?: string | null };
/** The cost of what moved, for finance: debit one posting key's accounts, credit the other's */
export type StockCost = { debit: string; credit: string; ref_type: string; memo: string };
export interface StockRequestInput { ref_type: string; ref_id: string; created_by?: string | null; lines: StockLine[]; cost?: StockCost }

/** Asks ops to move stock, in the caller's transaction (an outbox: it goes when the caller commits) */
export async function requestStock(tx: Tx, tenantId: string, companyId: string, input: StockRequestInput): Promise<{ request_id: string }> {
    if (!input.lines.length) throw new Error('A stock request needs a line: nothing to move');
    for (const l of input.lines) if ('qty' in l && !(D(l.qty) > 0)) throw new Error(`A stock request's quantity must be positive (product ${l.product_id})`);
    const event = await eventBus.publish({ type: 'stock.requested', payload: { company_id: companyId, ...input }, tenantId, actorId: input.created_by ?? null }, tx as any);
    return { request_id: event.id };
}

/** The stock a product takes: none for a service, its ingredients for a recipe, else itself */
export async function stockLines(db: Tx, tenantId: string, productId: string, qty: number): Promise<{ product_id: string; qty: number }[]> {
    const p = await (db as any).product.findFirst({ where: { id: productId, tenant_id: tenantId }, select: { product_type: true, is_recipe: true } });
    if (p?.product_type === 'service') return [];
    if (p?.is_recipe) return (await explodeRecipe(db, tenantId, productId, qty)).map((n) => ({ product_id: n.component_product_id, qty: n.qty }));
    return [{ product_id: productId, qty }];
}

/**
 * Refuses what a store can't give, added up per product, against this app's copy of its stock levels (the same
 * message ops gives). shortcut: expired pharmacy lots still count here; ops excludes them, so such a request fails
 * there and shows on its stock ledger page. Upgrade by copying lots' expiry into the check if that bites.
 */
export async function checkStock(db: Tx, tenantId: string, ask: { warehouse_id: string; state: 'available' | 'reserved'; needs: { product_id: string; qty: number }[] }) {
    const need = new Map<string, number>();
    for (const n of ask.needs) for (const s of await stockLines(db, tenantId, n.product_id, n.qty)) need.set(s.product_id, (need.get(s.product_id) ?? 0) + s.qty);
    if (!need.size) return;
    const levels = await (db as any).stockLevel.findMany({ where: { tenant_id: tenantId, warehouse_id: ask.warehouse_id, state: ask.state, product_id: { in: [...need.keys()] }, qty: { gt: 0 } }, select: { product_id: true, qty: true } });
    const have = new Map<string, number>();
    for (const l of levels) have.set(l.product_id, (have.get(l.product_id) ?? 0) + D(l.qty));
    for (const [product, qty] of need) {
        const h = have.get(product) ?? 0;
        if (qty - h > 1e-9) throw new Error(`Insufficient ${ask.state} stock for product ${product} in warehouse ${ask.warehouse_id}: have ${h}, need ${qty}`);
    }
}
