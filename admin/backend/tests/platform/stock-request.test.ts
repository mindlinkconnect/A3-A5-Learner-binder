// Database per app, step 6: stock is ops's. The other apps (pos, sales) move it by event, in their own transaction,
// and ops posts it; a till still refuses what its copy of stock levels says it can't sell.
import { beforeEach, expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
vi.mock('../../src/platform/lib/prisma.js', () => ({ default: db }));
const { requestStock, checkStock, stockLines } = await import('../../src/platform/core/inventory/stockRequest.js');
const { eventBus } = await import('../../src/platform/core/events/bus.js');

const published: { input: any; tx: unknown }[] = [];
vi.spyOn(eventBus, 'publish').mockImplementation(async (input: any, tx?: unknown) => { published.push({ input, tx }); return { id: `ev-${published.length}` } as any; });
const level = (product_id: string, qty: number, state = 'available', lot_id = '') =>
    db.stockLevel.create({ data: { tenant_id: 't1', company_id: 'c1', warehouse_id: 'w1', product_id, lot_id, state, qty, avg_cost: 1 } });
beforeEach(async () => {
    db._reset(); published.length = 0;
    await db.product.create({ data: { id: 'flour', tenant_id: 't1', company_id: 'c1', sku: 'FLOUR', name: 'Flour' } });
    await db.product.create({ data: { id: 'bread', tenant_id: 't1', company_id: 'c1', sku: 'BREAD', name: 'Bread', is_recipe: true } });
    await db.product.create({ data: { id: 'fee', tenant_id: 't1', company_id: 'c1', sku: 'FEE', name: 'Delivery fee', product_type: 'service' } });
    await db.billOfMaterials.create({ data: { id: 'bom', tenant_id: 't1', company_id: 'c1', product_id: 'bread', output_qty: 1, version: 1, is_active: true, lines: { create: [{ tenant_id: 't1', component_product_id: 'flour', qty: 0.5, scrap_pct: 0 }] } } });
});

it('asks ops to move stock, in the caller\'s transaction, and gives back the request', async () => {
    const tx = { ...db, marker: 'tx' };
    const req = {
        ref_type: 'PosOrder', ref_id: 'o1', created_by: 'u1',
        lines: [{ op: 'take' as const, warehouse_id: 'w1', product_id: 'bread', qty: 2, movement: 'ISSUE' as const }],
        cost: { debit: 'cogs', credit: 'inventory', ref_type: 'PosCost', memo: 'S-1 COGS' },
    };
    expect(await requestStock(tx as any, 't1', 'c1', req)).toEqual({ request_id: 'ev-1' });
    expect(published).toEqual([{ tx, input: { type: 'stock.requested', tenantId: 't1', actorId: 'u1', payload: { company_id: 'c1', ...req } } }]);
});

it('refuses an empty request or a quantity that is not positive', async () => {
    await expect(requestStock(db as any, 't1', 'c1', { ref_type: 'PosOrder', ref_id: 'o1', lines: [] })).rejects.toThrow(/nothing to move/);
    await expect(requestStock(db as any, 't1', 'c1', { ref_type: 'PosOrder', ref_id: 'o1', lines: [{ op: 'take', warehouse_id: 'w1', product_id: 'flour', qty: 0, movement: 'ISSUE' }] })).rejects.toThrow(/positive/);
    expect(published).toHaveLength(0);
});

it('takes a recipe\'s ingredients and nothing for a service', async () => {
    expect(await stockLines(db as any, 't1', 'bread', 4)).toEqual([{ product_id: 'flour', qty: 2 }]);
    expect(await stockLines(db as any, 't1', 'fee', 1)).toEqual([]);
    expect(await stockLines(db as any, 't1', 'flour', 3)).toEqual([{ product_id: 'flour', qty: 3 }]);
});

it('checks what is asked of a store, added up per product, against its stock levels', async () => {
    await level('flour', 2, 'available', 'lot-a'); await level('flour', 1, 'available', 'lot-b'); await level('flour', 9, 'reserved');
    await expect(checkStock(db as any, 't1', { warehouse_id: 'w1', state: 'available', needs: [{ product_id: 'bread', qty: 4 }, { product_id: 'flour', qty: 1 }, { product_id: 'fee', qty: 1 }] })).resolves.toBeUndefined();
    await expect(checkStock(db as any, 't1', { warehouse_id: 'w1', state: 'available', needs: [{ product_id: 'bread', qty: 4 }, { product_id: 'flour', qty: 2 }] }))
        .rejects.toThrow('Insufficient available stock for product flour in warehouse w1: have 3, need 4');
    await expect(checkStock(db as any, 't1', { warehouse_id: 'w1', state: 'reserved', needs: [{ product_id: 'flour', qty: 9 }] })).resolves.toBeUndefined();
});
