// Operations: products, warehouses, stock, purchasing, transfers and waste, manufacturing, logistics, QC. Submitting
// stock adjustments and purchase orders needs the Office seed's approval workflows.
import { call, section, until, day, NeedsSeed, needWorkflow, isEntry, runApps, type Session } from './lib.js';
export async function operations(s: Session) {
    await section('Units, categories, products and warehouses', async () => (await call(s, '{ erpProducts(search: "SMP-") { items { id } } }')).erpProducts.items.length > 0, async () => {
        const uom = async (code: string, name: string, precision = 0) =>
            (await call(s, 'mutation($c: String!, $n: String!, $p: Int) { createUnitOfMeasure(code: $c, name: $n, precision: $p) { id } }', { c: code, n: name, p: precision })).createUnitOfMeasure.id;
        const pcs = await uom('PCS', 'Pieces');
        const kg = await uom('KG', 'Kilogram', 3);
        const cat = async (name: string, code: string) =>
            (await call(s, 'mutation($n: String!, $c: String) { createProductCategory(name: $n, code: $c) { id } }', { n: name, c: code })).createProductCategory.id;
        const drinks = await cat('Beverages', 'BEV');
        const food = await cat('Bakery', 'BAK');
        const supplies = await cat('Ingredients', 'ING');
        const products: [string, string, string, string, number, number, Record<string, unknown>?][] = [
            ['SMP-COFFEE', 'Iced Coffee', drinks, pcs, 1.2, 3.5],
            ['SMP-TEA', 'Green Tea', drinks, pcs, 0.8, 2.75],
            ['SMP-WATER', 'Mineral Water 500ml', drinks, pcs, 0.3, 1.0],
            ['SMP-CROISSANT', 'Butter Croissant', food, pcs, 0.9, 2.95, { track_expiry: true }],
            ['SMP-MUFFIN', 'Blueberry Muffin', food, pcs, 0.85, 2.5],
            ['SMP-FLOUR', 'Bread Flour', supplies, kg, 1.1, 0, { product_type: 'raw_material', qc_required: true }],
            ['SMP-BUTTER', 'Unsalted Butter', supplies, kg, 6.5, 0, { product_type: 'raw_material' }],
            ['SMP-SUGAR', 'Cane Sugar', supplies, kg, 1.4, 0, { product_type: 'raw_material' }],
        ];
        for (const [sku, name, category_id, uom_id, cost_price, selling_price, extra] of products) {
            await call(s, 'mutation($i: ProductInput!) { createErpProduct(input: $i) { id } }', {
                i: { sku, name, category_id, uom_id, cost_price, selling_price, reorder_point: 10, ...extra },
            });
        }
        await call(s, 'mutation { createWarehouse(code: "MAIN", name: "Main Warehouse", type: "warehouse") { id } }');
        await call(s, 'mutation { createWarehouse(code: "STORE", name: "Store Front", type: "store") { id } }');
    });
    const ids = async () => {
        const [{ erpProducts }, { erpWarehouses }] = await Promise.all([
            call(s, '{ erpProducts(search: "SMP-", limit: 50) { items { id sku cost_price selling_price } } }'),
            call(s, '{ erpWarehouses { id code } }'),
        ]);
        const product = (sku: string) => erpProducts.items.find((p: any) => p.sku === sku);
        const warehouse = (code: string) => erpWarehouses.find((w: any) => w.code === code)?.id as string;
        return { product, warehouse };
    };
    await section('Opening stock', async () => (await call(s, '{ stockLevels { qty } }')).stockLevels.some((l: any) => Number(l.qty) > 0), async () => {
        await needWorkflow(s, 'stock_adjustment');
        const { product, warehouse } = await ids();
        for (const code of ['MAIN', 'STORE']) {
            const lines = ['SMP-COFFEE', 'SMP-TEA', 'SMP-WATER', 'SMP-CROISSANT', 'SMP-MUFFIN', ...(code === 'MAIN' ? ['SMP-FLOUR', 'SMP-BUTTER', 'SMP-SUGAR'] : [])]
                .map((sku) => ({ product_id: product(sku).id, qty_change: code === 'MAIN' ? 120 : 40, unit_cost: Number(product(sku).cost_price) }));
            const adj = (await call(s, 'mutation($w: String!, $l: [StockAdjustmentLineInput!]!) { createStockAdjustment(warehouse_id: $w, reason: "opening", notes: "Opening stock", lines: $l) { id } }', { w: warehouse(code), l: lines })).createStockAdjustment.id;
            await call(s, 'mutation($id: ID!) { submitStockAdjustment(id: $id) { id status } }', { id: adj });
        }
        await until(() => call(s, '{ stockLevels { qty } }'), (d: any) => d.stockLevels.some((l: any) => Number(l.qty) > 0), 'opening stock to post');
    });
    const suppliers = async () => (await call(s, '{ erpSuppliers { id code } }')).erpSuppliers as { id: string; code: string }[];
    await section('Suppliers and prices', async () => (await suppliers()).some((x) => x.code === 'SUP-BEAN'), async () => {
        const { product } = await ids();
        const have = await suppliers();
        const list = [
            { code: 'SUP-FRESH', name: 'Fresh Farms Supply', email: 'orders@freshfarms.example', phone: '555-0101', city: 'Springfield', payment_terms: 'NET30', lead_time_days: 3 },
            { code: 'SUP-BEAN', name: 'Bean Roasters Co.', email: 'sales@beanroasters.example', phone: '555-0102', city: 'Riverton', payment_terms: 'NET15', lead_time_days: 5 },
        ];
        for (const i of list) if (!have.some((x) => x.code === i.code)) await call(s, 'mutation($i: SupplierInput!) { createSupplier(input: $i) { id } }', { i });
        const fresh = (await suppliers()).find((x) => x.code === 'SUP-FRESH')!.id;
        await call(s, 'mutation($s: String!, $p: String!) { upsertSupplierPrice(supplier_id: $s, product_id: $p, unit_price: 1.05, min_qty: 25) { id } }', { s: fresh, p: product('SMP-FLOUR').id });
    });
    const orders = async () => (await call(s, '{ purchaseOrders { id status notes lines { id product_id qty } receipts { id } } }')).purchaseOrders as any[];
    await section('Purchase orders and goods receipt', async () => (await orders()).some((o) => o.receipts?.length), async () => {
        const { product, warehouse } = await ids();
        const fresh = (await suppliers()).find((x) => x.code === 'SUP-FRESH')?.id;
        if (!fresh) throw new NeedsSeed('no Fresh Farms supplier: the suppliers section must run first');
        await needWorkflow(s, 'purchase_order');
        // A re-run picks up the order an earlier run made.
        let po = (await orders()).find((o) => o.notes === 'Weekly ingredients');
        if (!po) {
            po = (await call(s, `mutation($s: String!, $w: String!, $d: String, $l: [PoLineInput!]!) {
                createPurchaseOrder(supplier_id: $s, warehouse_id: $w, expected_date: $d, notes: "Weekly ingredients", lines: $l) { id status lines { id product_id qty } } }`, {
                s: fresh, w: warehouse('MAIN'), d: day(3),
                l: [{ product_id: product('SMP-FLOUR').id, qty: 50, unit_price: 1.05 }, { product_id: product('SMP-BUTTER').id, qty: 20, unit_price: 6.2 }, { product_id: product('SMP-SUGAR').id, qty: 30, unit_price: 1.35 }],
            })).createPurchaseOrder;
        }
        if (po.status === 'draft') await call(s, 'mutation($id: ID!) { submitPurchaseOrder(id: $id) { id } }', { id: po.id });
        await until(orders, (d) => d.find((o) => o.id === po.id)?.status === 'approved', 'the purchase order to be approved');
        // Received in full (the supplier invoice's three-way match needs that); the draft order below is for testing a receipt.
        const flour = product('SMP-FLOUR').id;
        await call(s, 'mutation($po: ID!, $l: [GrnLineInput!]!) { receiveGoods(po_id: $po, notes: "First delivery", lines: $l) { id } }', {
            po: po.id, l: po.lines.map((l: any) => ({ po_line_id: l.id, qty: Number(l.qty), ...(l.product_id === flour ? { lot_number: 'FL-0001', expiry_date: day(120) } : {}) })),
        });
        // A second order left as a draft.
        await call(s, 'mutation($s: String!, $w: String!, $l: [PoLineInput!]!) { createPurchaseOrder(supplier_id: $s, warehouse_id: $w, notes: "Next week", lines: $l) { id } }', {
            s: fresh, w: warehouse('MAIN'), l: [{ product_id: flour, qty: 60, unit_price: 1.05 }],
        });
    });
    await section('Stock transfer and waste', async () => (await call(s, '{ stockWastes { id } }')).stockWastes.length > 0, async () => {
        const { product, warehouse } = await ids();
        if (!(await call(s, '{ stockLevels { qty } }')).stockLevels.some((l: any) => Number(l.qty) > 0)) throw new NeedsSeed('no stock yet: the opening stock section must run first');
        await call(s, 'mutation($f: String!, $t: String!, $l: [StockTransferLineInput!]!) { createStockTransfer(from_warehouse_id: $f, to_warehouse_id: $t, notes: "Restock store", lines: $l) { id } }', {
            f: warehouse('MAIN'), t: warehouse('STORE'), l: [{ product_id: product('SMP-CROISSANT').id, qty: 20 }, { product_id: product('SMP-MUFFIN').id, qty: 20 }],
        });
        await call(s, 'mutation($w: String!, $l: [WasteLineInput!]!) { recordWaste(warehouse_id: $w, reason: "expired", notes: "Day-old pastries", lines: $l) { id } }', {
            w: warehouse('STORE'), l: [{ product_id: product('SMP-CROISSANT').id, qty: 3 }],
        });
    });
    await section('Work centers, bill of materials and production order', async () => (await call(s, '{ workCenters { code } }')).workCenters.length > 0, async () => {
        const { product, warehouse } = await ids();
        await call(s, 'mutation { createWorkCenter(code: "OVEN", name: "Bakery Oven", cost_per_hour: 12) { id } }');
        await call(s, 'mutation { createWorkCenter(code: "PREP", name: "Prep Table", cost_per_hour: 8) { id } }');
        const bom = (await call(s, 'mutation($p: String!, $l: [BomLineInput!]!) { createBom(product_id: $p, name: "Croissant batch", output_qty: 24, lines: $l) { id } }', {
            p: product('SMP-CROISSANT').id,
            l: [{ component_product_id: product('SMP-FLOUR').id, qty: 2 }, { component_product_id: product('SMP-BUTTER').id, qty: 1 }, { component_product_id: product('SMP-SUGAR').id, qty: 0.2 }],
        })).createBom.id;
        await call(s, 'mutation($b: ID!, $w: String!) { createProductionOrder(bom_id: $b, warehouse_id: $w, qty_planned: 48, labor_cost: 30) { id } }', { b: bom, w: warehouse('MAIN') });
    });
    await section('Carriers, vehicles and drivers', async () => (await call(s, '{ carriers { code } }')).carriers.length > 0, async () => {
        await call(s, 'mutation { createCarrier(code: "INHOUSE", name: "Own delivery", phone: "555-0110") { id } }');
        await call(s, 'mutation { createCarrier(code: "SPEEDY", name: "Speedy Couriers", phone: "555-0111") { id } }');
        await call(s, 'mutation { createVehicle(plate_no: "ABC-1234", type: "van", capacity: "800 kg") { id } }');
        await call(s, 'mutation { createDriver(name: "Sam Rivera", license_no: "D-559201", phone: "555-0120") { id } }');
    });
    await section('QC inspection', async () => (await call(s, '{ qcInspections { id } }')).qcInspections.length > 0, async () => {
        const { product, warehouse } = await ids();
        // The flour received on the purchase order waits in QC hold: pass most of it, leave the rest for testing.
        const hold = (await call(s, '{ qcHolds { product_id warehouse_id lot_id qty } }')).qcHolds.find((h: any) => h.product_id === product('SMP-FLOUR').id);
        if (!hold) throw new NeedsSeed('no flour in QC hold: the purchase order section must receive goods first');
        await call(s, 'mutation($p: String!, $w: String!, $l: String, $q: Float!) { inspectQc(product_id: $p, warehouse_id: $w, lot_id: $l, qty: $q, result: "pass", notes: "Moisture within range") { id } }', {
            p: hold.product_id, w: hold.warehouse_id, l: hold.lot_id, q: Math.min(30, Number(hold.qty)),
        });
    });
    await section('Purchase requisition', async () => (await call(s, '{ purchaseRequisitions { id } }')).purchaseRequisitions.length > 0, async () => {
        await needWorkflow(s, 'purchase_requisition');
        const { product } = await ids();
        const pr = (await call(s, 'mutation($d: String, $l: [PrLineInput!]!) { createPurchaseRequisition(needed_by: $d, notes: "Holiday baking", lines: $l) { id } }', {
            d: day(7), l: [{ product_id: product('SMP-BUTTER').id, qty: 15 }],
        })).createPurchaseRequisition.id;
        // Office's sample workflow (rank 90 approves requisitions) leaves it pending on Approvals.
        await call(s, 'mutation($id: ID!) { submitPurchaseRequisition(id: $id) { id } }', { id: pr });
    });
}
// Run on its own: npx tsx prisma/sample/ops.ts  (npm run prisma:seed::ops)
if (isEntry(import.meta.url)) runApps([['ops', operations]]).catch((e) => { console.error(e.message ?? e); process.exit(1); });
