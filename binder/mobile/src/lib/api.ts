// One GraphQL call, the same way the web app makes it: Bearer token, JSON results. The server picks the company
// (the user's default one), so no company header is sent.
export const session = { server: '', token: null as string | null, userId: null as string | null, onSignedOut: () => {} };
/** A storage key that belongs to the signed-in user: on a shared tablet, nobody sees or sends another teacher's data. */
export const mine = (k: string) => `binder.u.${session.userId}.${k}`;

/** The server answered: the request reached it and was refused (wrong input, closed quarter, no access). */
export class ServerError extends Error {}

/** #92 The short code shown with a failed load, for telling school IT: no connection, or the server's HTTP status. */
export function errorCode(message: string) {
    if (/^Can't reach the server/.test(message)) return 'E-NET';
    const status = message.match(/^The server answered (\d{3})$/)?.[1];
    return status ? `E-${status}` : null;
}

/**
 * #90 A refusal that means "not for your role": the page guard's "Your role can't …", an app switched off, or a record
 * check's "… not found". The server answers a record you may not open exactly like one that doesn't exist, so the app
 * shows one message for both and never says which.
 */
export const isNoAccess = (message: string) => /^Your role can't |switched off for this company|^(\w+ )?not found\.?$/i.test(message.trim());

/** #92 Requests still waiting after SLOW_MS: the app shows "Server is slow right now" while any are. */
const SLOW_MS = 5000;
let slowCount = 0;
export const slowListeners = new Set<(slow: boolean) => void>();
const markSlow = (d: 1 | -1) => { const was = slowCount > 0; slowCount += d; if (was !== slowCount > 0) slowListeners.forEach((l) => l(slowCount > 0)); };

/**
 * Each app as its own server behind the gateway (EXPO_PUBLIC_API_SERVICES=on, like the web app's PUBLIC_API_SERVICES):
 * Binder's operations go to /binder/graphql, the rest (sign-in, account, 2FA) to Admin at /graphql. Off: one server.
 * shortcut: decided by the first root field's name, which fits every operation this app sends today (none mixes the
 * two); a new Binder field named without binder/family/mydata would go to Admin and fail: name it so, or add it here.
 */
const BINDER_FIELD = /binder|family|mydata/i;
export function graphqlPath(query: string, services = process.env.EXPO_PUBLIC_API_SERVICES === 'on'): string {
    if (!services) return '/graphql';
    const root = query.slice(query.indexOf('{') + 1).match(/^\s*(?:\w+\s*:\s*)?(\w+)/)?.[1] ?? '';
    return BINDER_FIELD.test(root) ? '/binder/graphql' : '/graphql';
}

export async function gql<T = any>(query: string, variables?: Record<string, unknown>): Promise<T> {
    let fired = false;
    const timer = setTimeout(() => { fired = true; markSlow(1); }, SLOW_MS);
    try { return await send<T>(query, variables); } finally { clearTimeout(timer); if (fired) markSlow(-1); }
}

async function send<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    let res: Response;
    try {
        res = await fetch(`${session.server}${graphqlPath(query)}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...(session.token ? { authorization: `Bearer ${session.token}` } : {}) },
            body: JSON.stringify({ query, variables }),
        });
    } catch {
        throw new Error("Can't reach the server. Check the connection.");
    }
    const body = await res.json().catch(() => null);
    const err = body?.errors?.[0];
    if (err) {
        // #93 session ended: back to sign-in; drafts and the queue stay on the device.
        if (err.extensions?.code === 'UNAUTHENTICATED' || err.message === 'Not authenticated') session.onSignedOut();
        throw new ServerError(err.message);
    }
    if (!res.ok || !body) throw new Error(`The server answered ${res.status}`);
    return body.data;
}
