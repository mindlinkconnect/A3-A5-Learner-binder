import { getOrgContext } from '../../platform/core/org/context.js';
import * as orgService from './service.js';
type Ctx = { user: any; req: any; res: any };
function requireUser(ctx: Ctx) {
    if (!ctx.user) throw new Error('Not authenticated');
    return ctx.user;
}
function requireRank(ctx: Ctx, minRank: number) {
    const user = requireUser(ctx);
    const rank = Number(user?.permission?.hierarchy_rank ?? 0);
    if (rank < minRank) throw new Error(`Permission denied: requires rank ${minRank}+`);
    return user;
}
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
export const orgResolvers = {
    Query: {
        activeOrg: async (_: unknown, __: unknown, ctx: Ctx) => {
            requireUser(ctx);
            const org = getOrgContext();
            return { company_id: org.companyId, branch_id: org.branchId };
        },
        orgCompanies: async (_: unknown, __: unknown, ctx: Ctx) => {
            return orgService.listCompanies(requireUser(ctx));
        },
        orgCanCreateCompany: async (_: unknown, __: unknown, ctx: Ctx) => {
            return orgService.canCreateCompany(requireUser(ctx));
        },
        orgDepartments: async (_: unknown, { company_id }: { company_id: string }, ctx: Ctx) => {
            return orgService.listDepartments(requireUser(ctx), company_id);
        },
        orgLocations: async (_: unknown, { company_id }: { company_id: string }, ctx: Ctx) => {
            return orgService.listLocations(requireUser(ctx), company_id);
        },
        orgMembers: async (_: unknown, { company_id }: { company_id: string }, ctx: Ctx) => {
            return orgService.listMembers(requireUser(ctx), company_id);
        },
        memberInviteRoles: async (_: unknown, { company_id }: { company_id: string }, ctx: Ctx) => {
            return orgService.listInviteRoles(requireRank(ctx, 90), company_id);
        },
        memberInviteTeams: async (_: unknown, { company_id }: { company_id: string }, ctx: Ctx) => {
            return orgService.listInviteTeams(requireRank(ctx, 90), company_id);
        },
        joinRequests: async (_: unknown, { company_id }: { company_id: string }, ctx: Ctx) => orgService.listJoinRequests(requireRank(ctx, 90), company_id),
        memberInvitePreview: async (_: unknown, { code }: { code: string }) => {
            return orgService.memberInvitePreview(code);
        },
    },
    Mutation: {
        createCompany: async (_: unknown, args: any, ctx: Ctx) => {
            const user = requireRank(ctx, 90); 
            return orgService.createCompany(user, args);
        },
        updateCompany: async (_: unknown, { id, ...data }: any, ctx: Ctx) => {
            const user = requireRank(ctx, 90);
            return orgService.updateCompany(user, id, data);
        },
        createDepartment: async (_: unknown, args: { company_id: string; name: string; code?: string; parent_id?: string | null }, ctx: Ctx) => {
            const user = requireRank(ctx, 80); 
            return orgService.createDepartment(user, args);
        },
        createLocation: async (_: unknown, args: orgService.LocationInput, ctx: Ctx) => {
            return orgService.createLocation(requireRank(ctx, 80), args);
        },
        updateLocation: async (_: unknown, { id, ...patch }: orgService.LocationPatch & { id: string }, ctx: Ctx) => {
            return orgService.updateLocation(requireRank(ctx, 80), id, patch);
        },
        assignBranchToCompany: async (_: unknown, args: { branch_id: string; company_id: string }, ctx: Ctx) => {
            const user = requireRank(ctx, 90);
            return orgService.assignBranchToCompany(user, args.branch_id, args.company_id);
        },
        inviteCompanyMember: async (_: unknown, args: { company_id: string; email: string; role_id: string; permission_id: string; branch_ids?: string[] | null }, ctx: Ctx) => {
            const user = requireRank(ctx, 90);
            return orgService.inviteMember(user, args.company_id, args.email, args.role_id, args.permission_id, args.branch_ids ?? []);
        },
        removeCompanyMember: async (_: unknown, args: { company_id: string; user_id: string }, ctx: Ctx) => {
            const user = requireRank(ctx, 90);
            return orgService.removeMember(user, args.company_id, args.user_id);
        },
        // No login needed: the one-use code only ever went to the invited inbox.
        acceptMemberInvite: async (_: unknown, { code, ...account }: { code: string; first_name?: string; last_name?: string; password?: string }) => {
            return orgService.acceptMemberInvite(code, account);
        },
        approveJoinRequest: async (_: unknown, args: { id: string; role_id: string; permission_id: string; branch_ids?: string[] | null }, ctx: Ctx) =>
            orgService.approveJoinRequest(requireRank(ctx, 90), args.id, args.role_id, args.permission_id, args.branch_ids ?? []),
        rejectJoinRequest: async (_: unknown, { id }: { id: string }, ctx: Ctx) => orgService.rejectJoinRequest(requireRank(ctx, 90), id),
    },
    Company: {
        created_at: (c: any) => iso(c.created_at),
    },
    Member: {
        created_at: (m: any) => iso(m.created_at),
    },
    JoinRequest: {
        created_at: (r: any) => iso(r.created_at),
    },
};