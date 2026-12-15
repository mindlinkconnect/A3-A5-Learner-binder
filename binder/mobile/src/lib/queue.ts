// #19 Offline & sync: every observation and Casa work cycle goes through this queue. It sends at once when the tablet is online and
// waits on the device when it isn't, then sends when the connection comes back (or when Today is opened).
// Each signed-in user has their own queue, so an entry is only ever sent with its author's session.
import { useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { gql, mine, session, ServerError } from './api';
import { kv } from './storage';
import { drain, newClientId, type Queued } from './drain';

const listeners = new Set<(q: Queued[]) => void>();
let items: Queued[] = [];
let loadedFor: string | null = null;
let running: Promise<void> | null = null;
const tell = () => listeners.forEach((l) => l(items));
async function load() {
    if (loadedFor === session.userId) return;
    items = session.userId ? (await kv.get<Queued[]>(mine('queue'))) ?? [] : [];
    loadedFor = session.userId; tell();
}
const save = async (next: Queued[]) => { items = next; await kv.set(mine('queue'), next.length ? next : null); tell(); };

export async function flush() {
    await load();
    if (!session.token) return;
    // One run at a time, so the same entry is never in flight twice.
    running ??= (async () => {
        try {
            const user = session.userId;
            const sentIds = new Set<string>();
            const left = await drain(items, async (q) => {
                await gql(q.kind === 'cycle' ? 'mutation($i:JSON!){ logBinderWorkCycle(input:$i) }' : 'mutation($i:JSON!){ logBinderObservation(input:$i) }', { i: { ...q.input, client_id: q.client_id } });
                sentIds.add(q.client_id);
            }, (e) => e instanceof ServerError);
            if (user !== session.userId) return;
            // Entries added while sending stay at the end.
            const leftIds = new Set(left.map((q) => q.client_id));
            await save([...left, ...items.filter((q) => !sentIds.has(q.client_id) && !leftIds.has(q.client_id))]);
        } finally { running = null; }
    })();
    return running;
}

/** Queue one entry and try to send it. Resolves to 'sent', 'waiting' (offline) or the server's refusal. */
export async function submit(input: Record<string, unknown>, name: string, kind: Queued['kind'] = 'observation'): Promise<'sent' | 'waiting' | { error: string }> {
    await load();
    const q: Queued = { client_id: newClientId(), input, name, at: new Date().toISOString(), kind };
    await save([...items, q]);
    await flush();
    const now = items.find((x) => x.client_id === q.client_id);
    if (!now) return 'sent';
    if (now.error) { await discard(q.client_id); return { error: now.error }; }
    return 'waiting';
}

export const discard = async (clientId: string) => { await load(); await save(items.filter((q) => q.client_id !== clientId)); };
export const pending = async () => { await load(); return items.filter((q) => !q.error).length; };

export function useQueue() {
    const [q, setQ] = useState<Queued[]>(items);
    useEffect(() => { listeners.add(setQ); load().then(() => setQ(items)); return () => { listeners.delete(setQ); }; }, []);
    return q;
}

/** Send what's waiting whenever the connection comes back. */
export const watchConnection = () => NetInfo.addEventListener((s) => { if (s.isConnected && items.some((q) => !q.error)) flush().catch(() => {}); });
