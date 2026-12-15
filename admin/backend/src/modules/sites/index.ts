// Sites (Admin > Organization > Sites): Super Administrator only, like the platform settings; siteInfo is public for
// the sign-in page (page-guard OPEN_QUERIES).
import { requireRank, requireUser, type Ctx } from '../../platform/modules/_shared.js';
import * as sites from './service.js';

export const sitesTypeDefs = `
  "A school's or client's website: its sign-in link (?site=code) offers these apps and joins people to its company"
  type Site {
    id: ID!
    code: String!
    name: String!
    website: String
    is_active: Boolean!
    company_id: String!
    company_name: String!
    apps: [PublicApp!]!
  }
  "What the sign-in page shows for ?site=code"
  type SiteInfo {
    code: String!
    name: String!
    school: String!
    apps: [PublicApp!]!
  }
  type SiteCompany {
    id: ID!
    name: String!
  }
  type SiteFormOptions {
    companies: [SiteCompany!]!
    apps: [PublicApp!]!
  }
  "Where the signed-in person stands with a site's school: member, pending, rejected or none"
  type JoinStatus {
    school: String!
    status: String!
    app_name: String
    apps: [PublicApp!]!
  }
  input SiteInput {
    id: ID
    code: String!
    name: String!
    company_id: String!
    group_ids: [String!]!
    website: String
  }
  extend type Query {
    sites: [Site!]!
    siteFormOptions: SiteFormOptions!
    siteInfo(code: String!): SiteInfo
    "With no code: a role-less person's newest pending request, so signing in later still finds the waiting page"
    myJoinStatus(site_code: String): JoinStatus
  }
  extend type Mutation {
    saveSite(input: SiteInput!): Site!
    setSiteActive(id: ID!, active: Boolean!): Site!
    "Asks the site's school to let you into one of its apps; its admin approves"
    requestToJoin(site_code: String!, group_id: String!): JoinStatus!
  }
`;

const superAdmin = (ctx: Ctx) => requireRank(ctx, 100);

export const sitesResolvers = {
    Query: {
        sites: async (_: unknown, __: unknown, ctx: Ctx) => (superAdmin(ctx), sites.listSites()),
        siteFormOptions: async (_: unknown, __: unknown, ctx: Ctx) => (superAdmin(ctx), sites.formOptions()),
        siteInfo: (_: unknown, { code }: { code: string }) => sites.siteInfo(code),
        myJoinStatus: async (_: unknown, { site_code }: { site_code?: string | null }, ctx: Ctx) => sites.joinStatus(requireUser(ctx).id, site_code),
    },
    Mutation: {
        saveSite: async (_: unknown, { input }: { input: sites.SiteInput }, ctx: Ctx) => sites.saveSite(superAdmin(ctx), input),
        setSiteActive: async (_: unknown, { id, active }: { id: string; active: boolean }, ctx: Ctx) => sites.setSiteActive(superAdmin(ctx), id, active),
        requestToJoin: async (_: unknown, { site_code, group_id }: { site_code: string; group_id: string }, ctx: Ctx) =>
            sites.requestToJoin(requireUser(ctx).id, site_code, group_id),
    },
};
