// POS: a closed shift with receipts and an open one at the Store Front (from the Operations seed).
import { call, section, NeedsSeed, isEntry, runApps, type Session } from './lib.js';
export async function pos(s: Session) {
    // Done once there are receipts: a run that failed after opening a session is retried, not skipped.
    await section('POS sessions and receipts', async () => (await call(s, '{ posOrders(status: "paid", limit: 1) { id } }')).posOrders.length > 0, async () => {
        const [{ erpProducts }, { erpWarehouses }] = await Promise.all([
            call(s, '{ erpProducts(search: "SMP-", limit: 50) { items { id sku selling_price } } }'),
            call(s, '{ erpWarehouses { id code } }'),
        ]);
        const store = erpWarehouses.find((w: any) => w.code === 'STORE')?.id;
        if (!store) throw new NeedsSeed('no Store Front warehouse: run the ops seed first');
        const p = (sku: string) => erpProducts.items.find((x: any) => x.sku === sku);
        const line = (sku: string, qty: number) => ({ product_id: p(sku).id, qty, unit_price: Number(p(sku).selling_price) });
        // Cash hands over a round note and gets change; a card pays exactly what the server quotes (tax included).
        const sell = async (session: string, lines: ReturnType<typeof line>[], method: string) => {
            const { posQuote } = await call(s, 'query($s: String!, $l: [PosLineInput!]!) { posQuote(session_id: $s, lines: $l) { total cash_total } }', { s: session, l: lines });
            const amount = method === 'cash' ? Math.ceil(posQuote.cash_total / 5) * 5 : posQuote.total;
            await call(s, 'mutation($s: String!, $l: [PosLineInput!]!, $p: [PosPaymentInput!]!) { posCheckout(session_id: $s, lines: $l, payments: $p) { id total } }', {
                s: session, l: lines, p: [{ method, amount }],
            });
        };
        // Yesterday's shift, closed and counted; today's still open on the terminal.
        const leftOpen = (await call(s, '{ posSessions(status: "open") { id warehouse_id terminal } }')).posSessions.find((x: any) => x.warehouse_id === store && x.terminal === 'Counter 1')?.id;
        const closed = leftOpen ?? (await call(s, 'mutation($w: String!) { openPosSession(warehouse_id: $w, terminal: "Counter 1", opening_float: 200) { id } }', { w: store })).openPosSession.id;
        await sell(closed, [line('SMP-COFFEE', 2), line('SMP-CROISSANT', 2)], 'cash');
        await sell(closed, [line('SMP-TEA', 1), line('SMP-MUFFIN', 1)], 'card');
        await sell(closed, [line('SMP-WATER', 3)], 'cash');
        const { posSessions } = await call(s, '{ posSessions { id expected_cash } }');
        const expected = Number(posSessions.find((x: any) => x.id === closed)?.expected_cash ?? 200);
        await call(s, 'mutation($id: ID!, $c: Float!) { closePosSession(id: $id, counted_cash: $c, notes: "Short by a dollar") { id } }', { id: closed, c: expected - 1 });
        const open = (await call(s, 'mutation($w: String!) { openPosSession(warehouse_id: $w, terminal: "Counter 1", opening_float: 200) { id } }', { w: store })).openPosSession.id;
        await sell(open, [line('SMP-COFFEE', 1), line('SMP-MUFFIN', 2)], 'cash');
    });
    // Restaurant: six tables, coffee add-ons, and table 1 seated with its drinks sent to the bar.
    await section('POS tables and an open ticket', async () => (await call(s, '{ posModifierGroups { id } }')).posModifierGroups.length > 0, async () => {
        const [{ erpProducts }, { erpWarehouses }, { posSessions }] = await Promise.all([
            call(s, '{ erpProducts(search: "SMP-", limit: 50) { items { id sku } } }'),
            call(s, '{ erpWarehouses { id code } }'),
            call(s, '{ posSessions(status: "open") { id warehouse_id } }'),
        ]);
        const store = erpWarehouses.find((w: any) => w.code === 'STORE')?.id;
        const session = posSessions.find((x: any) => x.warehouse_id === store)?.id;
        if (!store || !session) throw new NeedsSeed('no open session at the Store Front: run the POS sessions section first');
        const p = (sku: string) => erpProducts.items.find((x: any) => x.sku === sku).id;
        const tables: string[] = [];
        for (const [i, area] of ['Main', 'Main', 'Main', 'Main', 'Terrace', 'Terrace'].entries()) {
            const t = await call(s, 'mutation($w: String!, $i: DiningTableInput!) { posCreateTable(warehouse_id: $w, input: $i) { id } }', {
                w: store, i: { name: `T${i + 1}`, area, seats: i < 4 ? 4 : 2, pos_x: (i % 3) * 120, pos_y: Math.floor(i / 3) * 120 },
            });
            tables.push(t.posCreateTable.id);
        }
        const group = await call(s, 'mutation($g: PosModifierGroupInput!) { posSaveModifierGroup(input: $g) { id modifiers { id name } } }', {
            g: { name: 'Coffee add-ons', min_select: 0, max_select: 3, modifiers: [{ name: 'Oat milk', price: 0.5 }, { name: 'Extra shot', price: 0.75 }, { name: 'Decaf' }] },
        });
        await call(s, 'mutation($p: String!, $g: [String!]!) { posSetProductModifierGroups(product_id: $p, group_ids: $g) { id } }', { p: p('SMP-COFFEE'), g: [group.posSaveModifierGroup.id] });
        const oat = group.posSaveModifierGroup.modifiers.find((m: any) => m.name === 'Oat milk').id;
        const ticket = await call(s, 'mutation($s: String!, $t: String, $l: [PosLineInput!]) { posOpenTicket(session_id: $s, order_type: "dine_in", table_id: $t, covers: 2, lines: $l) { id } }', {
            s: session, t: tables[0],
            l: [
                { product_id: p('SMP-COFFEE'), qty: 2, course: 1, seat: 1, modifiers: [{ modifier_id: oat }] },
                { product_id: p('SMP-CROISSANT'), qty: 2, course: 2 },
            ],
        });
        await call(s, 'mutation($o: ID!) { posFireTicket(order_id: $o, course: 1) { id } }', { o: ticket.posOpenTicket.id });
    });
}
// Run on its own: npx tsx prisma/sample/pos.ts  (npm run prisma:seed::pos)
if (isEntry(import.meta.url)) runApps([['pos', pos]]).catch((e) => { console.error(e.message ?? e); process.exit(1); });
