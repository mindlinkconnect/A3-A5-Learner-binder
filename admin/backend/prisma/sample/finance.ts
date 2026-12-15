// Finance: chart of accounts, banking, a journal entry, expense claim, budget, fixed asset, recurring billing; then
// invoices and a payment for the orders the Operations and Sales seeds made (skipped until they've run).
import { call, section, day, NeedsSeed, isEntry, runApps, type Session } from './lib.js';
export async function finance(s: Session) {
    await section('Chart of accounts and posting keys', async () => (await call(s, '{ accounts { code } }')).accounts.some((a: any) => a.code === '6300'), async () => {
        const accounts: [string, string, string][] = [
            ['1000', 'Cash on Hand', 'asset'], ['1010', 'Bank - Checking', 'asset'], ['1100', 'Accounts Receivable', 'asset'],
            ['1200', 'Inventory', 'asset'], ['1500', 'Equipment', 'asset'], ['1510', 'Accumulated Depreciation', 'asset'],
            ['2000', 'Accounts Payable', 'liability'], ['2050', 'Goods Received Not Invoiced', 'liability'], ['2100', 'Sales Tax Payable', 'liability'],
            ['2150', 'Tips Payable', 'liability'],
            ['3000', "Owner's Equity", 'equity'], ['4000', 'Sales Revenue', 'income'], ['4100', 'Service Charge Income', 'income'], ['4900', 'Cash Rounding', 'income'], ['5000', 'Cost of Goods Sold', 'expense'],
            ['5100', 'Waste & Spoilage', 'expense'], ['6000', 'Rent Expense', 'expense'], ['6100', 'Utilities Expense', 'expense'],
            ['6200', 'Salaries Expense', 'expense'], ['6300', 'Depreciation Expense', 'expense'],
        ];
        const ids: Record<string, string> = Object.fromEntries((await call(s, '{ accounts { id code } }')).accounts.map((a: any) => [a.code, a.id]));
        for (const [code, name, type] of accounts) {
            if (ids[code]) continue;
            ids[code] = (await call(s, 'mutation($c: String!, $n: String!, $t: String!) { createAccount(code: $c, name: $n, type: $t) { id } }', { c: code, n: name, t: type })).createAccount.id;
        }
        // Posting keys the subscribers and documents look up (core/accounting/accounts.ts).
        const keys: [string, string][] = [
            ['cash', '1000'], ['bank', '1010'], ['ar', '1100'], ['inventory', '1200'], ['ap', '2000'], ['grni', '2050'],
            ['tax_payable', '2100'], ['sales_revenue', '4000'], ['cogs', '5000'], ['waste_expense', '5100'],
            // The POS: tips belong to staff, service charge and cash rounding are kept apart from sales
            ['tips_payable', '2150'], ['service_charge', '4100'], ['cash_rounding', '4900'],
        ];
        for (const [key, code] of keys) {
            await call(s, 'mutation($k: String!, $a: String!) { setAccountMapping(key: $k, account_id: $a) { id } }', { k: key, a: ids[code] });
        }
    });
    // Its own step, so demo data loaded before gift cards and loyalty existed gets them too
    await section('Gift card and loyalty accounts', async () => (await call(s, '{ accounts { code } }')).accounts.some((a: any) => a.code === '2160'), async () => {
        const ids: Record<string, string> = Object.fromEntries((await call(s, '{ accounts { id code } }')).accounts.map((a: any) => [a.code, a.id]));
        for (const [code, name, type, key] of [['2160', 'Gift Cards Outstanding', 'liability', 'gift_card_liability'], ['6400', 'Loyalty Points Expense', 'expense', 'loyalty_expense']]) {
            const id = ids[code] ?? (await call(s, 'mutation($c: String!, $n: String!, $t: String!) { createAccount(code: $c, name: $n, type: $t) { id } }', { c: code, n: name, t: type })).createAccount.id;
            await call(s, 'mutation($k: String!, $a: String!) { setAccountMapping(key: $k, account_id: $a) { id } }', { k: key, a: id });
        }
    });
    await section('Delivery platform account', async () => (await call(s, '{ accounts { code } }')).accounts.some((a: any) => a.code === '1160'), async () => {
        const a = (await call(s, 'mutation($c: String!, $n: String!, $t: String!) { createAccount(code: $c, name: $n, type: $t) { id } }', { c: '1160', n: 'Due from Delivery Platforms', t: 'asset' })).createAccount;
        await call(s, 'mutation($k: String!, $a: String!) { setAccountMapping(key: $k, account_id: $a) { id } }', { k: 'platform_receivable', a: a.id });
    });
    // Card sales wait in clearing until the acquirer's payout lands; payouts net of fees (Bank reconciliation → Payouts)
    await section('Card clearing and payment fee accounts', async () => (await call(s, '{ accounts { code } }')).accounts.some((a: any) => a.code === '1170'), async () => {
        const ids: Record<string, string> = Object.fromEntries((await call(s, '{ accounts { id code } }')).accounts.map((a: any) => [a.code, a.id]));
        for (const [code, name, type, key] of [['1170', 'Card Clearing', 'asset', 'card_clearing'], ['6450', 'Card and Platform Fees', 'expense', 'payment_fees']]) {
            const id = ids[code] ?? (await call(s, 'mutation($c: String!, $n: String!, $t: String!) { createAccount(code: $c, name: $n, type: $t) { id } }', { c: code, n: name, t: type })).createAccount.id;
            await call(s, 'mutation($k: String!, $a: String!) { setAccountMapping(key: $k, account_id: $a) { id } }', { k: key, a: id });
        }
    });
    await section('Fiscal year, periods and payment terms', async () => (await call(s, '{ fiscalYears { code } }')).fiscalYears.length > 0, async () => {
        const year = new Date().getFullYear();
        await call(s, 'mutation($c: String!, $f: String!, $t: String!) { createFiscalYear(code: $c, start_date: $f, end_date: $t) { id } }', { c: `FY${year}`, f: `${year}-01-01`, t: `${year}-12-31` });
        const month = new Date().getMonth() + 1;
        for (const m of [month - 1, month].filter((m) => m >= 1)) {
            const mm = String(m).padStart(2, '0');
            const end = new Date(Date.UTC(year, m, 0)).getUTCDate();
            await call(s, 'mutation($c: String!, $f: String, $t: String) { createFiscalPeriod(code: $c, start_date: $f, end_date: $t) { id } }', { c: `${year}-${mm}`, f: `${year}-${mm}-01`, t: `${year}-${mm}-${end}` });
        }
        for (const [code, name, days] of [['NET30', 'Net 30', 30], ['NET15', 'Net 15', 15], ['COD', 'Cash on delivery', 0]] as const) {
            await call(s, 'mutation($c: String!, $n: String!, $d: Int) { createPaymentTerm(code: $c, name: $n, days_due: $d) { id } }', { c: code, n: name, d: days });
        }
        await call(s, 'mutation { createCostCenter(code: "ADMIN", name: "Administration") { id } }');
        await call(s, 'mutation { createCostCenter(code: "OPS", name: "Operations") { id } }');
    });
    await section('Bank accounts and transactions', async () => (await call(s, '{ bankAccounts { id } }')).bankAccounts.length > 0, async () => {
        const { accounts } = await call(s, '{ accounts { id code } }');
        const gl = (code: string) => accounts.find((a: any) => a.code === code)?.id;
        const bank = (await call(s, 'mutation($g: String) { createBankAccount(name: "Main Checking", type: "bank", bank_name: "Sample Bank", account_number: "001-234567", currency: "USD", gl_account_id: $g, opening_balance: 50000) { id } }', { g: gl('1010') })).createBankAccount.id;
        const cash = (await call(s, 'mutation($g: String) { createBankAccount(name: "Petty Cash", type: "cash", currency: "USD", gl_account_id: $g, opening_balance: 2000) { id } }', { g: gl('1000') })).createBankAccount.id;
        await call(s, 'mutation($b: ID!, $d: String) { addBankTransaction(bank_account_id: $b, description: "Customer deposit", type: "deposit", amount: 3500, txn_date: $d) { id } }', { b: bank, d: day(-6) });
        await call(s, 'mutation($b: ID!, $d: String) { addBankTransaction(bank_account_id: $b, description: "Office rent", type: "withdrawal", amount: 2500, txn_date: $d) { id } }', { b: bank, d: day(-4) });
        await call(s, 'mutation($f: ID!, $t: ID!, $d: String) { createCashTransfer(from_account_id: $f, to_account_id: $t, amount: 500, transfer_date: $d, memo: "Top up petty cash") { id } }', { f: bank, t: cash, d: day(-3) });
        await call(s, 'mutation($b: ID!, $d: String) { createCheck(bank_account_id: $b, check_number: "100245", payee: "City Utilities", amount: 380, check_date: $d, memo: "Electricity") { id } }', { b: bank, d: day(-2) });
    });
    await section('Journal entry, expense claim and budget', async () => (await call(s, '{ budgets { id } }')).budgets.length > 0, async () => {
        const { accounts } = await call(s, '{ accounts { id code } }');
        const gl = (code: string) => accounts.find((a: any) => a.code === code)?.id;
        await call(s, 'mutation($l: [JournalLineInput!]!) { createJournalEntry(memo: "Monthly rent", lines: $l) { id } }', {
            l: [{ account_id: gl('6000'), debit: 2500, memo: 'Rent' }, { account_id: gl('1010'), credit: 2500, memo: 'Paid from checking' }],
        });
        const claim = (await call(s, 'mutation { createExpenseClaim(claimant: "Finance Owner", title: "Client visit", currency: "USD") { id } }')).createExpenseClaim.id;
        await call(s, 'mutation($c: ID!, $d: String) { addExpenseLine(claim_id: $c, description: "Taxi", amount: 45, category: "Travel", expense_date: $d) { id } }', { c: claim, d: day(-5) });
        await call(s, 'mutation($c: ID!, $d: String) { addExpenseLine(claim_id: $c, description: "Lunch with client", amount: 82.5, category: "Meals", expense_date: $d) { id } }', { c: claim, d: day(-5) });
        await call(s, 'mutation($c: ID!) { submitExpenseClaim(id: $c) { id } }', { c: claim });
        const budget = (await call(s, 'mutation($y: String!) { createBudget(name: "Operating budget", fiscal_year: $y) { id } }', { y: `FY${new Date().getFullYear()}` })).createBudget.id;
        for (const [code, amount] of [['6000', 30000], ['6100', 6000], ['6200', 120000]] as const) {
            await call(s, 'mutation($b: ID!, $a: String!, $m: Float!) { addBudgetLine(budget_id: $b, account_id: $a, amount: $m) { id } }', { b: budget, a: gl(code), m: amount });
        }
    });
    await section('Fixed asset and recurring billing', async () => (await call(s, '{ fixedAssets { id } }').catch(() => ({ fixedAssets: [] }))).fixedAssets.length > 0, async () => {
        const { accounts } = await call(s, '{ accounts { id code } }');
        const gl = (code: string) => accounts.find((a: any) => a.code === code)?.id;
        await call(s, `mutation($d: String, $a: String, $e: String, $x: String) {
            createFixedAsset(code: "EQ-001", name: "Delivery van", category: "Vehicles", acquisition_date: $d, cost: 28000, salvage_value: 4000, useful_life_months: 60,
                gl_asset_account_id: $a, gl_expense_account_id: $e, gl_accum_account_id: $x) { id } }`, { d: day(-90), a: gl('1500'), e: gl('6300'), x: gl('1510') });
        await call(s, 'mutation($n: String!) { createRecurringBilling(customer: "Bright Cafe", description: "Monthly maintenance plan", amount: 150, interval: "monthly", next_run: $n) { id } }', { n: day(10) });
    });
}

export async function invoices(s: Session) {
    await section('Customer and supplier invoices, payments', async () => (await call(s, '{ customerInvoices { id } }')).customerInvoices.length > 0, async () => {
        const [{ salesOrders }, { purchaseOrders }, { bankAccounts }] = await Promise.all([
            call(s, '{ salesOrders { id customer_id status lines { product_id qty unit_price } } }'),
            call(s, '{ purchaseOrders { id supplier_id status lines { received_qty unit_price } receipts { id } } }'),
            call(s, '{ bankAccounts { gl_account_id name } }'),
        ]);
        const shipped = salesOrders.find((o: any) => o.status === 'shipped');
        const received = purchaseOrders.find((o: any) => o.receipts?.length);
        if (!shipped || !received) throw new NeedsSeed('needs the shipped sales order and received purchase order: run the ops and sales seeds first');
        const bank = bankAccounts.find((b: any) => b.name === 'Main Checking')?.gl_account_id;
        const invoice = (await call(s, 'mutation($c: String!, $o: String, $d: String, $l: [InvoiceLineInput!]!) { createCustomerInvoice(customer_id: $c, order_id: $o, due_date: $d, lines: $l) { id total } }', {
            c: shipped.customer_id, o: shipped.id, d: day(30),
            l: shipped.lines.map((l: any) => ({ product_id: l.product_id, description: 'Weekly order', qty: Number(l.qty), unit_price: Number(l.unit_price) })),
        })).createCustomerInvoice;
        // Half paid, so the invoice shows as partly paid on receivables and aging.
        const half = Math.round(Number(invoice.total) * 50) / 100;
        await call(s, 'mutation($p: String!, $a: Float!, $acc: String, $d: String, $al: [PaymentAllocationInput!]) { recordPayment(direction: "in", party_id: $p, amount: $a, account_id: $acc, payment_date: $d, memo: "Partial payment", allocations: $al) { id } }', {
            p: shipped.customer_id, a: half, acc: bank, d: day(-1), al: [{ invoice_type: 'CustomerInvoice', invoice_id: invoice.id, amount: half }],
        });
        // Billed for what was received, so the three-way match (order, receipt, invoice) passes.
        const receivedValue = Math.round(received.lines.reduce((t: number, l: any) => t + Number(l.received_qty) * Number(l.unit_price), 0) * 100) / 100;
        await call(s, 'mutation($s: String!, $po: String, $g: String, $d: String, $t: Float!) { createSupplierInvoice(supplier_id: $s, po_id: $po, grn_id: $g, due_date: $d, subtotal: $t) { id } }', {
            s: received.supplier_id, po: received.id, g: received.receipts[0].id, d: day(25), t: receivedValue,
        });
    });
}
// Run on its own: npx tsx prisma/sample/finance.ts  (npm run prisma:seed::finance)
if (isEntry(import.meta.url)) runApps([['finance', finance], ['finance', invoices]]).catch((e) => { console.error(e.message ?? e); process.exit(1); });
