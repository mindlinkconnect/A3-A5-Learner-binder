export const orgTypeDefs =  `
  type Company {
    id: ID!
    kind: String!
    name: String!
    legal_name: String
    tax_id: String
    base_currency: String!
    timezone: String!
    fiscal_year_start: Int!
    is_active: Boolean!
    branches: [Branch!]
    created_by_id: String
    created_at: String
  }
  type Department {
    id: ID!
    company_id: String!
    "The department this one sits under (Division → Department → Section → Unit)"
    parent_id: String
    name: String!
    code: String
    is_active: Boolean!
  }
  "Areas (region, area, district, zone) group the places under them; the rest are places."
  enum LocationType { region area district zone headquarters branch store outlet office warehouse facility site campus building floor }
  type Location {
    id: ID!
    company_id: String!
    parent_id: String
    type: LocationType!
    name: String!
    code: String
    address: String
    city: String
    "ISO 3166-1 alpha-2"
    country_code: String
    is_active: Boolean!
  }
  type Member {
    id: ID!
    user_id: String!
    email: String!
    first_name: String!
    last_name: String!
    created_at: String
  }
  type InvitePermission {
    id: String!
    name: String!
    hierarchy_rank: Int!
  }
  type InviteTeam {
    id: String!
    name: String!
  }
  type InviteRole {
    id: String!
    name: String!
    "The app (group) this role belongs to"
    app: String
    permissions: [InvitePermission!]!
  }
  type ActiveOrg {
    company_id: String
    branch_id: String
  }
  extend type Query {
    "Org scope resolved for this request (from x-company-id + membership)"
    activeOrg: ActiveOrg!
    "Companies the user belongs to (all of them for platform admins)"
    orgCompanies: [Company!]!
    "Whether you may create a company: one per account, more for platform admins"
    orgCanCreateCompany: Boolean!
    "Departments of one company"
    orgDepartments(company_id: String!): [Department!]!
    "Places and areas of one company (a tree through parent_id)"
    orgLocations(company_id: String!): [Location!]!
    "Members of one company"
    orgMembers(company_id: String!): [Member!]!
    "Roles you can give someone you invite to a company, each with the permissions you may grant"
    memberInviteRoles(company_id: String!): [InviteRole!]!
    "Teams of a company you can put someone you invite in"
    memberInviteTeams(company_id: String!): [InviteTeam!]!
    "Public: the company and email of an emailed member invite, and whether that email has an account yet"
    memberInvitePreview(code: String!): MemberInvitePreview!
    "Pending requests to join this company through its site, except Binder's (approved on Binder's Staff page)"
    joinRequests(company_id: String!): [JoinRequest!]!
  }
  "Someone who asked to join through the company's site (Sites)"
  type JoinRequest {
    id: ID!
    user_id: String!
    first_name: String
    last_name: String
    email: String!
    app_name: String!
    site_name: String
    created_at: String!
  }
  type MemberInvitePreview {
    company_name: String!
    email: String!
    has_account: Boolean!
  }
  extend type Mutation {
    createCompany(
      name: String!
      legal_name: String
      tax_id: String
      base_currency: String
      timezone: String
      fiscal_year_start: Int
    ): Company!
    updateCompany(
      id: ID!
      name: String
      legal_name: String
      tax_id: String
      base_currency: String
      timezone: String
      fiscal_year_start: Int
      is_active: Boolean
    ): Company!
    createDepartment(company_id: String!, name: String!, code: String, parent_id: String): Department!
    createLocation(company_id: String!, type: LocationType!, name: String!, parent_id: String, code: String, address: String, city: String, country_code: String): Location!
    "Edits a location; omitted fields stay. parent_id null = top level; is_active false = closed"
    updateLocation(id: ID!, type: LocationType, name: String, parent_id: String, code: String, address: String, city: String, country_code: String, is_active: Boolean): Location!
    assignBranchToCompany(branch_id: String!, company_id: String!): Boolean!
    "Emails a one-use link (valid 8 hours) to join a company; no account needed yet"
    inviteCompanyMember(company_id: String!, email: String!, role_id: String!, permission_id: String!, branch_ids: [String!]): Boolean!
    "Removes a user from a company (not the owner, not yourself)"
    removeCompanyMember(company_id: String!, user_id: String!): Boolean!
    "Public: redeems an emailed member invite, creating the account if the email has none; returns the company name"
    acceptMemberInvite(code: String!, first_name: String, last_name: String, password: String): String!
    "Lets them in with the same choices as an invite, and emails them"
    approveJoinRequest(id: ID!, role_id: String!, permission_id: String!, branch_ids: [String!]): Boolean!
    rejectJoinRequest(id: ID!): Boolean!
  }
`;