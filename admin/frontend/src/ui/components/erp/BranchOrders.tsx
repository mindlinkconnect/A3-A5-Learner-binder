// Commissary orders (backend modules/inventory/commissary.ts). The branch (POS → Commissary Orders) orders from the
// commissary and checks in what arrives; the commissary (Operations → Inventory → Branch Orders) works the queue:
// picks, dispatches with the driver and vehicle, and sees what is in transit and done.
import { useEffect, useMemo, useState } from 'react';
import { Loader2, PackageOpen, Plus, Trash2, Truck, Check, X, ClipboardList, AlertTriangle } from 'lucide-react';
import { gql, inputCls, labelCls, btnPrimary, btnGhost, fmtDate, fmtDateTime, ErrorBanner, PageHeader, StatusBadge } from './_shared';

type Line = { id: string; product_id: string; qty_ordered: number; qty_sent: number; qty_received: number; unit_cost: number; note: string | null };
type Order = {
    id: string; number: string; branch_warehouse_id: string; commissary_warehouse_id: string; status: string; needed_by: string | null; notes: string | null;
    driver: string | null; vehicle: string | null; short: boolean; created_at: string; dispatched_at: string | null; received_at: string | null; lines: Line[];
};
type Opt = { id: string; name: string; sku?: string };
const F = 'id number branch_warehouse_id commissary_warehouse_id status needed_by notes driver vehicle short created_at dispatched_at received_at lines { id product_id qty_ordered qty_sent qty_received unit_cost note }';
const qty = (n: number) => Number(n).toLocaleString(undefined, { maximumFractionDigits: 3 });
const KEY = 'branch-orders-store';
const remembered = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };

/** Which tab an order belongs to on the commissary side */
export const queueOf = (status: string) => (status === 'submitted' || status === 'picking' ? 'todo' : status === 'dispatched' ? 'transit' : 'done');

export function BranchOrders({ side }: { side: 'branch' | 'commissary' }) {
    const [stores, setStores] = useState<Opt[]>([]);
    const [products, setProducts] = useState<Opt[]>([]);
    const [store, setStoreState] = useState('');
    const [rows, setRows] = useState<Order[] | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [tab, setTab] = useState<'todo' | 'transit' | 'done'>('todo');
    const [open, setOpen] = useState<string | null>(null);
    const [qtys, setQtys] = useState<Record<string, string>>({});
    const [notes, setNotes] = useState<Record<string, string>>({});
    const [trip, setTrip] = useState({ driver: '', vehicle: '' });
    const [draft, setDraft] = useState<{ commissary: string; needed_by: string; notes: string; lines: { product_id: string; qty: string }[] } | null>(null);
    const setStore = (id: string) => { setStoreState(id); try { localStorage.setItem(KEY, id); } catch {} };
    const name = useMemo(() => new Map([...stores, ...products].map((o) => [o.id, o.name])), [stores, products]);
    useEffect(() => {
        gql(`{ erpWarehouses { id name } erpProducts(limit: 500) { items { id sku name } } }`).then((d) => {
            setStores(d.erpWarehouses ?? []); setProducts(d.erpProducts?.items ?? []);
            const keep = remembered();
            setStoreState((d.erpWarehouses ?? []).some((w: Opt) => w.id === keep) ? keep : d.erpWarehouses?.[0]?.id ?? '');
        }).catch((e) => setErr(e.message));
    }, []);
    const load = () => store && gql(`query($w:String,$s:String){ branchOrders(warehouse_id:$w, side:$s){ ${F} } }`, { w: store, s: side }).then((d) => setRows(d.branchOrders)).catch((e) => setErr(e.message));
    useEffect(() => { setRows(null); setOpen(null); load(); }, [store]);
    const run = async (id: string, q: string, v: any) => {
        setBusy(id); setErr(null);
        try { await gql(q, v); setOpen(null); await load(); } catch (e: any) { setErr(e.message); } finally { setBusy(null); }
    };
    const openPanel = (o: Order, field: 'sent' | 'received') => {
        setOpen(`${o.id}:${field}`); setTrip({ driver: '', vehicle: '' }); setNotes({});
        setQtys(Object.fromEntries(o.lines.map((l) => [l.id, String(field === 'sent' ? l.qty_ordered : l.qty_sent)])));
    };
    const dispatch = (o: Order) => run(o.id, `mutation($id:ID!,$l:[BranchOrderSentInput!],$d:String,$v:String){ dispatchBranchOrder(id:$id, lines:$l, driver:$d, vehicle:$v){ id } }`,
        { id: o.id, l: o.lines.map((l) => ({ line_id: l.id, qty_sent: Number(qtys[l.id] ?? 0) })), d: trip.driver || null, v: trip.vehicle || null });
    const receive = (o: Order) => run(o.id, `mutation($id:ID!,$l:[BranchOrderReceivedInput!]){ receiveBranchOrder(id:$id, lines:$l){ id } }`,
        { id: o.id, l: o.lines.map((l) => ({ line_id: l.id, qty_received: Number(qtys[l.id] ?? 0), note: notes[l.id] || null })) });
    const submit = async () => {
        if (!draft) return;
        const lines = draft.lines.filter((l) => l.product_id && Number(l.qty) > 0).map((l) => ({ product_id: l.product_id, qty: Number(l.qty) }));
        if (!draft.commissary || !lines.length) return setErr('Pick the commissary and add at least one item with a quantity');
        await run('new', `mutation($b:String!,$c:String!,$n:String,$x:String,$l:[BranchOrderLineInput!]!){ createBranchOrder(branch_warehouse_id:$b, commissary_warehouse_id:$c, needed_by:$n, notes:$x, lines:$l){ id } }`,
            { b: store, c: draft.commissary, n: draft.needed_by || null, x: draft.notes || null, l: lines });
        setDraft(null);
    };
    const shown = (rows ?? []).filter((o) => side === 'branch' || queueOf(o.status) === tab);
    const counts = { todo: 0, transit: 0, done: 0 };
    for (const o of rows ?? []) counts[queueOf(o.status)]++;
    return (
        <div className="p-6 max-w-5xl space-y-4">
            <PageHeader icon={side === 'branch' ? <PackageOpen className="w-5 h-5 text-primary" /> : <ClipboardList className="w-5 h-5 text-primary" />}
                title={side === 'branch' ? 'Commissary Orders' : 'Branch Orders'}
                subtitle={side === 'branch' ? 'Order from the commissary, follow it, and check in what arrives.' : 'Orders from the branches: pick, dispatch, and see what is on the road.'} />
            <div className="flex flex-wrap items-end gap-3">
                <div className="w-64"><label className={labelCls} htmlFor="bo-store">{side === 'branch' ? 'Your store' : 'Commissary'}</label>
                    <select id="bo-store" value={store} onChange={(e) => setStore(e.target.value)} className={inputCls}>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
                {side === 'branch' && !draft && <button onClick={() => setDraft({ commissary: stores.find((s) => s.id !== store)?.id ?? '', needed_by: '', notes: '', lines: [{ product_id: '', qty: '' }] })} className={btnPrimary}><Plus className="w-3 h-3" /> New order</button>}
                {side === 'commissary' && (
                    <div className="flex gap-1 ml-auto">
                        {([['todo', 'To do'], ['transit', 'In transit'], ['done', 'Done']] as const).map(([k, l]) => (
                            <button key={k} onClick={() => setTab(k)} className={`${btnGhost} ${tab === k ? 'bg-muted font-medium' : ''}`}>{l} ({counts[k]})</button>
                        ))}
                    </div>
                )}
            </div>
            <ErrorBanner message={err} />
            {draft && (
                <div className="rounded-xl border border-primary/40 bg-card p-4 space-y-3">
                    <div className="grid gap-2 sm:grid-cols-3">
                        <div><label className={labelCls} htmlFor="bo-from">Order from</label><select id="bo-from" value={draft.commissary} onChange={(e) => setDraft({ ...draft, commissary: e.target.value })} className={inputCls}>
                            {stores.filter((s) => s.id !== store).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
                        <div><label className={labelCls} htmlFor="bo-need">Needed by</label><input id="bo-need" type="date" value={draft.needed_by} onChange={(e) => setDraft({ ...draft, needed_by: e.target.value })} className={inputCls} /></div>
                        <div><label className={labelCls} htmlFor="bo-notes">Notes</label><input id="bo-notes" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} className={inputCls} placeholder="e.g. for the weekend" /></div>
                    </div>
                    {draft.lines.map((l, i) => (
                        <div key={i} className="flex gap-2 items-end">
                            <div className="flex-1"><label className={labelCls}>Item</label><select aria-label={`Item ${i + 1}`} value={l.product_id} onChange={(e) => setDraft({ ...draft, lines: draft.lines.map((x, j) => (j === i ? { ...x, product_id: e.target.value } : x)) })} className={inputCls}>
                                <option value="">Choose…</option>{products.map((p) => <option key={p.id} value={p.id}>{p.sku ? `${p.sku} · ` : ''}{p.name}</option>)}</select></div>
                            <div className="w-28"><label className={labelCls}>Qty</label><input aria-label={`Qty ${i + 1}`} type="number" min="0" step="any" value={l.qty} onChange={(e) => setDraft({ ...draft, lines: draft.lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)) })} className={inputCls} /></div>
                            <button aria-label="Remove item" onClick={() => setDraft({ ...draft, lines: draft.lines.filter((_, j) => j !== i) })} className={btnGhost}><Trash2 className="w-3 h-3" /></button>
                        </div>
                    ))}
                    <div className="flex gap-2">
                        <button onClick={() => setDraft({ ...draft, lines: [...draft.lines, { product_id: '', qty: '' }] })} className={btnGhost}><Plus className="w-3 h-3" /> Add item</button>
                        <button onClick={submit} disabled={busy === 'new'} className={btnPrimary}>{busy === 'new' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Send order</button>
                        <button onClick={() => setDraft(null)} className={btnGhost}>Cancel</button>
                    </div>
                </div>
            )}
            {!rows ? <Loader2 className="w-5 h-5 animate-spin text-primary" /> : !shown.length ? (
                <p className="text-sm text-muted-foreground py-8 text-center">{side === 'branch' ? 'No orders from this store yet.' : 'Nothing here.'}</p>
            ) : shown.map((o) => {
                const panel = open?.startsWith(o.id) ? open.split(':')[1] : null;
                return (
                    <div key={o.id} className="rounded-xl border border-border bg-card">
                        <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-border/50">
                            <span className="font-medium text-sm">{o.number}</span>
                            <StatusBadge value={o.status} />
                            {o.short && <span className="text-[11px] text-warning inline-flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> short</span>}
                            <span className="text-xs text-muted-foreground">{side === 'branch' ? `from ${name.get(o.commissary_warehouse_id) ?? '—'}` : `for ${name.get(o.branch_warehouse_id) ?? '—'}`} · ordered {fmtDateTime(o.created_at)}{o.needed_by ? ` · needed by ${fmtDate(o.needed_by)}` : ''}</span>
                            {o.status === 'dispatched' && <span className="text-xs text-info inline-flex items-center gap-1"><Truck className="w-3 h-3" /> on the way{o.driver ? ` with ${o.driver}` : ''}{o.vehicle ? ` (${o.vehicle})` : ''}</span>}
                            <span className="ml-auto flex gap-1">
                                {side === 'commissary' && o.status === 'submitted' && <button onClick={() => run(o.id, `mutation($id:ID!){ startBranchOrderPicking(id:$id){ id } }`, { id: o.id })} disabled={!!busy} className={btnGhost}><ClipboardList className="w-3 h-3" /> Start picking</button>}
                                {side === 'commissary' && queueOf(o.status) === 'todo' && !panel && <button onClick={() => openPanel(o, 'sent')} className={btnPrimary}><Truck className="w-3 h-3" /> Dispatch</button>}
                                {side === 'branch' && o.status === 'dispatched' && !panel && <button onClick={() => openPanel(o, 'received')} className={btnPrimary}><Check className="w-3 h-3" /> Receive</button>}
                                {queueOf(o.status) === 'todo' && <button onClick={() => confirm(`Cancel ${o.number}?`) && run(o.id, `mutation($id:ID!){ cancelBranchOrder(id:$id){ id } }`, { id: o.id })} disabled={!!busy} aria-label="Cancel order" className={btnGhost}><X className="w-3 h-3" /></button>}
                            </span>
                        </div>
                        {o.notes && <p className="px-4 pt-2 text-xs text-muted-foreground">{o.notes}</p>}
                        <table className="w-full text-sm">
                            <thead className="text-xs text-muted-foreground"><tr>{['Item', 'Ordered', 'Sent', 'Received', panel === 'sent' ? 'Send now' : panel === 'received' ? 'Arrived' : '', panel === 'received' ? 'Note' : ''].map((h, i) => <th key={i} className={`px-4 py-1.5 font-medium ${i && i < 5 ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
                            <tbody>{o.lines.map((l) => {
                                const shortBy = o.status === 'received' ? l.qty_sent - l.qty_received : 0;
                                return (
                                    <tr key={l.id} className="border-t border-border/40">
                                        <td className="px-4 py-1.5">{name.get(l.product_id) ?? l.product_id}{l.note ? <span className="block text-[11px] text-muted-foreground">{l.note}</span> : null}</td>
                                        <td className="px-4 py-1.5 text-right tabular-nums">{qty(l.qty_ordered)}</td>
                                        <td className="px-4 py-1.5 text-right tabular-nums">{o.status === 'dispatched' || o.status === 'received' ? qty(l.qty_sent) : '—'}</td>
                                        <td className={`px-4 py-1.5 text-right tabular-nums ${shortBy > 0 ? 'text-warning' : ''}`}>{o.status === 'received' ? `${qty(l.qty_received)}${shortBy > 0 ? ` (−${qty(shortBy)})` : ''}` : '—'}</td>
                                        <td className="px-4 py-1.5 text-right">{panel && <input aria-label={`${panel === 'sent' ? 'Send' : 'Arrived'} ${name.get(l.product_id) ?? ''}`} type="number" min="0" step="any" value={qtys[l.id] ?? ''} onChange={(e) => setQtys({ ...qtys, [l.id]: e.target.value })} className={`${inputCls} w-24 text-right`} />}</td>
                                        <td className="px-4 py-1.5">{panel === 'received' && <input aria-label={`Note ${name.get(l.product_id) ?? ''}`} value={notes[l.id] ?? ''} onChange={(e) => setNotes({ ...notes, [l.id]: e.target.value })} placeholder="damaged, missing…" className={inputCls} />}</td>
                                    </tr>
                                );
                            })}</tbody>
                        </table>
                        {panel && (
                            <div className="flex flex-wrap items-end gap-2 px-4 py-3 border-t border-border/50">
                                {panel === 'sent' && <>
                                    <div className="w-44"><label className={labelCls} htmlFor={`drv-${o.id}`}>Driver</label><input id={`drv-${o.id}`} value={trip.driver} onChange={(e) => setTrip({ ...trip, driver: e.target.value })} className={inputCls} /></div>
                                    <div className="w-36"><label className={labelCls} htmlFor={`veh-${o.id}`}>Vehicle</label><input id={`veh-${o.id}`} value={trip.vehicle} onChange={(e) => setTrip({ ...trip, vehicle: e.target.value })} className={inputCls} placeholder="plate no." /></div>
                                </>}
                                {panel === 'received' && <p className="text-xs text-muted-foreground max-w-md">What didn't arrive is written off as lost in transit.</p>}
                                <button onClick={() => (panel === 'sent' ? dispatch(o) : receive(o))} disabled={busy === o.id} className={btnPrimary}>
                                    {busy === o.id ? <Loader2 className="w-3 h-3 animate-spin" /> : panel === 'sent' ? <Truck className="w-3 h-3" /> : <Check className="w-3 h-3" />} {panel === 'sent' ? 'Dispatch' : 'Confirm receipt'}
                                </button>
                                <button onClick={() => setOpen(null)} className={btnGhost}>Close</button>
                            </div>
                        )}
                        {o.received_at && <p className="px-4 pb-2 text-[11px] text-muted-foreground">Received {fmtDateTime(o.received_at)}</p>}
                    </div>
                );
            })}
        </div>
    );
}
