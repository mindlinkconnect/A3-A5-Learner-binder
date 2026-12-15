import { gql } from 'graphql-tag';
const typeDefs = gql`
  scalar JSON
  type CompanyApp { id: ID! name: String! domain: String icon: String on: Boolean! }
  "Your own account's security: whether your company makes you use 2FA, and how many backup codes are left."
  type AccountSecurity { two_fa_required: Boolean! backup_codes_left: Int! }
  "The active company's security rules. require_2fa_min_rank: everyone at this rank or above must use 2FA (null = nobody has to)."
  type CompanySecurityPolicy { require_2fa_min_rank: Int }
  type Query {
    me: User
    captchaProviders: [CaptchaProvider!]!
    # Roles & Permissions
    securityGroups: [SecurityGroup!]!
    myApps: [SecurityGroup!]!
    "The apps the active company may use (Settings → Apps in use); off ones leave every menu and page for its members"
    companyApps: [CompanyApp!]!
    securityPermissions: [SecurityPermission!]!
    securityPermissionGroups: [SecurityPermissionGroup!]!
    securityRoles(group_id: String): [SecurityRole!]!
    securityRoutes(group_id: String): [SecurityRoute!]!
    securityAccessPermissions(permission_id: String!): [SecurityAccessPermission!]!
    securityPermissionRoles(role_id: String!): [SecurityPermissionRole!]!
    # Profile Roles & Permissions
    profilePermissions: [ProfilePermission!]!
    profileRoles(group_id: String): [ProfileRole!]!
    profileRoutes(group_id: String): [ProfileRoute!]!
    profileAccessPermissions(permission_id: String!): [ProfileAccessPermission!]!
    profilePermissionRoles(role_id: String!): [ProfilePermissionRole!]!
    # Navigation — routes the current user can read, scoped to a group domain
    myNavigation(domain: String): [NavRoute!]!
    # Profile navigation — profile routes the current user can read (shown in avatar dropdown)
    myProfileNavigation: [NavRoute!]!
    # Returns the domain of the group the current user's role belongs to
    myGroupDomain: String
    "Change-password rules while typing: length, not a recent password (needs the right current one), not leaked."
    checkNewPassword(current_password: String!, new_password: String!): JSON!
    "Where the signed-in user's own photo is shown from (a link that expires after 10 minutes), or null."
    myPhotoUrl: String
    "Which 2-step methods people may set up and use (Settings > Auth Policy)."
    twoFaOptions: JSON!
    "UI languages people may choose ({ enabled: [codes], default: code }), set in Settings > General."
    languageOptions: JSON!
    # Public: returns all active group domains (used by middleware for subdomain routing)
    groupDomains: [String!]!
    "Public: applications a visitor may pick on the login and signup pages, plus the group of the subdomain they came from."
    selectableGroups(domain: String): [PublicApp!]!
    mySubdomainAccess: SubdomainAccess!
    "True until the user has a role and belongs to a company (platform admins never need setup)."
    needsWorkspaceSetup: Boolean!
    # Global search — searches all models accessible to the current user's permission
    globalSearch(q: String!, domain: String): [GlobalSearchResult!]!
    # Whether a page path belongs to this subdomain's routes (pages no route owns belong everywhere)
    pageInSubdomain(path: String!, domain: String): Boolean!
    # Users management
    users(search: String, isActive: Int, limit: Int, offset: Int): [User!]!
    usersCount(search: String, isActive: Int): Int!
    user(id: String!): User
    # Payments
    userPayments(user_id: String!): [Payment!]!
    # User location info
    userInfoLocation(user_id: String!): UserInfoLocation
    # Branches
    "The active company's teams, shared by every app."
    branches: [Branch!]!
    # Role ↔ Branch assignments
    roleBranches(role_id: String!): [RoleBranch!]!
    myTeams: [Branch!]!
    canAddTeam: Boolean!
    # Profile
    myTrustedIps: [UserTrustedIp!]!
    "Your last 20 sign-ins; the active ones are your signed-in devices."
    myLoginSessions: [SecurityLogin!]!
    myAccountSecurity: AccountSecurity!
    companySecurityPolicy: CompanySecurityPolicy!
    # Announcements
    activeAnnouncements: [Announcement!]!
    # Audit trail — recent activity log visible to admins
    auditLogs(
      limit:   Int
      offset:  Int
      action:  String
      entity:  String
      actor_id: String
    ): [AuditLog!]!
    auditLogsCount(action: String, entity: String, actor_id: String): Int!
    # Notifications
    myNotifications(filter: String, limit: Int, offset: Int): [NotificationItem!]!
    myNotificationsCount(filter: String): Int!
    # Admin: list all notifications (for a management page)
    allNotifications(limit: Int, offset: Int): [NotificationItem!]!
    # Customer Service Settings
    customerServiceSettings: CustomerServiceSettings
  }
  type Mutation {
    "group_id: the application picked on the login page; the account must belong to it."
    login(identifier: String!, password: String!, group_id: String, site_code: String): AuthPayload
    "group_ids: the applications picked on the signup page; the user gets each one's default role (the first is signed into)."
    register(email: String!, password: String!, username: String!, first_name: String!, last_name: String!, company_name: String, group_ids: [String!], site_code: String): AuthPayload
    "Only provider + access_token are used; the identity is fetched from the provider. Other args are ignored (kept for older clients)."
    loginWithProvider(provider: OAuthProviderType!, access_token: String!, group_ids: [String!], signup: Boolean, provider_id: String, email: String, first_name: String, last_name: String, avatar_url: String, bio: String, location: String, company: String, blog: String, site_code: String): AuthPayload
    # Groups
    createSecurityGroup(name: String!, domain: String, icon: String): SecurityGroup!
    updateSecurityGroup(id: String!, name: String, domain: String, icon: String, is_active: Boolean, show_app_switcher: Boolean, is_selectable: Boolean): SecurityGroup!
    deleteSecurityGroup(id: String!): Boolean!
    # Permissions
    createSecurityPermission(name: String!, hierarchy_rank: Int, permission_group_id: String!): SecurityPermission!
    updateSecurityPermission(id: String!, name: String, hierarchy_rank: Int, is_active: Boolean, permission_group_id: String): SecurityPermission!
    deleteSecurityPermission(id: String!): Boolean!
    createSecurityPermissionGroup(name: String!): SecurityPermissionGroup!
    updateSecurityPermissionGroup(id: String!, name: String!): SecurityPermissionGroup!
    deleteSecurityPermissionGroup(id: String!): Boolean!
    # Roles
    createSecurityRole(group_id: String!, name: String!): SecurityRole!
    updateSecurityRole(id: String!, name: String, is_active: Boolean, permission_group_id: String): SecurityRole!
    deleteSecurityRole(id: String!): Boolean!
    "One default per group; pass group_id to clear that group's default (id = null)."
    setDefaultSignupRole(id: String, group_id: String): Boolean!
    setDefaultRolePermission(role_id: String!, permission_id: String): Boolean!
    setPermissionInviteRoles(role_id: String!, permission_id: String!, invite_role_ids: [String!]!): Boolean!
    # Routes
    createSecurityRoute(group_id: String!, name: String!, route_path: String, route_code: String, icon: String, parent_id: String, sort_order: Int): SecurityRoute!
    updateSecurityRoute(id: String!, name: String, route_path: String, route_code: String, icon: String, parent_id: String, sort_order: Int, is_active: Boolean): SecurityRoute!
    deleteSecurityRoute(id: String!): Boolean!
    # Permission ↔ Role assignments
    assignPermissionToRole(permission_id: String!, role_id: String!): Boolean!
    removePermissionFromRole(permission_id: String!, role_id: String!): Boolean!
    # Per-company user role assignment (company-scoped RBAC) — scoped to the active company
    assignUserCompanyRole(user_id: String!, role_id: String, permission_id: String): Boolean!
    # Access permissions (permission x route CRUD matrix)
    upsertAccessPermission(permission_id: String!, route_id: String!, can_create: Boolean, can_read: Boolean, can_update: Boolean, can_delete: Boolean, can_archive: Boolean, is_paid: Boolean): SecurityAccessPermission!
    # Profile Roles & Permissions
    createProfilePermission(name: String!, hierarchy_rank: Int): ProfilePermission!
    updateProfilePermission(id: String!, name: String, hierarchy_rank: Int, is_active: Boolean): ProfilePermission!
    deleteProfilePermission(id: String!): Boolean!
    createProfileRole(group_id: String!, name: String!): ProfileRole!
    updateProfileRole(id: String!, name: String, is_active: Boolean): ProfileRole!
    deleteProfileRole(id: String!): Boolean!
    createProfileRoute(group_id: String!, name: String!, route_path: String, route_code: String, icon: String, parent_id: String, sort_order: Int): ProfileRoute!
    updateProfileRoute(id: String!, name: String, route_path: String, route_code: String, icon: String, parent_id: String, sort_order: Int, is_active: Boolean): ProfileRoute!
    deleteProfileRoute(id: String!): Boolean!
    assignProfilePermissionToRole(permission_id: String!, role_id: String!): Boolean!
    removeProfilePermissionFromRole(permission_id: String!, role_id: String!): Boolean!
    upsertProfileAccessPermission(permission_id: String!, route_id: String!, can_create: Boolean, can_read: Boolean, can_update: Boolean, can_delete: Boolean, can_archive: Boolean, is_paid: Boolean): ProfileAccessPermission!
    # Company workspace — create your own company (become its admin) after login
    "Single-use, 60s code to carry a login to another subdomain (instead of putting the JWT in the URL)."
    switchMyApp(group_id: String!): Boolean!
    "Which apps the active company uses, by domain (hr, finance, pos…); the others are switched off. Rank 90+"
    setCompanyApps(on: [String!]!): [CompanyApp!]!
    createAuthHandoff: String!
    redeemAuthHandoff(code: String!): AuthPayload
    createCompanyWorkspace(company_name: String, kind: String, teams: [String!]): AuthPayload
    # Users management
    updateUser(id: String!, isActive: Int, roleId: String, permissionId: String, profileRoleId: String, profilePermissionId: String): User!
    createUser(email: String!, username: String!, first_name: String!, last_name: String!, password: String!, mobile_number: String, role_id: String, permission_id: String): User!
    deleteUser(id: String!): Boolean!
    # Payments
    createPayment(user_id: String!, amount: Float!, currency: String, method: PaymentMethod, status: PaymentStatus, reference: String, notes: String): Payment!
    updatePayment(id: String!, amount: Float, currency: String, method: PaymentMethod, status: PaymentStatus, reference: String, notes: String): Payment!
    deletePayment(id: String!): Boolean!
    # User location info
    upsertUserInfoLocation(user_id: String!, address: String, city: String, state: String, country: String, postal_code: String, latitude: Float, longitude: Float): UserInfoLocation!
    # Branches
    createBranch(name: String!, code: String, address: String): Branch!
    updateBranch(id: String!, name: String, code: String, address: String, is_active: Boolean): Branch!
    deleteBranch(id: String!): Boolean!
    # Role ↔ Branch assignments
    assignBranchToRole(role_id: String!, branch_id: String!): RoleBranch!
    removeBranchFromRole(role_id: String!, branch_id: String!): Boolean!
    # Profile
    "language: one the web app ships (en, fil, es, ar); en or blank stores null."
    updateProfile(first_name: String, last_name: String, username: String, mobile_number: String, bio: String, location: String, company: String, blog: String, language: String, display_name: String): User!
    changePassword(current_password: String!, new_password: String!): Boolean!
    "Always true, whether or not the email has an account (core/auth/password-reset.ts)"
    requestPasswordReset(email: String!): Boolean!
    resetPassword(token: String!, password: String!): Boolean!
    # 2FA
    generateTotpSecret: TotpSetup!
    confirmTotp(code: String!): Boolean!
    setTwoFa(enabled: Boolean!, method: String): Boolean!
    disableTotp: Boolean!
    verifyTwoFaChallenge(challengeToken: String!, code: String!, trustDevice: Boolean): AuthPayload!
    "Can't use the authenticator app: email a sign-in code for this challenge instead (once a minute)."
    sendTwoFaEmailCode(challengeToken: String!): Boolean!
    "Move 2-step to a new authenticator app: a new key (QR) held in pending until finishAuthenticatorMove confirms a code. Needs a step-up."
    startAuthenticatorMove: JSON!
    "A new profile photo: checks it, then gives a one-time code to send the bytes with (JPEG, PNG or WebP, up to 8 MB)."
    startProfilePhotoUpload(input: JSON!): JSON!
    removeProfilePhoto: Boolean!
    finishAuthenticatorMove(pending: String!, code: String!): Boolean!
    # Trusted IPs
    addTrustedIp(ip_address: String!, label: String): UserTrustedIp!
    removeTrustedIp(id: String!): Boolean!
    # Sessions
    "Signs out this device's session on the server."
    logout: Boolean!
    "Re-enter the password (and 2FA code) before a sensitive action (SECURITY-PHASES S1.4)"
    stepUp(password: String!, code: String): Boolean!
    revokeLoginSession(id: String!): Boolean!
    "Signs out every device but this one; returns how many."
    revokeOtherLoginSessions: Int!
    "Replaces your backup codes with 10 new ones, shown only this once."
    generateBackupCodes: [String!]!
    "Company administrators (rank 90+): from which rank up 2FA is required; null switches the rule off."
    setCompanySecurityPolicy(require_2fa_min_rank: Int): CompanySecurityPolicy!
    # Notifications — user actions
    markNotificationRead(id: String!): Boolean!
    markAllNotificationsRead: Boolean!
    archiveNotification(id: String!): Boolean!
    unarchiveNotification(id: String!): Boolean!
    # Notifications — admin send
    sendNotification(
      title:            String!
      message:          String!
      type:             String
      url:              String
      scope:            String!
      target_user_id:   String
      target_group_ids: [String!]
      target_role_ids:  [String!]
    ): NotificationItem!
  }
  type Subscription {
    userCreated: User
    # Real-time notification delivery for the authenticated user
    notificationReceived: NotificationItem!
  }
  type User {
    id: String!
    email: String!
    username: String!
    firstName: String
    lastName: String
    first_name: String
    last_name: String
    mobileNumber: String
    bio: String
    location: String
    company: String
    blog: String
    "UI language; null = English."
    language: String
    "The name learners and families see (e.g. Teacher Ana); null = first and last name."
    display_name: String
    profileImagePath: String
    isActive: Int
    emailVerified: Boolean
    createdAt: String
    "Latest sign-in, set by the users list only."
    lastSignInAt: String
    "Under an active failed-login lockout, set by the users list only."
    isBlocked: Boolean
    role_id: String
    permission_id: String
    profile_role_id: String
    profile_permission_id: String
    role: SecurityRole
    permission: SecurityPermission
    profile_role: ProfileRole
    profile_permission: ProfilePermission
    info_location: UserInfoLocation
    two_fa_enabled: Boolean!
    two_fa_method: String
    totp_verified: Boolean!
  }
  "Subdomains the caller may open: their group's (home), or all of them for platform admins (any)."
  type SubdomainAccess {
    home: String
    any: Boolean!
  }
  type AuthPayload {
    token: String
    user: User
    requires2fa: Boolean!
    twoFaMethod: String
    challengeToken: String
  }
  type TotpSetup {
    secret: String!
    qrCodeDataUrl: String!
  }
  type UserTrustedIp {
    id: String!
    user_id: String!
    ip_address: String!
    label: String
    last_seen: String
    created_at: String
  }
  type SecurityLogin {
    id: String!
    user_id: String
    ip_address: String
    user_agent: String
    created_at: String
    last_seen_at: String
    expires_at: String
    revoked_at: String
    "This request's own session"
    current: Boolean
    "Not signed out and not expired"
    active: Boolean
  }
  type TwoFaChallenge {
    id: String!
    user_id: String!
    method: String!
    expires_at: String!
    created_at: String
  }
  type Announcement {
    id: String!
    title: String!
    content: String!
    type: String!
    is_active: Boolean!
    starts_at: String
    ends_at: String
    created_at: String!
    updated_at: String!
    created_by: String!
    creator: User
  }
  enum OAuthProviderType {
    google
    github
    facebook
    apple
  }
  enum CaptchaProviderType {
    cloudflare_turnstile
    hcaptcha
    altcha
    google_recaptcha
  }
  type CaptchaProvider {
    id: String!
    provider: CaptchaProviderType!
    enabled: Boolean!
  }
  type PublicApp {
    id: String!
    name: String!
    domain: String
    is_selectable: Boolean!
  }
  type SecurityGroup {
    id: String!
    name: String!
    domain: String
    icon: String
    is_active: Boolean!
    show_app_switcher: Boolean!
    is_selectable: Boolean!
    roles: [SecurityRole!]!
  }
  type SecurityPermission {
    id: String!
    name: String
    hierarchy_rank: Int
    is_active: Boolean!
    company_id: String
    permission_group_id: String!
  }
  type SecurityPermissionGroup {
    id: String!
    name: String!
    company_id: String
  }
  type SecurityRole {
    id: String!
    group_id: String
    name: String
    is_active: Boolean!
    is_default: Boolean!
    branches: [RoleBranch!]!
    company_id: String
    permission_group_id: String
  }
  type SecurityRoute {
    id: String!
    group_id: String
    parent_id: String
    name: String
    route_path: String
    route_code: String
    icon: String
    sort_order: Int
    is_active: Boolean!
  }
  type SecurityAccessPermission {
    id: String!
    permission_id: String
    route_id: String
    can_create: Boolean!
    can_read: Boolean!
    can_update: Boolean!
    can_delete: Boolean!
    can_archive: Boolean!
    is_paid: Boolean!
  }
  type SecurityPermissionRole {
    id: String!
    permission_id: String
    role_id: String
    is_default: Boolean!
    invite_role_ids: [String!]
  }
  type ProfilePermission {
    id: String!
    name: String
    hierarchy_rank: Int
    is_active: Boolean!
  }
  type ProfileRole {
    id: String!
    group_id: String
    name: String
    is_active: Boolean!
  }
  type ProfileRoute {
    id: String!
    group_id: String
    parent_id: String
    name: String
    route_path: String
    route_code: String
    icon: String
    sort_order: Int
    is_active: Boolean!
  }
  type ProfileAccessPermission {
    id: String!
    permission_id: String
    route_id: String
    can_create: Boolean!
    can_read: Boolean!
    can_update: Boolean!
    can_delete: Boolean!
    can_archive: Boolean!
    is_paid: Boolean!
  }
  type ProfilePermissionRole {
    id: String!
    permission_id: String
    role_id: String
  }
  type Branch {
    id: String!
    name: String!
    code: String
    address: String
    is_active: Boolean!
    created_at: String
    updated_at: String
    roles: [RoleBranch!]!
  }
  type RoleBranch {
    id: String!
    role_id: String!
    branch_id: String!
    created_at: String
    role: SecurityRole
    branch: Branch
  }
  type UserInfoLocation {
    id: String!
    user_id: String!
    address: String
    city: String
    state: String
    country: String
    postal_code: String
    latitude: Float
    longitude: Float
    created_at: String
    updated_at: String
  }
  enum PaymentStatus {
    pending
    paid
    failed
    refunded
  }
  enum PaymentMethod {
    cash
    card
    bank_transfer
    online
  }
  type Payment {
    id: String!
    user_id: String!
    amount: Float!
    currency: String!
    method: PaymentMethod!
    status: PaymentStatus!
    reference: String
    notes: String
    created_at: String
    updated_at: String
    user: User
  }
  type AuditLog {
    id:           String!
    actor_id:     String
    actor_name:   String!
    action:       String!
    entity:       String!
    entity_id:    String
    target_label: String!
    route_path:   String
    changes:      String
    ip_address:   String
    created_at:   String!
  }
  type GlobalSearchResult {
    route_id:    String!
    route_name:  String!
    route_path:  String
    route_code:  String
    perm:        String!
    record_id:   String
    matched_key: String!
    matched_val: String!
    preview:     String!
    link:        String!
  }
  type NavRoute {    id: String!
    name: String!
    route_path: String
    route_code: String
    icon: String
    sort_order: Int
    parent_id: String
    can_create: Boolean!
    can_read: Boolean!
    can_update: Boolean!
    can_delete: Boolean!
    can_archive: Boolean!
    is_paid: Boolean!
    children: [NavRoute!]!
  }
  type NotificationItem {
    id:          String!
    title:       String!
    message:     String!
    type:        String!
    url:         String
    scope:       String!
    created_at:  String!
    is_read:     Boolean!
    is_archived: Boolean!
  }
  type CustomerServiceSettings {
    id:                String!
    view_role_ids:     [String!]!
    transfer_role_ids: JSON!
    created_at:        String
    updated_at:        String
  }
`;
export default typeDefs;
