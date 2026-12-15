// The offline queue's rule, kept free of React Native so it can be tested with plain Node (drain.test.ts).
/** kind: an observation (the default, so entries queued before Casa still send) or a Casa work cycle (#29). */
export type Queued = { client_id: string; input: Record<string, unknown>; name: string; at: string; error?: string; kind?: 'observation' | 'cycle' };

/**
 * Send entries oldest first. Sent ones leave the queue. One the server refuses (a closed quarter, no access) stays,
 * marked with the server's reason, for the teacher to see and discard. When the connection fails, stop: the rest wait.
 */
export async function drain(items: Queued[], send: (q: Queued) => Promise<void>, isRefusal: (e: unknown) => boolean): Promise<Queued[]> {
    const left: Queued[] = [];
    for (let i = 0; i < items.length; i++) {
        const q = items[i];
        if (q.error) { left.push(q); continue; }
        try { await send(q); } catch (e) {
            if (isRefusal(e)) { left.push({ ...q, error: (e as Error).message }); continue; }
            return [...left, ...items.slice(i)];
        }
    }
    return left;
}

export const newClientId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
