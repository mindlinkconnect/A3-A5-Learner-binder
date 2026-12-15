// #60 Wipe a lost tablet or phone from the web (backend binder/devices.ts): your own devices, or, for administrators,
// the school's. A wipe signs the device out at once; the app erases what it keeps the next time it connects.
import { useEffect, useState } from 'react';
import { Loader2, Smartphone } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, btnGhost, ErrorBanner } from '@tracker/ui/components/erp/_shared.tsx';
import { cardCls } from './shared';

type Row = { id: string; name: string; platform: string; user: string | null; mine: boolean; last_seen_at: string; push: boolean; wipe_requested_at: string | null; wiped_at: string | null };
const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function DevicesPanel() {
    const [rows, setRows] = useState<Row[] | null>(null);
    const [asking, setAsking] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = () => gql(`{ binderDevices }`).then((d) => { setRows(d.binderDevices); setError(null); }).catch((e) => setError(e.message));
    useEffect(() => { load(); }, []);
    const wipe = async (id: string) => { try { await gql(`mutation($id:ID!){ wipeBinderDevice(id:$id) }`, { id }); setAsking(null); load(); } catch (e: any) { setError(e.message); } };
    return (
        <section aria-label="Devices" className={cn(cardCls, 'p-4 space-y-2')}>
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5"><Smartphone className="w-4 h-4" /> Devices with the app</h2>
            <p className="text-xs text-muted-foreground">Lost a tablet or phone? Wipe it here. It's signed out at once, and everything the app keeps on it (drafts, entries waiting to send, class lists) is erased the next time it connects.</p>
            <ErrorBanner message={error} />
            {!rows ? (!error && <Loader2 className="w-4 h-4 animate-spin text-primary" />) : rows.length === 0 ? <p className="text-sm text-muted-foreground">No devices yet. They appear here after someone signs in to the mobile app.</p> : (
                <ul className="divide-y divide-border">
                    {rows.map((d) => (
                        <li key={d.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                            <span>
                                <span className="block text-sm text-foreground">{d.name} <span className="text-xs text-muted-foreground">· {d.platform}{d.push ? ' · notifications on' : ''}</span></span>
                                <span className="block text-xs text-muted-foreground">{d.user ? `Last signed in: ${d.user}` : 'Nobody signed in'} · seen {when(d.last_seen_at)}</span>
                            </span>
                            {d.wiped_at ? <span className="text-xs text-success">Wiped {when(d.wiped_at)}</span>
                                : d.wipe_requested_at ? <span className="text-xs text-destructive">Wipe asked {when(d.wipe_requested_at)} · signed out; erases when it next connects</span>
                                : asking === d.id ? (
                                    <span role="alertdialog" aria-label={`Wipe ${d.name}?`} className="flex flex-wrap items-center gap-2 text-sm">
                                        Wipe {d.name}? Entries it hasn't sent are lost.
                                        <button onClick={() => setAsking(null)} className={btnGhost}>Cancel</button>
                                        <button onClick={() => wipe(d.id)} className={cn(btnGhost, 'text-destructive border-destructive/50')}>Wipe it</button>
                                    </span>
                                ) : <button onClick={() => setAsking(d.id)} className={btnGhost}>Wipe this device</button>}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
