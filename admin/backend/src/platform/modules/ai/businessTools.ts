/**
 * What the in-app assistant may look up about the business, as functions the model can call. Each one is read-only,
 * stays in the active company, and belongs to a page: a user gets only the functions of pages their role can open,
 * and each call checks that again, so the assistant never shows more than the screens would. Results are short JSON
 * with the page to open for the full picture.
 */
import prisma from '../../lib/prisma.js';
/** Tables in the calling app's own database (finance's, ops's), not in admin's schema: untyped here */
const appDb: any = prisma;
import { requireCompanyId, requireTenantId } from '../../core/tenancy/context.js';
import { assertPathAccess } from '../../core/org/page-guard.js';
import { dayRange } from '../../lib/dates.js';
import { clockEvents } from '../../core/hr/attendance.js';
import type { AppTools, Tool, ToolCall } from '../../ai/run.js';

type User = { id: string; permission_id?: string | null; [k: string]: any };
export const N = (v: unknown) => Number(v ?? 0) || 0;
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const MAX_CHARS = 8000;
export const DATE = { type: 'string', description: 'A day as YYYY-MM-DD in the company\'s time zone' };
export const STORE = { type: 'string', description: 'A store\'s name (or part of it) or id; leave out for all stores' };

export async function zone() {
    const c = await prisma.company.findUnique({ where: { id: requireCompanyId() }, select: { timezone: true, base_currency: true, name: true } });
    const tz = c?.timezone || 'UTC';
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    return { tz, today, currency: c?.base_currency ?? null, company: c?.name ?? '' };
}
export const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export async function period(args: Record<string, unknown>) {
    const z = await zone();
    const from = isDay(args.from) ? args.from : z.today;
    const to = isDay(args.to) ? args.to : from;
    if (to < from) throw new Error('"to" is before "from"');
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
    if (days > 366) throw new Error('Ask for a year at most');
    return { ...z, from, to, days, start: dayRange(from, z.tz).from, end: dayRange(to, z.tz).to };
}
export async function stores(): Promise<{ id: string; name: string }[]> {
    return appDb.warehouse.findMany({ where: { tenant_id: requireTenantId(), company_id: requireCompanyId() }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
}
/** A store from a name the user typed ("makati") or an id; null for all stores; an error naming the stores when unclear */
export async function storeOf(arg: unknown, required = false) {
    const list = await stores();
    const s = typeof arg === 'string' ? arg.trim() : '';
    if (!s) { if (required && list.length === 1) return list[0]; if (required) throw new Error(`Say which store: ${list.map((w) => w.name).join(', ')}`); return null; }
    const hit = list.find((w) => w.id === s) ?? list.find((w) => w.name.toLowerCase() === s.toLowerCase()) ?? (() => { const m = list.filter((w) => w.name.toLowerCase().includes(s.toLowerCase())); return m.length === 1 ? m[0] : null; })();
    if (!hit) throw new Error(`No single store matches "${s}". The stores are: ${list.map((w) => w.name).join(', ')}`);
    return hit;
}

export type Def = { name: string; description: string; pages: string[]; parameters: object; run: (args: Record<string, unknown>) => Promise<unknown> };
const DEFS: Def[] = [
    {
        name: 'list_stores', pages: ['/pos/today', '/pos/receipts', '/inventory/stock', '/pos/alerts', '/procurement/suggested', '/pos/supplies'],
        description: 'The company\'s stores (warehouses), the time zone, today\'s date and the currency.',
        parameters: { type: 'object', properties: {} },
        run: async () => ({ ...(await zone()), stores: (await stores()).map((s) => s.name) }),
    },
    {
        name: 'stock_levels', pages: ['/inventory/stock'],
        description: 'Stock on hand of items matching a search (name or SKU), per store, with reorder points; or the items at or below their reorder point when no search is given.',
        parameters: { type: 'object', properties: { search: { type: 'string', description: 'Part of the item\'s name or SKU' }, store: STORE } },
        run: async (a) => {
            const store = await storeOf(a.store);
            const q = typeof a.search === 'string' ? a.search.trim() : '';
            const products = await appDb.product.findMany({ where: { tenant_id: requireTenantId(), deleted_at: null, ...(q ? { OR: [{ name: { contains: q } }, { sku: { contains: q } }] } : {}) }, select: { id: true, name: true, sku: true, reorder_point: true, uom: { select: { code: true } } }, take: q ? 20 : 500 });
            const levels = await appDb.stockLevel.findMany({ where: { tenant_id: requireTenantId(), company_id: requireCompanyId(), state: 'available', product_id: { in: products.map((p: any) => p.id) }, ...(store ? { warehouse_id: store.id } : {}) }, select: { product_id: true, warehouse_id: true, qty: true } });
            const names = new Map((await stores()).map((s) => [s.id, s.name]));
            const rows = products.map((p: any) => {
                const at = levels.filter((l: any) => l.product_id === p.id);
                const total = at.reduce((t: number, l: any) => t + N(l.qty), 0);
                return { item: p.name, sku: p.sku, uom: p.uom?.code ?? null, on_hand: r2(total), reorder_point: N(p.reorder_point), by_store: at.map((l: any) => ({ store: names.get(l.warehouse_id) ?? l.warehouse_id, qty: r2(N(l.qty)) })) };
            });
            return { store: store?.name ?? 'all stores', items: q ? rows : rows.filter((r: any) => r.reorder_point > 0 && r.on_hand <= r.reorder_point).slice(0, 30), page: '/inventory/stock' };
        },
    },
    {
        name: 'attendance_day', pages: ['/human_resources/attendance', '/pos/today'],
        description: 'Who clocked in and out on a day (default today): first in, last out, and who is still in.',
        parameters: { type: 'object', properties: { date: DATE } },
        run: async (a) => {
            const z = await zone();
            const day = isDay(a.date) ? a.date : z.today;
            const { from, to } = dayRange(day, z.tz);
            const events = await clockEvents(from, to);
            const t = (d: Date) => d.toLocaleTimeString('en-US', { timeZone: z.tz, hour: 'numeric', minute: '2-digit' });
            const m = new Map<string, { name: string; first_in: string | null; last_out: string | null; last: string }>();
            for (const e of events) {
                const r = m.get(e.employee_id) ?? { name: `${e.first_name} ${e.last_name}`.trim(), first_in: null, last_out: null, last: '' };
                if (e.direction === 'in' && !r.first_in) r.first_in = t(e.captured_at);
                if (e.direction === 'out') r.last_out = t(e.captured_at);
                r.last = e.direction; m.set(e.employee_id, r);
            }
            return { date: day, people: [...m.values()].map((r) => ({ name: r.name, first_in: r.first_in, last_out: r.last_out, still_in: r.last === 'in' })), page: '/human_resources/attendance' };
        },
    },
];

/** Functions an app adds for its own pages, on its own tables (pos/aiTools.ts: sales and items; procurement/aiTools.ts), registered when that app starts. */
const registered: Def[] = [];
export function registerBusinessTools(defs: Def[]) { for (const d of defs) if (!registered.some((r) => r.name === d.name)) registered.push(d); }

/** One of the function's pages that is in the user's menu and their role can read */
async function allowed(user: User, d: Def, menu: Set<string>) {
    const pages = d.pages.filter((p) => menu.has(p));
    if (!pages.length) return false;
    try { await assertPathAccess(user, pages, 'read'); return true; } catch { return false; }
}

/**
 * The functions this user can use, ready for the assistant's run: a page of theirs must be in their own menus (menu =
 * the pages of the app they're in, from accountSnapshot) and the role must be allowed to read it.
 */
export async function businessTools(user: User, menu: Set<string>): Promise<AppTools | null> {
    const mine: Def[] = [];
    for (const d of [...DEFS, ...registered]) if (await allowed(user, d, menu)) mine.push(d);
    if (!mine.length) return null;
    const tools: Tool[] = mine.map((d) => ({ name: d.name, description: d.description, files: [], parameters: d.parameters }));
    return {
        tools,
        call: async (c: ToolCall) => {
            const d = mine.find((x) => x.name === c.name);
            if (!d) return `There is no function called ${c.name}.`;
            // The role is checked again at the call, in case it changed during the conversation
            if (!(await allowed(user, d, menu))) return 'Your role can\'t open that information.';
            try {
                const text = JSON.stringify(await d.run(c.args ?? {}));
                return text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}… (cut short: ask for less, e.g. one store or fewer days)` : text;
            } catch (e: any) { return `Couldn't look that up: ${e.message}`; }
        },
    };
}
export const toolNames = () => [...DEFS, ...registered].map((d) => d.name);
