import { AsyncLocalStorage } from 'node:async_hooks';
export interface OrgContext {
    companyId: string | null;
    /** Active company is an individual (single-user) workspace: no branches. */
    individual?: boolean;
    branchId: string | null;
    userId: string | null;
}
// Frozen: writing to it (context built outside orgContextMiddleware) throws instead of leaking across requests.
const EMPTY: OrgContext = Object.freeze({ companyId: null, branchId: null, userId: null });
const storage = new AsyncLocalStorage<OrgContext>();
export function runWithOrgContext<T>(ctx: OrgContext, fn: () => T): T {
    return storage.run(ctx, fn);
}
export function getOrgContext(): OrgContext {
    return storage.getStore() ?? EMPTY;
}
export function getCompanyId(): string | null {
    return getOrgContext().companyId;
}
export function requireBranchId(): string {
    const branchId = getOrgContext().branchId;
    if (!branchId) throw new Error('Select a team before making changes. No team picker in the toolbar? Ask an administrator to assign a team to your role.');
    return branchId;
}
/**
 * May a user of this rank, acting in `company`, touch a record owned by `owner`?
 * owner: company id, null = platform-wide, undefined = nothing to check.
 * Companies are private to their members — rank 100 only adds platform-wide records.
 */
export function canTouchOwner(rank: number, company: string | null, owner: string | null | undefined): boolean {
    if (owner === undefined) return true;
    if (owner === null) return rank >= 100;
    return owner === company;
}
/** The routes owning a page: the longest route_path the page is at or under (one per group that registers it). */
export function pageOwners<R extends { route_path: string | null }>(path: string, routes: R[]): R[] {
    const clean = (p: string) => (p.replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '/').toLowerCase();
    let page: string;
    try { page = clean(decodeURI(path)); } catch { page = clean(path); }
    const owners = routes.flatMap((r) => {
        const at = r.route_path == null ? null : clean(r.route_path);
        return at && (page === at || (at !== '/' && page.startsWith(`${at}/`))) ? [{ at, r }] : [];
    });
    const longest = Math.max(0, ...owners.map((o) => o.at.length));
    return owners.filter((o) => o.at.length === longest).map((o) => o.r);
}
/**
 * Whether a page belongs to a group (a subdomain): a route owning it is the group's.
 * Pages no route owns (profile, join, …) belong everywhere; groupId null = no subdomain scope, like the sidebar.
 */
export function pageInGroup(path: string, routes: { route_path: string | null; group_id: string | null }[], groupId: string | null): boolean {
    const owners = pageOwners(path, routes);
    if (!owners.length || !groupId) return true;
    return owners.some((o) => o.group_id === groupId);
}
