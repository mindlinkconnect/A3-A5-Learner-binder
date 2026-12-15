import type { ReactNode } from 'react';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
import * as ui from '../../lib/ui';
export const gql = (query: string, variables?: any) =>
    api.post('/graphql', { query, variables }).then(r => {
        if (r.data.errors) throw new Error(r.data.errors[0]?.message);
        return r.data.data;
    }, (e) => {
        // Apollo Server 5 answers bad variables with HTTP 400 and the GraphQL error in the body: show that message.
        throw new Error(e?.response?.data?.errors?.[0]?.message ?? e.message);
    });
// One style set: these are lib/ui.ts at the compact size the ERP screens use (docs/ui/DESIGN-SYSTEM.md §2).
// Inputs get a min height, not a fixed one, because many <textarea>s use inputCls and size by `rows`.
export const inputCls = cn(ui.inputCls, 'h-auto min-h-8 px-2.5 py-1.5');
export const labelCls = 'text-xs text-muted-foreground mb-1 block';
export const btnPrimary = cn(ui.btnPrimary, ui.btnSm);
// Bordered, so it is lib/ui's outline button (lib/ui's btnGhost has no border).
export const btnGhost = cn(ui.btnOutline, ui.btnSm);
export const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString() : '—');
export const fmtDateTime = (s?: string | null) => (s ? new Date(s).toLocaleString() : '—');
// The currency's own decimals (JPY 0, USD 2, KWD 3); 2 when no or an unknown code is given.
const currencyDigits = (currency?: string) => {
    if (!currency) return 2;
    try { return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; }
};
export const fmtMoney = (n: number | null | undefined, currency?: string) => {
    const d = currencyDigits(currency);
    return `${currency ? currency + ' ' : ''}${Number(n ?? 0).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d })}`;
};
type Tone = 'green' | 'blue' | 'amber' | 'red' | 'purple' | 'muted';
const TONE_CLS: Record<Tone, string> = {
    green: 'bg-success/15 text-success',
    blue: 'bg-info/15 text-info',
    amber: 'bg-warning/15 text-warning',
    red: 'bg-destructive/15 text-destructive',
    purple: 'bg-lilac/15 text-lilac',
    muted: 'bg-muted text-muted-foreground',
};
const STATUS_TONES: Record<string, Tone> = {
    approved: 'green', active: 'green', paid: 'green', delivered: 'green', won: 'green',
    hired: 'green', completed: 'green', posted: 'green', published: 'green', fulfilled: 'green',
    live: 'green', confirmed: 'green', received: 'green', done: 'green', open: 'green',
    submitted: 'blue', shipped: 'blue', in_transit: 'blue', interview: 'blue', packed: 'blue',
    processing: 'blue', contacted: 'blue', screening: 'blue', released: 'blue', in_progress: 'blue',
    pending: 'amber', draft: 'amber', on_hold: 'amber', prospecting: 'amber', proposal: 'amber',
    negotiation: 'amber', applied: 'amber', picked: 'amber', partial: 'amber', new: 'amber',
    pending_approval: 'amber', partially_received: 'blue', partially_shipped: 'blue', sent: 'blue',
    rejected: 'red', cancelled: 'red', lost: 'red', closed: 'red', refunded: 'red',
    returned: 'red', terminated: 'red', inactive: 'red', archived: 'red',
    offer: 'purple', qualified: 'purple', converted: 'purple',
    // binder
    signed: 'green', met: 'green', granted: 'green', present: 'green', scheduled: 'blue',
    amended: 'purple', voided: 'red', revoked: 'red', expired: 'red',
    mastered: 'green', on_track: 'green', needs_attention: 'amber', no_data: 'muted',
    // HR attendance
    absent: 'red', ob: 'blue', leave: 'amber', holiday: 'purple', upcoming: 'muted', on_leave: 'amber',
};
export function StatusBadge({ value }: { value: string | null | undefined }) {
    const v = String(value ?? '—');
    const tone = STATUS_TONES[v] ?? 'muted';
    return (
        <span className={`text-[10px] px-1.5 py-0.5 rounded-md whitespace-nowrap ${TONE_CLS[tone]}`}>
            {v.replace(/_/g, ' ')}
        </span>
    );
}
export function ErrorBanner({ message }: { message: string | null }) {
    if (!message) return null;
    return <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg shrink-0">{message}</div>;
}
export type ProductOption = { id: string; sku: string; name: string };
export type DraftLine = { product_id: string; qty: string; unit_price: string };
export const emptyDraftLine: DraftLine = { product_id: '', qty: '', unit_price: '' };
export function ProductLinesEditor({ lines, setLines, products, priceLabel = 'Unit Price', defaultPrices }: {
    lines: DraftLine[];
    setLines: (updater: (ls: DraftLine[]) => DraftLine[]) => void;
    products: ProductOption[];
    priceLabel?: string;
    defaultPrices?: Map<string, number>;
}) {
    const set = (i: number, k: keyof DraftLine, v: string) =>
        setLines(ls => ls.map((l, idx) => {
            if (idx !== i) return l;
            const next = { ...l, [k]: v };
            if (k === 'product_id' && next.unit_price === '' && defaultPrices?.has(v)) {
                next.unit_price = String(defaultPrices.get(v));
            }
            return next;
        }));
    return (
        <div className="space-y-2">
            <div className="grid gap-2 text-[10px] font-semibold text-muted-foreground uppercase" style={{ gridTemplateColumns: '1fr 90px 120px 28px' }}>
                <span>Product</span><span>Qty</span><span>{priceLabel}</span><span />
            </div>
            {lines.map((l, i) => (
                <div key={i} className="grid gap-2 items-center" style={{ gridTemplateColumns: '1fr 90px 120px 28px' }}>
                    <select value={l.product_id} onChange={e => set(i, 'product_id', e.target.value)} className={inputCls}>
                        <option value="">— Select product —</option>
                        {products.map(p => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
                    </select>
                    <input type="number" min="0" value={l.qty} onChange={e => set(i, 'qty', e.target.value)} className={inputCls} placeholder="Qty" />
                    <input type="number" min="0" step="0.01" value={l.unit_price} onChange={e => set(i, 'unit_price', e.target.value)} className={inputCls} placeholder="0.00" />
                    <button onClick={() => setLines(ls => ls.length > 1 ? ls.filter((_, idx) => idx !== i) : ls)}
                        className="text-muted-foreground hover:text-destructive text-sm" title="Remove line">×</button>
                </div>
            ))}
            <button onClick={() => setLines(ls => [...ls, { ...emptyDraftLine }])}
                className="text-xs text-primary hover:underline">+ Add line</button>
        </div>
    );
}
export function collectLines(lines: DraftLine[]): { product_id: string; qty: number; unit_price: number }[] | null {
    const filled = lines.filter(l => l.product_id && l.qty !== '');
    if (filled.length === 0) { alert('Add at least one line with a product and quantity.'); return null; }
    for (const l of filled) {
        if (Number(l.qty) <= 0) { alert('Line quantities must be positive.'); return null; }
    }
    return filled.map(l => ({ product_id: l.product_id, qty: Number(l.qty), unit_price: Number(l.unit_price || 0) }));
}
export function PageHeader({ icon, title, subtitle }: { icon: ReactNode; title: string; subtitle: string }) {
    return (
        <div className="flex items-center justify-between shrink-0">
            <div>
                <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">{icon} {title}</h1>
                <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
            </div>
        </div>
    );
}