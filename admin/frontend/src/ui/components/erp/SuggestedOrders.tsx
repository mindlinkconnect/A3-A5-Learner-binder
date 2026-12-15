// Purchasing → Suggested Orders and POS → Order Supplies (backend modules/procurement/replenish.ts): what each store
// should buy from what its sales will use, per supplier, with how long the stock lasts; tick, adjust and make draft
// purchase orders. Below, tomorrow's prep list from the menu items sold on that weekday.
import { useEffect, useMemo, useState } from 'react';
import { Loader2, PackagePlus, RefreshCw, AlertTriangle, ChefHat, Check } from 'lucide-react';
import { gql, inputCls, labelCls, btnGhost, btnPrimary, ErrorBanner, PageHeader } from './_shared';
import { useCanOnPage } from '../../store/useNavStore';

type Line = { product_id: string; sku: string; name: string; uom: string | null; avg_daily: number; available: number; on_order: number; in_transit: number; need: number; safety: number; suggested: number; unit_price: number; amount: number; days_left: number | null; urgent: boolean; reason: string };
type Group = { supplier: { id: string; name: string; lead_time_days: number } | null; lines: Line[]; total: number };
type Data = { today: string; tomorrow: string; weeks: number; cover_days: number; groups: Group[]; prep: { product_id: string; name: string; expected: number; typical: number }[] };
const fmt = (n: number) => Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
const money = (n: number) => Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function SuggestedOrders({ path = '/procurement/suggested' }: { path?: string }) {
    const [stores, setStores] = useState<{ id: string; name: string }[]>([]);
    const [store, setStore] = useState('');
    const [cover, setCover] = useState(7);
    const [d, setD] = useState<Data | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [qty, setQty] = useState<Record<string, string>>({});
    const [picked, setPicked] = useState<Set<string>>(new Set());
    const [busy, setBusy] = useState(false);
    const [made, setMade] = useState<{ number: string; supplier: string; lines: number }[] | null>(null);
    const canOrder = useCanOnPage(path, 'can_create');
    useEffect(() => { gql(`{ erpWarehouses { id name } }`).then((r) => { setStores(r.erpWarehouses ?? []); setStore((s) => s || r.erpWarehouses?.[0]?.id || ''); }).catch((e) => setErr(e.message)); }, []);
    const load = () => {
        if (!store) return;
        setLoading(true);
        gql(`query($w:String!,$c:Int){ suggestedOrders(warehouse_id:$w, cover_days:$c) }`, { w: store, c: cover }).then((r) => {
            const data: Data = r.suggestedOrders;
            setD(data); setErr(null);
            setQty(Object.fromEntries(data.groups.flatMap((g) => g.lines.map((l) => [l.product_id, String(l.suggested)]))));
            // Ready to order: everything that has a supplier
            setPicked(new Set(data.groups.filter((g) => g.supplier).flatMap((g) => g.lines.map((l) => l.product_id))));
        }).catch((e) => setErr(e.message)).finally(() => setLoading(false));
    };
    useEffect(load, [store, cover]);
    const chosen = useMemo(() => (d?.groups ?? []).filter((g) => g.supplier).flatMap((g) => g.lines.filter((l) => picked.has(l.product_id) && Number(qty[l.product_id]) > 0).map((l) => ({ supplier_id: g.supplier!.id, product_id: l.product_id, qty: Number(qty[l.product_id]), unit_price: l.unit_price }))), [d, picked, qty]);
    const suppliersChosen = new Set(chosen.map((c) => c.supplier_id)).size;
    const create = async () => {
        setBusy(true); setErr(null);
        try {
            const r = await gql(`mutation($w:String!,$l:[SuggestedLineInput!]!){ createSuggestedOrders(warehouse_id:$w, lines:$l){ id number supplier lines } }`, { w: store, l: chosen });
            setMade(r.createSuggestedOrders); load();
        } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
    };
    const toggle = (id: string) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const urgent = (d?.groups ?? []).flatMap((g) => g.lines).filter((l) => l.urgent).length;
    return (
        <div className="p-6 max-w-6xl space-y-4">
            <PageHeader icon={<PackagePlus className="w-5 h-5 text-primary" />} title="Suggested orders" subtitle={d ? `From the last ${d.weeks} weeks of sales, same weekdays · stock to last ${d.cover_days} days after each delivery` : 'What to buy, from what your sales will use'} />
            <div className="flex flex-wrap items-end gap-2">
                <div className="w-64"><label className={labelCls} htmlFor="sug-store">Store</label>
                    <select id="sug-store" value={store} onChange={(e) => setStore(e.target.value)} className={inputCls}>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
                <div className="w-48"><label className={labelCls} htmlFor="sug-cover">Order enough to last</label>
                    <select id="sug-cover" value={cover} onChange={(e) => setCover(Number(e.target.value))} className={inputCls}>{[3, 7, 14].map((c) => <option key={c} value={c}>{c} days after delivery</option>)}</select></div>
                <button onClick={load} className={btnGhost} aria-label="Refresh">{loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}</button>
                {canOrder && <button onClick={create} disabled={busy || !chosen.length} className={`${btnPrimary} ml-auto`}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <PackagePlus className="w-3 h-3" />} Make {suppliersChosen || ''} draft purchase order{suppliersChosen === 1 ? '' : 's'}</button>}
            </div>
            <ErrorBanner message={err} />
            {made && <p role="status" className="flex items-center gap-2 rounded-lg bg-success/10 text-sm px-3 py-2"><Check className="w-4 h-4 text-success" /> Draft {made.map((m) => `${m.number} (${m.supplier}, ${m.lines} item${m.lines === 1 ? '' : 's'})`).join(', ')} made. Check and approve {made.length === 1 ? 'it' : 'them'} on Purchasing → Purchase Orders.</p>}
            {d && urgent > 0 && <p className="flex items-center gap-2 text-sm text-destructive"><AlertTriangle className="w-4 h-4" /> {urgent} item{urgent === 1 ? '' : 's'} will run out before a delivery could arrive.</p>}
            {!d ? (loading && <Loader2 className="w-5 h-5 animate-spin text-primary" />) : !d.groups.length ? (
                <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">Nothing to order: the stock on hand and on order covers what the sales will use.</p>
            ) : d.groups.map((g) => (
                <section key={g.supplier?.id ?? 'none'} className="rounded-xl border border-border bg-card overflow-x-auto" aria-label={g.supplier ? `Order from ${g.supplier.name}` : 'Items without a supplier'}>
                    <div className="flex items-center justify-between px-4 pt-3">
                        <h2 className="text-sm font-semibold">{g.supplier ? `${g.supplier.name} · delivers in ${Math.max(1, g.supplier.lead_time_days)} day${Math.max(1, g.supplier.lead_time_days) === 1 ? '' : 's'}` : 'No supplier price yet'}</h2>
                        <span className="text-sm tabular-nums">{money(g.total)}</span>
                    </div>
                    {!g.supplier && <p className="px-4 text-xs text-muted-foreground">Add a price for these on Purchasing → Suppliers to order them here, or order them from the commissary.</p>}
                    <table className="w-full text-sm mt-2">
                        <thead><tr className="text-xs text-muted-foreground border-b border-border">
                            {g.supplier && <th className="px-3 py-2 w-8"><span className="sr-only">Order</span></th>}
                            {['Item', 'On hand', 'On order / on its way', 'Lasts', 'Will use', 'Order', 'Price', 'Amount', 'Why'].map((h, i) => <th key={h} className={`font-medium px-3 py-2 ${i && i < 8 ? 'text-right' : 'text-left'}`}>{h}</th>)}
                        </tr></thead>
                        <tbody>{g.lines.map((l) => (
                            <tr key={l.product_id} className="border-b border-border/50 last:border-0">
                                {g.supplier && <td className="px-3 py-2"><input type="checkbox" aria-label={`Order ${l.name}`} checked={picked.has(l.product_id)} onChange={() => toggle(l.product_id)} /></td>}
                                <td className="px-3 py-2"><span className="font-medium">{l.name}</span> <span className="text-xs text-muted-foreground">{l.sku}</span></td>
                                <td className="px-3 py-2 text-right tabular-nums">{fmt(l.available)} <span className="text-xs text-muted-foreground">{l.uom}</span></td>
                                <td className="px-3 py-2 text-right tabular-nums">{fmt(l.on_order + l.in_transit)}</td>
                                <td className={`px-3 py-2 text-right tabular-nums ${l.urgent ? 'text-destructive font-medium' : ''}`}>{l.days_left == null ? '—' : `${l.days_left} d`}</td>
                                <td className="px-3 py-2 text-right tabular-nums" title={`about ${fmt(l.avg_daily)} a day, +${fmt(l.safety)} safety stock`}>{fmt(l.need)}</td>
                                <td className="px-3 py-2 text-right"><input aria-label={`Quantity of ${l.name}`} type="number" min="0" step="any" value={qty[l.product_id] ?? ''} onChange={(e) => setQty({ ...qty, [l.product_id]: e.target.value })} className={`${inputCls} !w-24 text-right`} disabled={!g.supplier} /></td>
                                <td className="px-3 py-2 text-right tabular-nums">{money(l.unit_price)}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{money((Number(qty[l.product_id]) || 0) * l.unit_price)}</td>
                                <td className={`px-3 py-2 text-xs ${l.urgent ? 'text-destructive' : 'text-muted-foreground'}`}>{l.reason}</td>
                            </tr>
                        ))}</tbody>
                    </table>
                </section>
            ))}
            {d && d.prep.length > 0 && (
                <section className="rounded-xl border border-border bg-card p-4" aria-label="Prep for tomorrow">
                    <h2 className="text-sm font-semibold flex items-center gap-2"><ChefHat className="w-4 h-4 text-primary" /> Prep for tomorrow, {new Date(`${d.tomorrow}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</h2>
                    <p className="text-xs text-muted-foreground mb-2">What usually sells on that weekday; marked when it sells more than an average day</p>
                    <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 text-sm">{d.prep.map((p) => {
                        const diff = p.typical ? Math.round(((p.expected - p.typical) / p.typical) * 100) : 0;
                        return <li key={p.product_id} className="flex justify-between gap-2 border-b border-border/40 py-1"><span>{p.name}</span><span className="tabular-nums"><b>{fmt(p.expected)}</b> {diff >= 10 && <span className="text-xs text-warning">busier: +{diff}% on an average day</span>}</span></li>;
                    })}</ul>
                </section>
            )}
        </div>
    );
}
