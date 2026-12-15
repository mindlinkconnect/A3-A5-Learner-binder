// The Education Binder's GraphQL surface. Payloads are JSON: the services check every input
// (service.ts, progress.ts) and the page guard maps every field (core/org/page-guard.ts).
export const binderTypeDefs = `
  type BinderJoinRequest { id: ID! user_id: String! name: String! email: String! site_name: String created_at: String! }
  extend type Query {
    binderHome: JSON!
    binderLearners(search: String, status: String): JSON!
    binderLearner(id: ID!): JSON!
    binderClasses: JSON!
    binderClass(id: ID!): JSON!
    binderRules: JSON!
    binderTerms: JSON!
    binderObservations(learner_id: ID!): JSON!
    binderA3(learner_id: ID!): JSON!
    binderTermSummary(id: ID!): JSON!
    binderVoice(learner_id: ID!): JSON!
    binderWeekGoals(class_id: ID!): JSON!
    binderCasaProgress(learner_id: ID!): JSON!
    binderPlans(learner_id: ID!): JSON!
    binderEvidence(learner_id: ID, class_id: ID, status: String): JSON!
    binderClassNotes(class_id: ID!): JSON!
    binderAiSetting: JSON!
    binderStaffRoles: JSON!
    binderStaff: JSON!
    binderJoinRequests: [BinderJoinRequest!]!
    binderStaffInvitePreview(code: String!): JSON!
    binderAudit(filter: String, before: String): JSON!
    binderCe: JSON!
    binderCeTeacher(user_id: ID): JSON!
    binderProblemReports: JSON!
    binderSearch(q: String!): JSON!
    binderPrefs: JSON!
    binderDevices: JSON!
    binderMyConcerns: JSON!
    binderConcern(id: ID!): JSON!
    binderCaseload: JSON!
    binderRecord(id: ID!): JSON!
    binderChronology(learner_id: ID!): JSON!
    binderFlags: JSON!
    binderBreakGlassReviews: JSON!
    binderWellbeing(learner_id: ID!): JSON!
    binderGuidanceThread(learner_id: ID!): JSON!
    binderHomeContext(learner_id: ID!): JSON!
    binderProfile(learner_id: ID!): JSON!
    binderMeetings(learner_id: ID!): JSON!
    binderConsentRegister(type: String!): JSON!
    binderMlcatSchedule: JSON!
    binderMlcatEligibility(class_id: ID!, at: String!): JSON!
    binderMlcatResults(learner_id: ID!): JSON!
    binderMlcatToReview: JSON!
    binderReferrals: JSON!
    binderMlcatClients: JSON!
    binderGuardians(learner_id: ID!): JSON!
    binderInvitePreview(code: String!): JSON!
    familyHome: JSON!
    binderMyDataRequests: JSON!
    familyWeek(learner_id: ID!): JSON!
    familyCalendar: JSON!
    familyForms(learner_id: ID!, lang: String): JSON!
    familyForm(id: ID!, lang: String): JSON!
    familyPrivacy(learner_id: ID!, lang: String): JSON!
    familySlots(learner_id: ID!): JSON!
    binderPrivacyRequests: JSON!
    "Retention: the saved periods (years after a learner leaves, per kind) and what the given periods would remove now."
    binderRetention(periods: JSON): JSON!
    binderConferences(class_id: ID!): JSON!
    binderConferencePrep(id: ID!): JSON!
    binderStandards(subject: String): JSON!
    binderPacing(class_id: ID!, term_id: ID, week: Int): JSON!
    binderLesson(id: ID!): JSON!
    binderReports(class_id: ID!, term_id: ID): JSON!
    binderReport(id: ID!, print: Boolean): JSON!
    binderShowcase(class_id: ID!, term_id: ID): JSON!
    binderEnrollment(learner_id: ID!): JSON!
    familyReports(learner_id: ID!): JSON!
    familyReport(id: ID!, lang: String): JSON!
  }
  extend type Mutation {
    registerBinderDevice(input: JSON!): JSON!
    switchBinderRole(to: String!): Boolean!
    wipeBinderDevice(id: ID!): JSON!
    saveBinderLearner(id: ID, input: JSON!): JSON!
    archiveBinderLearner(id: ID!): Boolean!
    setBinderCareTeam(learner_id: ID!, members: JSON!): JSON!
    saveBinderClass(id: ID, input: JSON!): JSON!
    setBinderClassLearners(id: ID!, learner_ids: [ID!]!): JSON!
    setBinderClassStaff(id: ID!, user_ids: [ID!]!): JSON!
    publishBinderRules(rules: JSON!, note: String): JSON!
    saveBinderTerm(id: ID, input: JSON!): JSON!
    logBinderObservation(input: JSON!): JSON!
    deleteBinderObservation(id: ID!): Boolean!
    lockBinderTerm(id: ID!): JSON!
    reopenBinderTerm(id: ID!, reason: String): Boolean!
    requestBinderTermLock(id: ID!, cancel: Boolean): JSON!
    remindBinderTermTeachers(id: ID!): Int!
    startBinderKidMode(class_id: ID!, pin: String!): JSON!
    endBinderKidModes(class_id: ID!): Int!
    setBinderGoal(learner_id: ID!, goal: String!): JSON!
    handleBinderTalk(id: ID!): Boolean!
    logBinderWorkCycle(input: JSON!): JSON!
    deleteBinderWorkCycle(id: ID!): Boolean!
    saveBinderPlan(learner_id: ID!, id: ID, input: JSON!): JSON!
    saveBinderPlanGoal(plan_id: ID!, id: ID, input: JSON!): JSON!
    recordBinderPlanCheck(goal_id: ID!, input: JSON!): JSON!
    deleteBinderPlanCheck(id: ID!): Boolean!
    startBinderEvidenceUpload(input: JSON!): JSON!
    "#7 A voice note (base64) or typed words about one learner: the words, and with AI on a draft observation to check. Saves nothing."
    draftBinderCapture(learner_id: ID!, input: JSON!): JSON!
    updateBinderEvidence(id: ID!, input: JSON!): Boolean!
    approveBinderEvidence(id: ID!): Boolean!
    deleteBinderEvidence(id: ID!): Boolean!
    draftBinderClassNote(class_id: ID!, input: JSON!): JSON!
    saveBinderClassNoteEntries(note_id: ID!, items: JSON!): Int!
    setBinderAi(on: Boolean!): JSON!
    grantBinderStaffRole(input: JSON!): JSON!
    assignBinderHomeroom(input: JSON!): JSON!
    endBinderHomeroom(user_id: ID!, class_id: ID!): JSON!
    reviewBinderStaffRole(id: ID!, keep: Boolean!): JSON!
    setBinderRoleTwoFaRule(on: Boolean!): JSON!
    inviteBinderStaff(input: JSON!): JSON!
    approveBinderJoinRequest(id: ID!, input: JSON!): Boolean!
    rejectBinderJoinRequest(id: ID!): Boolean!
    acceptBinderStaffInvite(code: String!, input: JSON!): JSON!
    saveBinderCeProgress(number: Int!, input: JSON!): JSON!
    submitBinderCeModule(number: Int!): JSON!
    startBinderCeUpload(number: Int!, input: JSON!): JSON!
    decideBinderCeModule(user_id: ID!, number: Int!, approve: Boolean!, note: String): JSON!
    saveBinderCeModule(number: Int!, input: JSON!): JSON!
    addBinderCoachingNote(teacher_id: ID!, input: JSON!): JSON!
    reportBinderProblem(input: JSON!): JSON!
    setBinderProblemStatus(id: ID!, status: String!): JSON!
    saveBinderPrefs(input: JSON!): JSON!
    revokeBinderStaffRole(id: ID!): JSON!
    logBinderConcern(input: JSON!): JSON!
    addToBinderConcern(id: ID!, text: String!): Boolean!
    createBinderRecord(input: JSON!): JSON!
    updateBinderRecord(id: ID!, input: JSON!): Boolean!
    addBinderRecordAction(record_id: ID!, input: JSON!): Boolean!
    toggleBinderRecordAction(id: ID!): Boolean!
    authorizeBinderShare(record_id: ID!, input: JSON!): JSON!
    acknowledgeBinderFlag(id: ID!): Boolean!
    updateBinderFlag(id: ID!, input: JSON!): Boolean!
    startBinderBreakGlass(input: JSON!): JSON!
    reviewBinderBreakGlass(id: ID!, note: String!): Boolean!
    sendBinderStrategies(learner_id: ID!, input: JSON!): Boolean!
    planBinderCheckins(learner_id: ID!, input: JSON!): Boolean!
    askBinderGuidance(learner_id: ID!, body: String!, not_a_concern: Boolean): JSON!
    saveBinderHomeContext(learner_id: ID!, input: JSON!): Boolean!
    assignBinderProfile(learner_id: ID!, input: JSON!): Boolean!
    cosignBinderProfile(id: ID!): Boolean!
    saveBinderMeeting(learner_id: ID!, id: ID, input: JSON!): JSON!
    summarizeBinderMeeting(id: ID!): JSON!
    approveBinderMeeting(id: ID!): Boolean!
    sendBinderConsents(type: String!, learner_ids: [ID!]!): JSON!
    recordBinderPaperConsent(learner_id: ID!, type: String!, signed_by: String!): Boolean!
    withdrawBinderConsent(learner_id: ID!, type: String!): JSON!
    createBinderScreeningGroup(input: JSON!): JSON!
    setBinderScreeningGroupStatus(id: ID!, status: String!): Boolean!
    reviewBinderMlcatResult(id: ID!): Boolean!
    openBinderReferral(learner_id: ID!, concern_id: ID): JSON!
    setBinderReferralStage(id: ID!, stage: String!): Boolean!
    createBinderMlcatClient(input: JSON!): JSON!
    revokeBinderMlcatClient(id: ID!): Boolean!
    saveBinderGuardian(learner_id: ID!, id: ID, input: JSON!): JSON!
    pauseBinderGuardian(id: ID!, input: JSON!): Boolean!
    inviteBinderGuardian(id: ID!): Boolean!
    acceptBinderInvite(code: String!, input: JSON!): JSON!
    shareBinderEvidence(id: ID!, share: Boolean!, ask: String): Boolean!
    startFamilyMomentUpload(input: JSON!): JSON!
    removeFamilyMoment(id: ID!): Boolean!
    replyToFamilyStory(evidence_id: ID!, body: String!): JSON!
    familyCalendarLink(renew: Boolean): JSON!
    familyFormPdfLink(id: ID!): JSON!
    answerFamilyForm(id: ID!, input: JSON!): JSON!
    signFamilyPrivacyNotice(learner_id: ID!, input: JSON!): Boolean!
    withdrawFamilyConsent(id: ID!): JSON!
    requestFamilyData(learner_id: ID!, input: JSON!): JSON!
    messageFamilyRequest(id: ID!, body: String, cancel: Boolean): Boolean!
    requestMyData(input: JSON!): JSON!
    messageMyDataRequest(id: ID!, body: String, cancel: Boolean): Boolean!
    updateBinderPrivacyRequest(id: ID!, input: JSON!): Boolean!
    saveBinderRetention(periods: JSON!): JSON!
    openBinderConferenceSlots(class_id: ID!, input: JSON!): Int!
    remindBinderConferenceFamilies(class_id: ID!): Int!
    saveBinderConferenceNotes(id: ID!, notes: String!): Boolean!
    bookFamilyConference(id: ID!, input: JSON!): Boolean!
    cancelFamilyConference(id: ID!): Boolean!
    saveBinderStandard(id: ID, input: JSON!): JSON!
    deleteBinderStandard(id: ID!): Boolean!
    saveBinderUnit(class_id: ID!, id: ID, input: JSON!): JSON!
    deleteBinderUnit(id: ID!): Boolean!
    saveBinderLesson(class_id: ID!, id: ID, input: JSON!): JSON!
    deleteBinderLesson(id: ID!): Boolean!
    draftBinderReports(class_id: ID!, term_id: ID): Int!
    saveBinderReport(id: ID!, input: JSON!): JSON!
    finalizeBinderReport(id: ID!): JSON!
    shareBinderReport(id: ID!): JSON!
    saveBinderShowcasePick(input: JSON!): Boolean!
    assignBinderClass(learner_id: ID!, input: JSON!): JSON!
    leaveBinderSchool(learner_id: ID!, input: JSON!): JSON!
  }
`;
