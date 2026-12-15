// Shared setup for tests that run the real accounting services on memoryPrisma: a chart of accounts with the usual
// posting keys mapped, and ways to read the ledger back.
import type { memoryPrisma } from './memoryPrisma.js';
export const T = 't1', C = 'c1';
export const actor = { id: 'u1', permission: { hierarchy_rank: 100 } };
type Db = ReturnType<typeof memoryPrisma>;
export const CHART: [code: string, name: string, type: string, key?: string][] = [
    ['1000', 'Cash on Hand', 'asset', 'cash'], ['1010', 'Bank', 'asset', 'bank'], ['1100', 'Accounts Receivable', 'asset', 'ar'],
    ['1150', 'Creditable Withholding Tax', 'asset', 'cwt_receivable'], ['1200', 'Inventory', 'asset', 'inventory'], ['1500', 'Equipment', 'asset'],
    ['1510', 'Accumulated Depreciation', 'asset'], ['2000', 'Accounts Payable', 'liability', 'ap'], ['2050', 'Goods Received Not Invoiced', 'liability', 'grni'], ['2100', 'VAT Payable', 'liability', 'tax_payable'],
    ['2300', 'Deferred Revenue', 'liability'], ['3000', 'Owner Equity', 'equity'], ['4000', 'Sales', 'income', 'sales_revenue'],
    ['4100', 'Service Revenue', 'income'], ['5000', 'Cost of Sales', 'expense', 'cogs'], ['6000', 'Rent', 'expense'], ['6100', 'Office Supplies', 'expense'],
    ['6300', 'Depreciation', 'expense'], ['7000', 'Gain or Loss on Disposal', 'expense'], ['7100', 'FX Gain or Loss', 'income', 'fx_gain_loss'],
];
export async function seedLedger(db: Db) {
    await db.company.create({ data: { id: C, name: 'Test Co', base_currency: 'PHP' } });
    const ids: Record<string, string> = {};
    for (const [code, name, type, key] of CHART) {
        const a = await db.account.create({ data: { tenant_id: T, company_id: C, code, name, type } });
        ids[code] = a.id;
        if (key) await db.accountMapping.create({ data: { tenant_id: T, company_id: C, key, scope_type: 'company', scope_id: '', account_id: a.id } });
    }
    return ids;
}
/** Net balance of an account by code: debits minus credits */
export const balance = (db: Db, code: string) => {
    const acct = db._rows('account').find((a: any) => a.code === code);
    const v = db._rows('journalLine').filter((l: any) => l.account_id === acct.id).reduce((t: number, l: any) => t + Number(l.debit) - Number(l.credit), 0);
    return Math.round(v * 100) / 100;
};
/** Every entry balances, and so does the whole ledger */
export const ledgerBalanced = (db: Db) => {
    for (const e of db._rows('journalEntry')) {
        const lines = db._rows('journalLine').filter((l: any) => l.entry_id === e.id);
        const d = lines.reduce((t: number, l: any) => t + Number(l.debit) - Number(l.credit), 0);
        if (Math.abs(d) > 0.005) return `${e.number} is off by ${d}`;
    }
    return true;
};
