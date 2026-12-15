import type { ApolloServerPlugin } from '@apollo/server';
import { GraphQLError, Kind, type DocumentNode, type OperationDefinitionNode, type SelectionSetNode } from 'graphql';
import prisma from '../../lib/prisma.js';
import { ERP_READS, ERP_WRITES } from './erp-pages.js';
import { getCompanyId } from './context.js';
import { offGroupIds } from './apps.js';
// Server side of the Roles → access matrix: a query or mutation runs only if the user's permission has the right flag on the
// page it belongs to (the UI only hides buttons). save = adds or edits, so either flag will do.
type Need = 'create' | 'update' | 'delete' | 'archive' | 'save' | 'read';
const FLAGS: Record<Need, string[]> = {
    create: ['can_create'], update: ['can_update'], delete: ['can_delete'], archive: ['can_archive'], save: ['can_create', 'can_update'], read: ['can_read'],
};
const VERB: Record<Need, string> = { create: 'add on', update: 'edit on', delete: 'delete on', archive: 'archive on', save: 'add or edit on', read: 'open' };
// A mutation listed under several pages passes with any of them.
const PAGES: [string[], Partial<Record<Need, string[]>>][] = [
    [['/security/roles'], {
        create: ['createSecurityGroup', 'createSecurityPermissionGroup', 'createSecurityPermission', 'createSecurityRole', 'createProfilePermission', 'createProfileRole'],
        update: ['updateSecurityGroup', 'updateSecurityPermissionGroup', 'updateSecurityPermission', 'updateSecurityRole', 'updateProfilePermission', 'updateProfileRole',
            'setDefaultSignupRole', 'setDefaultRolePermission', 'setPermissionInviteRoles', 'assignPermissionToRole', 'removePermissionFromRole',
            'assignProfilePermissionToRole', 'removeProfilePermissionFromRole', 'upsertAccessPermission', 'upsertProfileAccessPermission', 'assignBranchToRole', 'removeBranchFromRole'],
        delete: ['deleteSecurityGroup', 'deleteSecurityPermissionGroup', 'deleteSecurityPermission', 'deleteSecurityRole', 'deleteProfilePermission', 'deleteProfileRole'],
    }],
    [['/security/routes'], {
        create: ['createSecurityRoute', 'createProfileRoute'], update: ['updateSecurityRoute', 'updateProfileRoute'], delete: ['deleteSecurityRoute', 'deleteProfileRoute'],
    }],
    [['/security/users'], {
        create: ['createUser', 'createPayment', 'sendNotification'],
        update: ['updateUser', 'updatePayment'],
        save: ['assignUserCompanyRole', 'upsertUserInfoLocation'],
        delete: ['deleteUser', 'deletePayment'],
    }],
    [['/organization/companies'], {
        create: ['createCompany', 'createBranch'], update: ['updateCompany', 'updateBranch', 'assignBranchToCompany'], delete: ['deleteBranch'],
    }],
    [['/organization/departments'], { create: ['createDepartment'] }],
    [['/organization/locations'], { create: ['createLocation'], update: ['updateLocation'] }],
    [['/organization/sites'], { save: ['saveSite'], update: ['setSiteActive'] }],
    // Requests to join a school through its site (Sites); approving gives what an invite would, so the same flag.
    [['/mcp/member'], { create: ['inviteCompanyMember', 'approveJoinRequest', 'rejectJoinRequest'], delete: ['removeCompanyMember'] }],
    [['/settings/security'], { update: ['updateAuthPolicy'] }],
    [['/settings/general'], { update: ['updatePlatformSettings'] }],
    [['/settings/oauth'], { save: ['upsertOAuthProvider'] }],
    [['/settings/captcha'], { save: ['upsertCaptchaProvider'] }],
    [['/settings/customer-support'], { update: ['updateCustomerServiceSettings'] }],
    [['/settings/email'], {
        save: ['saveEmailAccount'], update: ['setDefaultEmailAccount', 'sendTestEmail', 'replyEmail'], delete: ['deleteEmailAccount'],
    }],
    [['/proxy/provider'], {
        create: ['createAiProviderConnection'],
        save: ['startAiProviderLogin', 'pollAiProviderLogin', 'completeAiProviderLogin', 'testAiProviderConnection', 'testAiProviderModel'],
        update: ['setAiProviderConnectionActive', 'setAiProviderModelsEnabled'],
        delete: ['deleteAiProviderConnection'],
    }],
    [['/proxy/combo'], { save: ['saveAiCombo'], update: ['setAiComboActive', 'setAiChatCombo'], delete: ['deleteAiCombo'] }],
    [['/proxy/combo', '/agentic/memory'], { save: ['startAiComboRun', 'stopAiComboRun'] }],
    [['/agentic/skills'], { create: ['installAiSkill', 'saveAiSkill'], delete: ['deleteAiSkill'] }],
    [['/agentic/memory'], { update: ['setAiComboMemory', 'saveAiFactSettings', 'setAiComboFacts'], delete: ['clearAiComboMemory', 'forgetAiFacts'] }],
    [['/mcp/instance/api_key', '/proxy/api_keys'], { create: ['createAiApiKey'], update: ['setAiApiKeyPlan'], delete: ['deleteAiApiKey'] }],
    [['/mcp/instance/api_key'], { update: ['setAiApiKeyApp'] }],
    [['/proxy/api_keys'], { create: ['createAiRedeemCode'], delete: ['deleteAiRedeemCode'] }],
    [['/proxy/usage_limit'], { save: ['saveAiUsagePlan'], delete: ['deleteAiUsagePlan'] }],
    [['/mcp/plan'], { create: ['startPlanCheckout', 'redeemPlanCode'] }],
    [['/mcp/play_ground'], { read: ['aiPlaygroundChat', 'aiPlaygroundConfirm', 'aiPlaygroundTranscribe'] }],
    [['/mcp/instance/monitor', '/dashboard'], { update: ['resolveSiteIncident'] }],
    // The Security page and the dashboard's security panels: block or allow an attacker's IP by hand.
    [['/mcp/instance/security', '/dashboard'], { create: ['blockIp', 'allowIp'], delete: ['unblockIp', 'removeAllowedIp'] }],
    [['/mcp/instance/database'], {
        create: ['createDbConnection'],
        save: ['testDbConnection'],
        // Queries and exports run any SQL, writes included.
        update: ['updateDbConnection', 'runDbQuery', 'createDbExport', 'updateDbRow', 'setDbAiTable', 'setDbAiTables', 'setDbAiTableWrite'],
        delete: ['deleteDbConnection', 'deleteDbRows'],
    }],
    [['/mcp/instance/api'], {
        create: ['createApiCollection', 'createApiRequest'],
        update: ['renameApiCollection', 'setApiCollectionMcp', 'updateApiRequest', 'shareApiRequestAuth', 'sendApiRequest'],
        delete: ['deleteApiCollection', 'deleteApiRequest'],
    }],
    [['/mcp/instance/webhook'], { create: ['createWebhook'], update: ['updateWebhook', 'rotateWebhookToken'], delete: ['deleteWebhook'] }],
    [['/mcp/instance/server_side_event'], {
        create: ['createEventStream', 'publishEvent'], update: ['updateEventStream', 'rotateEventStream'], delete: ['deleteEventStream'],
    }],
    // The binder (src/modules/binder): learners and classes are the school office's work (rank 80+ in the service);
    // teachers log observations; rules, quarters and reopening need rank 80-90 in the service.
    [['/binder/learners'], { save: ['saveBinderLearner'], update: ['setBinderCareTeam'], archive: ['archiveBinderLearner'] }],
    [['/binder/classes'], { save: ['saveBinderClass', 'setBinderClassLearners', 'setBinderClassStaff'] }],
    // Removing an entry is only for its author while the quarter is open (checked in the service), so it counts as writing.
    [['/binder/observations', '/binder/learners'], { save: ['logBinderObservation', 'logBinderWorkCycle', 'deleteBinderObservation', 'deleteBinderWorkCycle'] }],
    [['/binder/quarters'], { save: ['saveBinderTerm', 'lockBinderTerm', 'reopenBinderTerm', 'publishBinderRules', 'requestBinderTermLock', 'remindBinderTermTeachers'] }],
    // Kid mode (src/modules/binder/voice.ts): only the class's teachers open it; the tablet then uses /kid/* REST routes.
    [['/binder/kid'], { save: ['startBinderKidMode', 'endBinderKidModes'] }],
    [['/binder/learners', '/binder/kid'], { save: ['setBinderGoal'] }],
    // ILC plans (src/modules/binder/plan.ts): the learner's teachers write; a check is removed only by its author.
    [['/binder/learners'], { save: ['saveBinderPlan', 'saveBinderPlanGoal', 'recordBinderPlanCheck', 'deleteBinderPlanCheck'] }],
    // Portfolio (src/modules/binder/evidence.ts): the learner's teachers capture and approve; only the author removes.
    [['/binder/portfolio', '/binder/learners'], { save: ['startBinderEvidenceUpload', 'draftBinderCapture', 'updateBinderEvidence', 'approveBinderEvidence', 'deleteBinderEvidence'] }],
    // One note for the class (src/modules/binder/classnote.ts): its teachers write and confirm; AI is off until rank 90 turns it on.
    [['/binder/observations'], { save: ['draftBinderClassNote', 'saveBinderClassNoteEntries'] }],
    [['/binder/quarters'], { update: ['setBinderAi'] }],
    [['/binder/records', '/binder', '/binder/learners'], { save: ['logBinderConcern', 'addToBinderConcern', 'acknowledgeBinderFlag', 'updateBinderFlag'] }],
    [['/binder/records'], { save: ['createBinderRecord', 'updateBinderRecord', 'addBinderRecordAction', 'toggleBinderRecordAction', 'authorizeBinderShare', 'startBinderBreakGlass'] }],
    [['/binder/staff'], { save: ['grantBinderStaffRole', 'revokeBinderStaffRole', 'reviewBinderBreakGlass', 'createBinderMlcatClient', 'revokeBinderMlcatClient', 'assignBinderHomeroom', 'endBinderHomeroom', 'reviewBinderStaffRole', 'setBinderRoleTwoFaRule', 'inviteBinderStaff', 'approveBinderJoinRequest', 'rejectBinderJoinRequest'] }],
    [['/binder/mlcat'], { save: ['sendBinderConsents', 'recordBinderPaperConsent', 'withdrawBinderConsent', 'createBinderScreeningGroup', 'setBinderScreeningGroupStatus', 'openBinderReferral', 'setBinderReferralStage'] }],
    [['/binder/mlcat', '/binder/learners', '/binder/records'], { save: ['reviewBinderMlcatResult'] }],
    [['/binder/learners'], { save: ['saveBinderGuardian', 'pauseBinderGuardian', 'inviteBinderGuardian'] }],
    [['/binder/learners', '/binder/portfolio'], { save: ['shareBinderEvidence'] }],
    [['/family', '/family/calendar', '/family/forms', '/family/privacy'], { save: ['answerFamilyForm', 'signFamilyPrivacyNotice', 'withdrawFamilyConsent', 'requestFamilyData', 'messageFamilyRequest', 'bookFamilyConference', 'cancelFamilyConference', 'startFamilyMomentUpload', 'removeFamilyMoment', 'replyToFamilyStory', 'familyCalendarLink', 'familyFormPdfLink'] }],
    [['/binder/privacy'], { save: ['updateBinderPrivacyRequest', 'saveBinderRetention'] }],
    [['/binder/conferences'], { save: ['openBinderConferenceSlots', 'remindBinderConferenceFamilies', 'saveBinderConferenceNotes'] }],
    [['/binder/curriculum'], { save: ['saveBinderStandard', 'deleteBinderStandard'] }],
    [['/binder/pacing'], { save: ['saveBinderUnit', 'deleteBinderUnit', 'saveBinderLesson', 'deleteBinderLesson'] }],
    [['/binder/reports'], { save: ['draftBinderReports', 'saveBinderReport', 'finalizeBinderReport', 'shareBinderReport'] }],
    [['/binder/reports', '/binder/portfolio'], { save: ['saveBinderShowcasePick'] }],
    [['/binder/learners'], { update: ['assignBinderClass', 'leaveBinderSchool'] }],
    [['/binder/help'], { save: ['reportBinderProblem', 'setBinderProblemStatus'] }],
    [['/binder/settings'], { save: ['saveBinderPrefs'] }],
    [['/binder/ce'], { save: ['saveBinderCeProgress', 'submitBinderCeModule', 'startBinderCeUpload', 'decideBinderCeModule', 'saveBinderCeModule', 'addBinderCoachingNote'] }],
    [['/binder/learners', '/binder/records'], { save: ['sendBinderStrategies', 'planBinderCheckins', 'askBinderGuidance', 'saveBinderHomeContext', 'assignBinderProfile', 'cosignBinderProfile', 'saveBinderMeeting', 'summarizeBinderMeeting', 'approveBinderMeeting'] }],
    [['/binder'], { save: ['handleBinderTalk'] }],
];
/** Mutations every signed-in user runs on their own account or session, whatever their role. */
export const SELF_SERVICE = new Set([
    'login', 'register', 'requestPasswordReset', 'resetPassword', 'loginWithProvider', 'verifyTwoFaChallenge', 'sendTwoFaEmailCode', 'switchMyApp', 'createAuthHandoff', 'redeemAuthHandoff',
    'createCompanyWorkspace', 'acceptMemberInvite',
    // Asking to join a school from its site's sign-in (Sites): only creates a request its admin must approve.
    'requestToJoin',
    'updateProfile', 'changePassword', 'generateTotpSecret', 'confirmTotp', 'setTwoFa', 'disableTotp', 'startAuthenticatorMove', 'finishAuthenticatorMove', 'startProfilePhotoUpload', 'removeProfilePhoto', 'addTrustedIp', 'removeTrustedIp',
    'logout', 'stepUp', 'revokeLoginSession',
    // The guardian invite link: the code is the proof (src/modules/binder/family.ts).
    'acceptBinderInvite', 'acceptBinderStaffInvite', 'revokeOtherLoginSessions', 'generateBackupCodes',
    // The mobile app's own device (src/modules/binder/devices.ts): staff and families alike; the service lets only the
    // device's own user or an administrator wipe it.
    'registerBinderDevice', 'wipeBinderDevice',
    // #42 A staff member's requests about their own data (the service checks it's theirs; the DPO handles them).
    'requestMyData', 'messageMyDataRequest',
    // #36 Logs a switch between the staff app and the family app; it opens nothing itself.
    'switchBinderRole',
    // The company's 2FA rule (route-less, every app's companies); the resolver itself needs rank 90.
    'setCompanySecurityPolicy',
    'markNotificationRead', 'markAllNotificationsRead', 'archiveNotification', 'unarchiveNotification',
    // The header's assistant; it answers from data the user can already see.
    'askErp',
    // Industry modules on /settings/setup (route-less); the resolver itself needs rank 90.
    'setIndustryModules',
    // Apps in use on /settings/setup (route-less); the resolver itself needs rank 90.
    'setCompanyApps',
    // HR attendance devices: signed by the device's own key, no user.
    'recordPunch',
    // The CCTV store box sends zone counts, signed by its own key (src/modules/pos/vision.ts).
    'visionIngest',
]);
// Queries: which pages show each one's data (any of them will do). The security pages name theirs at runtime
// (`${scope}Roles`, …), so those are listed by hand rather than found by search.
const MCP = ['/dashboard', '/mcp/instance/api', '/mcp/instance/monitor', '/mcp/instance/server_side_event', '/mcp/instance/webhook'];
const AI_PAGES = ['/proxy/provider', '/proxy/provider_quota', '/proxy/combo', '/proxy/api_keys', '/proxy/usage_limit', '/agentic/memory', '/agentic/skills',
    '/mcp/instance/database', '/mcp/instance/api_key', '/mcp/instance/mcp', '/mcp/plan', '/mcp/play_ground', '/settings/email', ...MCP];
const BINDER = ['/binder/learners', '/binder/classes', '/binder/observations', '/binder/quarters'];
// HR pages pick branches and departments (src/modules/hr).
const HR = ['/human_resources', '/human_resources/employees', '/human_resources/attendance', '/human_resources/payroll', '/human_resources/settings',
    '/human_resources/service-charge', '/human_resources/reports', '/human_resources/recruitment'];
const READS: [string[], string[]][] = [
    [['/security/roles', '/security/routes', '/settings/customer-support'], ['securityGroups']],
    [['/security/users', '/security/roles'], ['securityPermissions']],
    [['/security/users', '/security/roles', '/workflow/definitions'], ['securityRoles']],
    [['/security/roles'], ['securityPermissionGroups', 'securityAccessPermissions', 'securityPermissionRoles', 'profileAccessPermissions', 'profilePermissionRoles', 'branches']],
    [['/security/roles', '/security/routes'], ['securityRoutes', 'profileRoutes']],
    [['/security/users', '/security/roles'], ['profilePermissions', 'profileRoles', 'roleBranches']],
    [['/security/users', '/security/roles', '/mcp/instance/api_key'], ['users']],
    [['/security/users'], ['usersCount', 'user', 'userPayments', 'userInfoLocation', 'allNotifications']],
    [['/security/audit', '/finance/audit-and-compliance/compliance-reports'], ['auditLogs', 'auditLogsCount']],
    [['/crm/tickets', '/security/customer_support', '/settings/customer-support'], ['customerServiceSettings']],
    [['/organization/departments', ...HR], ['orgDepartments']],
    [['/organization/locations', ...BINDER, ...HR], ['orgLocations']],
    // HR links an employee to a member's login.
    [['/mcp/member', ...BINDER, '/human_resources/employees'], ['orgMembers']],
    [['/mcp/member'], ['memberInviteRoles', 'memberInviteTeams', 'joinRequests']],
    [['/organization/sites'], ['sites', 'siteFormOptions']],
    [AI_PAGES, ['aiProviderCatalog', 'aiProviderConnections']],
    [['/proxy/provider_quota'], ['aiProviderQuotas', 'aiTokenUsage', 'aiTokenSources']],
    [['/proxy/combo', '/agentic/memory', '/mcp/plan', '/proxy/usage_limit'], ['aiCombos']],
    [['/proxy/combo', '/agentic/memory'], ['aiComboRun']],
    [['/agentic/skills', '/proxy/combo'], ['aiSkills', 'aiSkill']],
    [['/agentic/skills'], ['searchAiSkills', 'browseAiSkills']],
    [['/proxy/api_keys', '/mcp/instance/api_key', '/mcp/instance/mcp', '/mcp/plan', '/mcp/play_ground', '/agentic/memory'], ['aiApiKeys']],
    [['/proxy/api_keys', '/mcp/instance/api_key', '/mcp/plan', '/mcp/play_ground'], ['aiRedeemCodes']],
    [['/proxy/api_keys', '/mcp/instance/api_key', '/mcp/plan', '/mcp/play_ground', '/proxy/usage_limit'], ['aiUsagePlans', 'planFeatures']],
    [['/agentic/memory'], ['aiComboMemories', 'aiComboMemorySessions', 'aiComboMemoryTurns', 'aiFactSettings', 'aiFacts']],
    [['/mcp/instance/database', ...MCP], ['dbConnections', 'dbServerDetails', 'dbTableKey', 'dbAiAccess', 'dbTableColumns', 'dbAiPreview']],
    [MCP, ['apiCollections', 'siteApps', 'siteRoutes']],
    [['/dashboard', '/mcp/instance/monitor', '/mcp/instance/server_side_event', '/mcp/instance/webhook'], ['webhooks', 'webhookCalls']],
    [['/mcp/instance/server_side_event'], ['eventStreams']],
    [['/dashboard', '/mcp/instance/monitor'], ['siteIncidents', 'siteIssues', 'siteMetrics', 'siteInfra']],
    [['/dashboard', '/mcp/instance/security'], ['siteSecurity', 'attackBoard', 'attackerTimeline', 'explainAttacker', 'blockedIps', 'allowedIps']],
    [['/mcp/instance/security'], ['vulnerabilityNews']],
    [['/dashboard'], ['siteHost']],
    [['/settings/email'], ['emailAccounts', 'emailInbox', 'emailMessage']],
    [['/settings/security'], ['authPolicy']],
    [['/settings/general'], ['platformSettings']],
    [['/settings/oauth'], ['oauthProviders']],
    [['/binder'], ['binderHome']],
    [['/binder/learners'], ['binderLearners', 'binderLearner']],
    [['/binder/classes', '/binder/observations', '/binder/learners', '/binder/kid'], ['binderClasses', 'binderClass']],
    [['/binder/observations', '/binder/quarters', '/binder/learners'], ['binderRules', 'binderTerms']],
    [['/binder/observations', '/binder/learners'], ['binderObservations', 'binderA3']],
    [['/binder/learners'], ['binderVoice', 'binderCasaProgress', 'binderPlans']],
    [['/binder/portfolio', '/binder/learners'], ['binderEvidence']],
    [['/binder/observations'], ['binderClassNotes']],
    [['/binder/observations', '/binder/quarters'], ['binderAiSetting']],
    // Safeguarding and guidance (src/modules/binder/safeguarding.ts, guidance.ts, profiles.ts): restricted; the services
    // check school roles and care teams, never rank. Any page a learner shows on can log a concern.
    [['/binder/records', '/binder', '/binder/learners'], ['binderMyConcerns', 'binderConcern', 'binderFlags']],
    [['/binder/records'], ['binderCaseload', 'binderRecord', 'binderChronology']],
    [['/binder/staff'], ['binderStaffRoles', 'binderBreakGlassReviews', 'binderMlcatClients', 'binderStaff', 'binderJoinRequests']],
    [['/binder/staff', '/binder/records'], ['binderAudit']],
    [['/binder/ce'], ['binderCe', 'binderCeTeacher']],
    [['/binder/help'], ['binderProblemReports']],
    [['/binder'], ['binderSearch']],
    [['/binder/settings'], ['binderPrefs']],
    // MLCAT and consent (src/modules/binder/mlcat.ts): guidance roles plan; the register is also for managers.
    [['/binder/mlcat'], ['binderConsentRegister', 'binderMlcatSchedule', 'binderMlcatEligibility', 'binderMlcatToReview', 'binderReferrals']],
    [['/binder/mlcat', '/binder/learners', '/binder/records'], ['binderMlcatResults']],
    // Families (src/modules/binder/family.ts, forms.ts, conferences.ts): staff manage guardians; the family app shows a
    // guardian their own children only (checked in the service, never by rank).
    [['/binder/learners'], ['binderGuardians']],
    [['/family', '/family/calendar', '/family/forms', '/family/privacy'], ['familyHome', 'familyWeek', 'familyCalendar', 'familyForms', 'familyForm', 'familyPrivacy', 'familySlots']],
    [['/binder/privacy'], ['binderPrivacyRequests', 'binderRetention']],
    [['/binder/conferences'], ['binderConferences', 'binderConferencePrep']],
    [['/binder/curriculum', '/binder/pacing'], ['binderStandards']],
    [['/binder/pacing'], ['binderPacing', 'binderLesson']],
    [['/binder/reports'], ['binderReports', 'binderReport']],
    [['/binder/reports', '/binder/portfolio'], ['binderShowcase']],
    [['/binder/learners'], ['binderEnrollment']],
    [['/family'], ['familyReports', 'familyReport']],
    [['/binder/learners', '/binder/records'], ['binderWellbeing', 'binderGuidanceThread', 'binderHomeContext', 'binderProfile', 'binderMeetings']],
    [['/binder/kid'], ['binderWeekGoals']],
    [['/binder/quarters'], ['binderTermSummary']],
];
/** Queries anyone may run (the resolvers check sign-in themselves): their own account, the header and sidebar, login and signup. */
export const OPEN_QUERIES = new Set([
    'me', 'checkNewPassword', 'myPhotoUrl', 'twoFaOptions', 'languageOptions', 'myApps', 'myNavigation', 'myProfileNavigation', 'myGroupDomain', 'mySubdomainAccess', 'needsWorkspaceSetup', 'pageInSubdomain',
    'myTeams', 'canAddTeam', 'myTrustedIps', 'myLoginSessions', 'myAccountSecurity', 'companySecurityPolicy', 'myNotifications', 'myNotificationsCount', 'activeAnnouncements', 'activeOrg', 'orgCompanies', 'orgCanCreateCompany', 'myBilling',
    'captchaProviders', 'selectableGroups', 'groupDomains',
    // A school's sign-in link (Sites): its name and apps, before sign-in; and the signed-in person's own request to join.
    'siteInfo', 'myJoinStatus',
    // The emailed member invite page, before sign-in: the code is the proof, like acceptMemberInvite.
    'memberInvitePreview',
    // The setup checklist and industry modules (/settings/setup): route-less, so every app's companies reach it.
    'setupStatus', 'industryModules', 'companyApps',
    // Searches only the pages their sidebar shows.
    'globalSearch',
    // Before accepting a guardian invite: only the code's holder learns what it is for.
    'binderInvitePreview',
    'binderStaffInvitePreview',
    // Your own Binder mobile devices (administrators: the school's), src/modules/binder/devices.ts.
    'binderDevices',
    'binderMyDataRequests',
    // The CCTV store box's cameras and zones: signed by its own key, no user (src/modules/pos/vision.ts).
    'visionHubConfig',
]);
type Gate = { path: string; need: Need }[];
export const PAGE_OF = new Map<string, Gate>();
for (const [paths, needs] of [...PAGES, ...ERP_WRITES] as typeof PAGES) {
    for (const [need, names] of Object.entries(needs) as [Need, string[]][]) {
        for (const name of names) PAGE_OF.set(name, [...(PAGE_OF.get(name) ?? []), ...paths.map((path) => ({ path, need }))]);
    }
}
export const READ_OF = new Map<string, Gate>();
for (const [paths, names] of [...READS, ...ERP_READS]) {
    for (const name of names) READ_OF.set(name, [...(READ_OF.get(name) ?? []), ...paths.map((path) => ({ path, need: 'read' as const }))]);
}
/** Top-level fields an operation runs, through inline fragments and fragment spreads (validation already ruled out cycles). */
export function topLevelFields(operation: OperationDefinitionNode, document: DocumentNode): string[] {
    const fragments = new Map(document.definitions.flatMap((d) => (d.kind === Kind.FRAGMENT_DEFINITION ? [[d.name.value, d] as const] : [])));
    const walk = (set: SelectionSetNode): string[] => set.selections.flatMap((s) =>
        s.kind === Kind.FIELD ? [s.name.value]
            : s.kind === Kind.INLINE_FRAGMENT ? walk(s.selectionSet)
                : fragments.has(s.name.value) ? walk(fragments.get(s.name.value)!.selectionSet) : []);
    return walk(operation.selectionSet);
}
type Flag = 'can_create' | 'can_read' | 'can_update' | 'can_delete' | 'can_archive';
type Access = Record<Flag, boolean | null> & { route: { route_path: string | null; group_id?: string | null } | null };
/** The rows of pages in apps the active company uses (Company → Apps in use), and whether any were dropped for that */
async function inUsedApps(rows: Access[]) {
    const off = await offGroupIds(getCompanyId());
    if (!off.size) return { rows, dropped: false };
    const kept = rows.filter((r) => !(r.route?.group_id && off.has(r.route.group_id)));
    return { rows: kept, dropped: kept.length < rows.length };
}
/**
 * #36 One account, two roles: a staff member who is also a parent opens the family app with their staff account. The
 * family pages need no role grant when the user has a live guardian link; the family resolvers still check each child.
 */
const FAMILY_PAGES = new Set(['/family', '/family/calendar', '/family/forms', '/family/privacy']);
/** The same Apps in use rule a Guardian role meets: the link opens nothing while the school has the family app off. */
export const familyAppOff = async () => {
    const off = await offGroupIds(getCompanyId());
    if (!off.size) return false;
    const g = await prisma.securityGroup.findFirst({ where: { domain: 'family' }, select: { id: true } });
    return !!g && off.has(g.id);
};
// The Binder's own table, so only on the Binder's client (it serves the family pages); elsewhere nobody is a guardian.
const isGuardian = async (userId: string | undefined) => {
    const guardians = (prisma as unknown as { binderGuardian?: { count(a: unknown): Promise<number> } }).binderGuardian;
    return !!userId && !!guardians && (await guardians.count({ where: { user_id: userId, access: 'full', paused_at: null, learner: { deleted_at: null } } })) > 0;
};
const APP_OFF = 'That app is switched off for this company. An administrator can turn it on in Settings → Apps in use.';
/** Throws unless the user's permission allows every field of a query or mutation; one lookup for the whole operation. */
export async function assertPageAccess(user: { id?: string; permission_id?: string | null } | null | undefined, kind: 'query' | 'mutation', fields: string[]): Promise<void> {
    const [open, gates] = kind === 'mutation' ? [SELF_SERVICE, PAGE_OF] : [OPEN_QUERIES, READ_OF];
    // __typename, __schema, __type: GraphQL's own fields.
    const gated = [...new Set(fields)].filter((f) => !f.startsWith('__') && !open.has(f));
    if (!gated.length) return;
    // Fails closed: a new query or mutation stays unusable until it's given a page here (tests/page-guard.test.ts catches it first).
    const unassigned = gated.find((f) => !gates.has(f));
    if (unassigned) throw forbidden(`${unassigned} isn't assigned to a page yet, so it can't be run.`);
    if (!user) throw new GraphQLError('Not authenticated', { extensions: { code: 'UNAUTHENTICATED', http: { status: 200 } } });
    const paths = [...new Set(gated.flatMap((f) => gates.get(f)!.map((g) => g.path)))];
    // Like the sidebar (myNavigation): the permission's rows, whichever company they were set up for.
    const all: Access[] = user.permission_id ? await prisma.securityAccessPermission.findMany({
        where: { permission_id: user.permission_id, route: { route_path: { in: paths }, is_active: true } },
        select: { can_create: true, can_read: true, can_update: true, can_delete: true, can_archive: true, route: { select: { route_path: true, group_id: true } } },
    }) : [];
    const { rows, dropped } = await inUsedApps(all);
    let guardian: boolean | undefined;
    for (const f of gated) {
        const gate = gates.get(f)!;
        if (gate.some(({ path, need }) => rows.some((r) => r.route?.route_path === path && FLAGS[need].some((flag) => r[flag as Flag])))) continue;
        if (gate.every((g) => FAMILY_PAGES.has(g.path)) && (guardian ??= await isGuardian(user.id))) {
            if (await familyAppOff()) throw forbidden(APP_OFF);
            continue;
        }
        if (dropped && gate.some(({ path, need }) => all.some((r) => r.route?.route_path === path && FLAGS[need].some((flag) => r[flag as Flag])))) throw forbidden(APP_OFF);
        const pages = [...new Set(gate.map((g) => g.path))].join(' or ');
        throw forbidden(`Your role can't ${VERB[gate[0].need]} ${pages}. Ask an administrator to give it access in Roles.`);
    }
}
/** The same check for pages known only at runtime: a generic field (hrRows, saveHrRow) picks the page per table. */
export async function assertPathAccess(user: { permission_id?: string | null } | null | undefined, paths: string[], need: Need): Promise<void> {
    if (!user) throw new GraphQLError('Not authenticated', { extensions: { code: 'UNAUTHENTICATED', http: { status: 200 } } });
    const all: Access[] = user.permission_id ? await prisma.securityAccessPermission.findMany({
        where: { permission_id: user.permission_id, route: { route_path: { in: paths }, is_active: true } },
        select: { can_create: true, can_read: true, can_update: true, can_delete: true, can_archive: true, route: { select: { route_path: true, group_id: true } } },
    }) : [];
    const { rows, dropped } = await inUsedApps(all);
    if (rows.some((r) => FLAGS[need].some((flag) => r[flag as Flag]))) return;
    if (dropped && all.some((r) => FLAGS[need].some((flag) => r[flag as Flag]))) throw forbidden(APP_OFF);
    throw forbidden(`Your role can't ${VERB[need]} ${paths.join(' or ')}. Ask an administrator to give it access in Roles.`);
}
// 200 like any resolver error, so the UI shows the message the usual way (thrown here, Apollo would answer 500).
const forbidden = (message: string) => new GraphQLError(message, { extensions: { code: 'FORBIDDEN', http: { status: 200 } } });
/** Open fields that still reach company data, so they wait until a required 2FA is on. */
const NEEDS_TWO_FA = new Set(['askErp', 'globalSearch', 'setIndustryModules', 'setCompanyApps', 'setCompanySecurityPolicy']);
/**
 * The company requires 2FA at this user's rank and it's off (src/core/auth/security.ts): only their own account, the
 * app shell and sign-in work, so they can turn it on. Everything else answers TWO_FA_REQUIRED, which sends the UI there.
 */
export function assertTwoFaSetUp(twoFaRequired: boolean | undefined, kind: 'query' | 'mutation', fields: string[]): void {
    if (!twoFaRequired) return;
    const open = kind === 'mutation' ? SELF_SERVICE : OPEN_QUERIES;
    const blocked = fields.find((f) => !f.startsWith('__') && (!open.has(f) || NEEDS_TWO_FA.has(f)));
    if (blocked) throw new GraphQLError('Your company requires two-step sign-in for your role. Turn it on in your profile to continue.', { extensions: { code: 'TWO_FA_REQUIRED', http: { status: 200 } } });
}
export const pageGuardPlugin: ApolloServerPlugin<any> = {
    async requestDidStart() {
        return {
            async didResolveOperation({ operation, document, contextValue }) {
                if (operation?.operation !== 'query' && operation?.operation !== 'mutation') return;
                assertTwoFaSetUp(contextValue?.twoFaRequired, operation.operation, topLevelFields(operation, document));
                await assertPageAccess(contextValue?.user, operation.operation, topLevelFields(operation, document));
            },
        };
    },
};
