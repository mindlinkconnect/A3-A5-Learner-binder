import { Request, Response } from 'express';
import { verifySession } from './session-token.js';
import prisma from './prisma.js';
import { getOrgContext, OrgContext } from '../core/org/context.js';
import { liveSession, mustSetUpTwoFa } from '../core/auth/security.js';
/**
 * A sign-in token's claims, or null. Tokens made for one purpose (a 2FA challenge, a support-chat token) share
 * the secret but are never a session: without this, the 2FA challenge alone would sign in.
 */
export function sessionClaims(token: string): { id: string; sid?: string } | null {
    try {
        const decoded: any = verifySession(token);
        return decoded && typeof decoded.id === 'string' && !decoded.purpose ? decoded : null;
    } catch {
        return null;
    }
}
export async function buildGraphQLContext({ req, res }: { req: Request; res: Response }) {
    const headerToken = req.headers.authorization?.split(' ')[1];
    const cookieToken = req.cookies?.auth_token;
    const claims = sessionClaims(headerToken || cookieToken || '');
    // A signed-out or expired session no longer signs in, even while its token is still unexpired.
    const session = await liveSession(claims);
    const user = session && claims ? await prisma.user.findUnique({
        where: { id: claims.id },
        include: { permission: true }, // every app copies these (core/replica COPIES); admin's `me` adds the profile ones
    }) : null;
    const org = await resolveOrgScope(req, user);
    if (user && org.companyId) {
        const assignment = await prisma.userCompanyRole.findUnique({
            where: { user_id_company_id: { user_id: user.id, company_id: org.companyId } },
            select: { role_id: true, permission_id: true, permission: true },
        });
        if (assignment) {
            if (assignment.role_id) user.role_id = assignment.role_id;
            // Rank checks read user.permission, so the company's permission must replace it too.
            if (assignment.permission_id) { user.permission_id = assignment.permission_id; user.permission = assignment.permission; }
        }
    }
    const store = getOrgContext();
    store.companyId = org.companyId;
    store.individual = org.individual;
    store.branchId = org.branchId;
    store.userId = user?.id ?? null;
    // The company requires 2FA at this rank and it's off: only their own account works until it's on (page guard).
    const twoFaRequired = await mustSetUpTwoFa(user, org.companyId);
    return { user, res, req, org, sessionId: session?.id ?? null, twoFaRequired };
}
async function resolveOrgScope(
    req: Request,
    user: { id: string; role_id?: string | null; permission?: { hierarchy_rank?: unknown } | null } | null,
): Promise<OrgContext> {
    const none: OrgContext = { companyId: null, branchId: null, userId: user?.id ?? null };
    if (!user) return none;
    const companyIds = (await prisma.userCompanyRole.findMany({
        // Signed up for several apps: a company joined with a role in an app they aren't signed into stays out of
        // scope until they sign into that app (else their current app's role would act on it, unchecked).
        where: { user_id: user.id, company: { deleted_at: null }, NOT: { role: { group: { parked_users: { some: { user_id: user.id } } } } } },
        orderBy: { created_at: 'asc' },
        select: { company_id: true },
    })).map((m) => m.company_id);
    if (companyIds.length === 0) return none;
    let companyId = companyIds[0];
    const claimed = (req.headers['x-company-id'] as string | undefined)?.trim();
    // Members only — a company is private, platform admins included.
    if (claimed && claimed !== companyId) {
        if (companyIds.includes(claimed)) {
            companyId = claimed;
        } else {
            console.warn(`[org] user ${user.id} claimed company ${claimed} without membership — using default`);
        }
    }
    const active = await prisma.company.findUnique({ where: { id: companyId }, select: { kind: true } });
    if (active?.kind === 'individual') return { companyId, branchId: null, userId: user.id, individual: true };
    const branchId = await resolveBranchScope(req, user, companyId);
    return { companyId, branchId, userId: user.id };
}
async function resolveBranchScope(
    req: Request,
    user: { id: string; role_id?: string | null },
    companyId: string,
): Promise<string | null> {
    const claimed = (req.headers['x-branch-id'] as string | undefined)?.trim();
    if (!claimed) return null;
    // One of their own teams from an invite, else a team of their role in this company (its assignment, else their own).
    const member = await prisma.userCompanyRole.findUnique({
        where: { user_id_company_id: { user_id: user.id, company_id: companyId } },
        select: { role_id: true, branches: { where: { branch_id: claimed, branch: { company_id: companyId } }, select: { branch_id: true } } },
    });
    if (member?.branches.length) return claimed;
    const roleId = member?.role_id ?? user.role_id;
    const assignment = roleId ? await prisma.roleBranch.findFirst({
        // A role shared by several companies must not unlock another company's team.
        where: { role_id: roleId, branch_id: claimed, branch: { OR: [{ company_id: null }, { company_id: companyId }] } },
        select: { branch_id: true },
    }) : null;
    if (!assignment) {
        console.warn(`[org] user ${user.id} claimed branch ${claimed} not assigned to them or role ${roleId} — branch scope denied`);
        return null;
    }
    return assignment.branch_id;
}