// Sales: customers, quotation, orders and a shipment, CRM leads and an opportunity, online store, a return.
// Uses the Operations seed's products and warehouses.
import { call, section, NeedsSeed, day, at, isEntry, runApps, type Session } from './lib.js';
export async function sales(s: Session) {
    const products = async () => {
        const items = (await call(s, '{ erpProducts(search: "SMP-", limit: 50) { items { id sku selling_price } } }')).erpProducts.items;
        if (!items.length) throw new NeedsSeed('no sample products: run the ops seed first');
        return items;
    };
    const warehouse = async (code: string) => (await call(s, '{ erpWarehouses { id code } }')).erpWarehouses.find((w: any) => w.code === code)?.id;
    await section('Customers', async () => (await call(s, '{ erpCustomers(search: "CUS-") { code } }')).erpCustomers.length > 0, async () => {
        const customers = [
            { code: 'CUS-CAFE', name: 'Bright Cafe', email: 'hello@brightcafe.example', phone: '555-0201', city: 'Springfield', credit_limit: 5000, payment_terms: 'NET30' },
            { code: 'CUS-HOTEL', name: 'Harbor Hotel', email: 'purchasing@harborhotel.example', phone: '555-0202', city: 'Bayview', credit_limit: 15000, payment_terms: 'NET30' },
            { code: 'CUS-WALKIN', name: 'Walk-in Customer', city: 'Springfield', payment_terms: 'COD' },
        ];
        for (const c of customers) await call(s, 'mutation($i: ErpCustomerInput!) { createErpCustomer(input: $i) { id } }', { i: c });
    });
    const customer = async (code: string) => (await call(s, '{ erpCustomers(search: "CUS-") { id code } }')).erpCustomers.find((c: any) => c.code === code)?.id;
    await section('Quotation, sales order and shipment', async () => (await call(s, '{ salesOrders { id } }')).salesOrders.length > 0, async () => {
        const items = await products();
        const p = (sku: string) => items.find((x: any) => x.sku === sku);
        const line = (sku: string, qty: number) => ({ product_id: p(sku).id, qty, unit_price: Number(p(sku).selling_price) });
        await call(s, 'mutation($c: String!, $v: String, $l: [SoLineInput!]!) { createSalesQuotation(customer_id: $c, valid_until: $v, notes: "Conference catering", lines: $l) { id } }', {
            c: await customer('CUS-HOTEL'), v: day(14), l: [line('SMP-CROISSANT', 60), line('SMP-COFFEE', 60), line('SMP-WATER', 120)],
        });
        const order = (await call(s, 'mutation($c: String!, $w: String!, $l: [SoLineInput!]!) { createSalesOrder(customer_id: $c, warehouse_id: $w, notes: "Weekly order", lines: $l) { id lines { id qty } } }', {
            c: await customer('CUS-CAFE'), w: await warehouse('MAIN'), l: [line('SMP-MUFFIN', 24), line('SMP-TEA', 30)],
        })).createSalesOrder;
        await call(s, 'mutation($id: ID!) { confirmSalesOrder(id: $id) { id } }', { id: order.id });
        const shipment = (await call(s, 'mutation($o: ID!, $l: [ShipmentLineInput!]) { createShipment(order_id: $o, carrier: "INHOUSE", lines: $l) { id } }', {
            o: order.id, l: order.lines.map((l: any) => ({ order_line_id: l.id, qty: Number(l.qty) })),
        })).createShipment.id;
        await call(s, 'mutation($id: ID!) { setShipmentStatus(id: $id, status: "shipped") { id } }', { id: shipment });
        // A second order left as a draft.
        await call(s, 'mutation($c: String!, $w: String!, $l: [SoLineInput!]!) { createSalesOrder(customer_id: $c, warehouse_id: $w, lines: $l) { id } }', {
            c: await customer('CUS-HOTEL'), w: await warehouse('MAIN'), l: [line('SMP-WATER', 48)],
        });
    });
    await section('Leads, opportunity and activities', async () => (await call(s, '{ leads { id } }')).leads.length > 0, async () => {
        const lead = async (name: string, company: string, email: string, source: string) =>
            (await call(s, 'mutation($n: String!, $c: String, $e: String, $s: String) { createLead(name: $n, company: $c, email: $e, source: $s) { id } }', { n: name, c: company, e: email, s: source })).createLead.id;
        const first = await lead('Dana Lopez', 'Sunrise Gym', 'dana@sunrisegym.example', 'website');
        await lead('Mark Chen', 'Chen & Co. Offices', 'mark@chenco.example', 'referral');
        await lead('Priya Nair', 'Nair Events', 'priya@nairevents.example', 'trade show');
        const opp = (await call(s, 'mutation($id: ID!) { convertLead(id: $id, opportunity_name: "Gym smoothie bar supply", amount: 8400) { id } }', { id: first })).convertLead.id;
        await call(s, 'mutation($e: String!, $d: String) { createCrmActivity(entity_type: "opportunity", entity_id: $e, type: "call", subject: "Discuss weekly volumes", due_at: $d) { id } }', { e: opp, d: at(2, '10:00') });
        await call(s, 'mutation($e: String!, $d: String) { createCrmActivity(entity_type: "opportunity", entity_id: $e, type: "meeting", subject: "Tasting at the gym", due_at: $d) { id } }', { e: opp, d: at(5, '15:00') });
    });
    await section('Online storefront, listings and an order', async () => (await call(s, '{ ecomOrders { id } }')).ecomOrders.length > 0, async () => {
        await call(s, 'mutation { upsertEcomStorefront(name: "Demo Bakery Online", slug: "demo-bakery", currency: "USD", is_live: true, announcement: "Free delivery over $30", support_email: "shop@demo.example") { id } }');
        const items = await products();
        const have = (await call(s, '{ ecomListings { id product_id } }')).ecomListings;
        const listings: string[] = [];
        for (const sku of ['SMP-CROISSANT', 'SMP-MUFFIN', 'SMP-COFFEE']) {
            const p = items.find((x: any) => x.sku === sku);
            const existing = have.find((l: any) => l.product_id === p.id)?.id;
            if (existing) { listings.push(existing); continue; }
            const id = (await call(s, 'mutation($p: String!, $pr: Float!) { createEcomListing(product_id: $p, price: $pr) { id } }', { p: p.id, pr: Number(p.selling_price) })).createEcomListing.id;
            await call(s, 'mutation($id: ID!) { setEcomListingPublished(id: $id, is_published: true) { id } }', { id });
            listings.push(id);
        }
        await call(s, 'mutation($l: [EcomOrderLineInput!]!) { createEcomOrder(customer_name: "Jamie Park", email: "jamie@example.com", ship_to: "12 Elm St, Springfield", shipping_fee: 4.5, lines: $l) { id } }', {
            l: [{ listing_id: listings[0], qty: 6 }, { listing_id: listings[2], qty: 2 }],
        });
    });
    await section('Customer return', async () => (await call(s, '{ rmaReturns { id } }')).rmaReturns.length > 0, async () => {
        const items = await products();
        await call(s, 'mutation($w: String!, $c: String, $l: [RmaLineInput!]!) { createRma(warehouse_id: $w, customer_id: $c, reason: "damaged", notes: "Crushed in delivery", lines: $l) { id } }', {
            w: await warehouse('MAIN'), c: await customer('CUS-CAFE'), l: [{ product_id: items.find((x: any) => x.sku === 'SMP-MUFFIN').id, qty: 2, disposition: 'scrap' }],
        });
    });
}
// Run on its own: npx tsx prisma/sample/sales.ts  (npm run prisma:seed::sales)
if (isEntry(import.meta.url)) runApps([['sales', sales]]).catch((e) => { console.error(e.message ?? e); process.exit(1); });
