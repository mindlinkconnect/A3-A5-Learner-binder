// The ledger is finance's (database per app, step 5): the other apps ask finance to post, by an event saved in their
// own transaction (the event outbox), and finance posts it (finance/backend/src/modules/accounting/ledger.ts).
// What can be refused at once still is: too few lines, unbalanced, a closed period (finance's periods, copied here).
import prisma from '../../lib/prisma.js';
import { eventBus } from '../events/bus.js';
export interface JournalLineInput {
    account_id: string;
    debit?: number;
    credit?: number;
    memo?: string;
}
type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
export type JournalInput = { memo?: string; ref_type?: string; ref_id?: string; reverses_id?: string; entry_date?: Date; created_by?: string | null; lines: JournalLineInput[] };
/**
 * Lines in the currency's smallest unit (cents, fils, yen), still balanced: amounts worked out to four decimals (POS
 * net sales, prorated tax) would otherwise leave balances no report can show, so the largest line takes what rounding
 * each line alone leaves over. Lines that round to nothing on both sides are dropped.
 */
export function roundLines<L extends { debit?: number; credit?: number }>(lines: L[], digits = 2): L[] {
    const f = 10 ** digits;
    const r = (n: number) => Math.round((n + Math.sign(n) * Number.EPSILON) * f) / f;
    const out = lines.map((l) => ({ ...l, debit: r(l.debit ?? 0), credit: r(l.credit ?? 0) }));
    const diff = r(out.reduce((t, l) => t + l.debit - l.credit, 0));
    if (diff && out.length) {
        const top = out.reduce((a, b) => (Math.max(b.debit, b.credit) > Math.max(a.debit, a.credit) ? b : a));
        if (top.debit > 0) top.debit = r(top.debit - diff); else top.credit = r(top.credit + diff);
    }
    return out.filter((l) => l.debit || l.credit);
}
/** At least two lines, debits equal to credits */
export function checkLines(lines: JournalLineInput[]) {
    const debits = lines.reduce((s, l) => s + (l.debit ?? 0), 0);
    const credits = lines.reduce((s, l) => s + (l.credit ?? 0), 0);
    if (lines.length < 2) throw new Error('A journal entry needs at least two lines');
    if (Math.abs(debits - credits) > 0.005) throw new Error(`Journal entry does not balance: debits ${debits} ≠ credits ${credits}`);
}
export async function assertPeriodOpen(tx: Tx, tenantId: string, companyId: string, date: Date) {
    const closed = await (tx as any).fiscalPeriod.findFirst({
        where: { tenant_id: tenantId, company_id: companyId, status: 'closed', start_date: { lte: date }, end_date: { gte: date } },
        select: { code: true },
    });
    if (closed) throw new Error(`Accounting period ${closed.code} is closed — cannot post on ${date.toISOString().slice(0, 10)}`);
}
/** Asks finance to post this entry, with the caller's change (same transaction); finance posts it once per reference. */
export async function postJournal(tx: Tx, tenantId: string, companyId: string, input: JournalInput): Promise<{ request_id: string }> {
    checkLines(input.lines);
    const entryDate = input.entry_date ?? new Date();
    await assertPeriodOpen(tx, tenantId, companyId, entryDate);
    const e = await eventBus.publish({
        type: 'journal.requested', tenantId, actorId: input.created_by ?? null,
        payload: { company_id: companyId, ...input, entry_date: entryDate.toISOString() },
    }, tx as any);
    return { request_id: e.id };
}
/** Asks finance to post the reverse of the entry it posted for a reference (a POS sale refunded) */
export async function reverseJournal(
    tx: Tx, tenantId: string, companyId: string,
    input: { of: { ref_type: string; ref_id: string }; memo?: string; ref_type: string; ref_id: string; created_by?: string | null },
): Promise<{ request_id: string }> {
    const { of, ...rest } = input;
    const e = await eventBus.publish({ type: 'journal.requested', tenantId, actorId: input.created_by ?? null, payload: { company_id: companyId, ...rest, reverse_of: of } }, tx as any);
    return { request_id: e.id };
}
/** The trial balance as an accountant reads it: each account's net balance on its debit or credit side, to the cent */
export function netBalances<T extends { debit: number; credit: number }>(rows: T[]) {
    return rows.map((r) => {
        const net = Math.round((r.debit - r.credit) * 100) / 100;
        return { ...r, debit_total: r.debit, credit_total: r.credit, debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0 };
    });
}
