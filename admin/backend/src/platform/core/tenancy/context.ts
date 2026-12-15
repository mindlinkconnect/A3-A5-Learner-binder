import * as org from '../org/context.js';
// ERP code's view of the request context. The company is the tenant: tenantId is the active company's id, so ERP rows
// (tenant_id) are kept apart per company like the rest of the app. One store, core/org's, which the request middleware fills.
export interface OrgContext {
    tenantId: string | null;
    companyId: string | null;
    branchId: string | null;
    userId: string | null;
}
export function runWithOrgContext<T>(ctx: OrgContext, fn: () => T): T {
    return org.runWithOrgContext({ companyId: ctx.companyId ?? ctx.tenantId, branchId: ctx.branchId, userId: ctx.userId }, fn);
}
export function getOrgContext(): OrgContext {
    const { companyId, branchId, userId } = org.getOrgContext();
    return { tenantId: companyId, companyId, branchId, userId };
}
export function requireTenantId(): string {
    return requireCompanyId();
}
export function getCompanyId(): string | null {
    return org.getCompanyId();
}
export function requireCompanyId(): string {
    const companyId = org.getCompanyId();
    if (!companyId) throw new Error('No active company in request context — select a company first');
    return companyId;
}
export const requireBranchId = org.requireBranchId;
