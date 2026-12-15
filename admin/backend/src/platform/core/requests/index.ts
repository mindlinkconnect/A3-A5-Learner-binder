// Writes to another app's data are requests to that app (docs/superpowers/specs/2026-12-12-database-per-app-design.md):
// the caller asks the owner over POST /internal/ask/<operation> with the service key (SERVICE_TOKEN); the owner runs
// the operation it registered, as the caller's company, team and user. A refused or failed request is the caller's
// error: there is no falling back to writing the owner's tables.
import express, { type Router } from 'express';
import { getOrgContext, runWithOrgContext, type OrgContext } from '../org/context.js';
import { internalUrl, okToken } from '../replica/index.js';

export type Handler = (input: any) => Promise<unknown>;
/** The app this server is (startService sets it): the shared code asks the owner only when it isn't the owner. */
export const thisApp = { name: '' };
/** The operations each app answers (answerRequests): an app asking itself runs them here, without a round trip. */
const answering = new Map<string, Record<string, Handler>>();
const missing = (app: string, operation: string) => Object.assign(new Error(`${app} doesn't answer ${operation}`), { status: 404 });

/** Asks `app` to run `operation`; resolves to what it returns. */
export async function askOwner<T = unknown>(app: string, operation: string, input: unknown): Promise<T> {
    const { companyId, individual, branchId, userId } = getOrgContext();
    const own = app === thisApp.name ? answering.get(app) : undefined;
    if (own) {
        if (!Object.hasOwn(own, operation)) throw missing(app, operation);
        return (await own[operation](input)) as T;
    }
    const res = await fetch(`${internalUrl(app)}/internal/ask/${encodeURIComponent(operation)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-service-token': process.env.SERVICE_TOKEN?.trim() ?? '' },
        body: JSON.stringify({ input, context: { companyId, individual, branchId, userId } }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(body.error ?? `${app} answered ${res.status} to ${operation}`), { status: res.status });
    return body.result as T;
}

/** POST /internal/ask/<operation>: the operations this app runs for the others. Only with the service key. */
export function answerRequests(app: string, handlers: Record<string, Handler>): Router {
    answering.set(app, handlers);
    const router = express.Router();
    router.post('/internal/ask/:operation', express.json({ limit: '1mb' }), async (req, res) => {
        if (!okToken(req.get('x-service-token'))) return res.status(401).json({ error: 'service key required' });
        const operation = String(req.params.operation);
        const handler = Object.hasOwn(handlers, operation) ? handlers[operation] : undefined;
        if (!handler) return res.status(404).json({ error: missing(app, operation).message });
        const c = req.body?.context ?? {};
        const context: OrgContext = { companyId: c.companyId ?? null, individual: c.individual, branchId: c.branchId ?? null, userId: c.userId ?? null };
        try {
            res.json({ result: (await runWithOrgContext(context, () => handler(req.body?.input))) ?? null });
        } catch (e: any) {
            // The owner's own message (a rule it enforces) goes back to the caller, who shows it as its own
            res.status(e?.status ?? 400).json({ error: e?.message ?? 'failed' });
            if (!e?.message) console.error(`[requests] ${operation}:`, e);
        }
    });
    return router;
}
