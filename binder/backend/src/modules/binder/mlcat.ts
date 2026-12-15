// Consent and MLCAT screening (docs/BINDER-PLAN.md W4; mockup #15, #27, #50, #65, #83, #107). Consent is per type and
// never assumed; a learner is screened only with signed MLCAT consent and from age 6. Results come in only over a signed
// request from a registered client (SECURITY-PHASES S4.7): HMAC-SHA256 of "<timestamp>.<body>", within 5 minutes, from
// an allowed IP, idempotent on MLCAT's result id. They are sealed, read only through the restricted helper, and never
// change scores or assign a profile. A safety flag in a result raises a Binder flag at once.
// shortcut: the payload and signing scheme are ours until the MLCAT integration contract (D5) arrives; adapt parseResult
// and verifyRequest to it then.
import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { runWithOrgContext } from '@tracker/platform/core/org/context.js';
import { nextDocumentNumber } from '@tracker/platform/core/sequence/numbering.js';
import { requireStepUp } from '@tracker/platform/core/auth/security.js';
import { seal, open } from '@tracker/platform/lib/sealed.js';
import { jsonify, requireRank, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, learnerName, nameSel, oneOf, rankOf, text, userNames } from './service.js';
import { ACK_MS, alert, restrictedFor, rolesOf, staffWith } from './safeguarding.js';

export const CONSENT_TYPES = ['mlcat', 'photos', 'class_updates', 'privacy', 'trips', 'profile'] as const;
export const DOMAINS = ['emotional', 'behavior', 'social', 'home_safety', 'learning'] as const;
const LEVELS = ['typical', 'elevated', 'high'] as const;
const KINDS = ['baseline', 'follow_up', 'referral'] as const;
const MODES = ['read_aloud', 'independent'] as const;
export const REFERRAL_STAGES = ['teacher_concern', 'awaiting_consent', 'screen_scheduled', 'support_plan', 'closed'] as const;
export const MIN_AGE = 6;
const GROUP_MAX = 5;
const CLASH_MS = 60 * 60_000;
const SKEW_MS = 5 * 60_000;
const DAY = 864e5;
const GUIDANCE = ['safeguarding_lead', 'backup_lead', 'counselor'];
const ROUTE = '/binder/mlcat';

/** Age in whole years on a date. */
export const ageOn = (dob: Date | null | undefined, on: Date) => {
    if (!dob) return null;
    let a = on.getUTCFullYear() - dob.getUTCFullYear();
    if (on.getUTCMonth() < dob.getUTCMonth() || (on.getUTCMonth() === dob.getUTCMonth() && on.getUTCDate() < dob.getUTCDate())) a--;
    return a;
};
/** Who may plan screenings: the safeguarding lead, backup and counselors. */
async function guidance(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const roles = await rolesOf(companyId, user.id);
    if (!roles.some((r) => GUIDANCE.includes(r))) throw new Error('MLCAT is for guidance counselors and the safeguarding lead');
    return { user, companyId, roles };
}

// ================= consent (#107, #65, S5.1) =================
/** The current consent per learner for a type: the latest row. */
export async function currentConsents(learnerIds: string[], type: string) {
    const rows = await prisma.binderConsent.findMany({ where: { learner_id: { in: learnerIds }, type }, orderBy: { created_at: 'desc' } });
    const out = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if (!out.has(r.learner_id)) out.set(r.learner_id, r);
    return out;
}
/** Signed MLCAT consent on a date: signed on or before it, and not withdrawn before it. */
export const consentOn = (c: { status: string; signed_at: Date | null; withdrawn_at: Date | null } | undefined, on: Date) =>
    !!c && !!c.signed_at && +c.signed_at <= +on + DAY && (c.status === 'signed' || (c.status === 'withdrawn' && !!c.withdrawn_at && +c.withdrawn_at > +on + DAY));

/** The register for one type (#107): who signed, who hasn't, withdrawn, and (for MLCAT) who is too young. */
export async function consentRegister(ctx: Ctx, type: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const t = oneOf(type, CONSENT_TYPES, 'Type');
    if (rankOf(user) < 80 && !(await rolesOf(companyId, user.id)).some((r) => GUIDANCE.includes(r))) throw new Error('The consent register is for guidance staff and managers');
    const learners = await prisma.binderLearner.findMany({ where: { company_id: companyId, deleted_at: null, status: 'active' }, select: { id: true, ...nameSel, date_of_birth: true, grade_label: true, level_code: true }, orderBy: [{ last_name: 'asc' }] });
    const cur = await currentConsents(learners.map((l) => l.id), t);
    const today = new Date();
    const rows = learners.map((l) => {
        const c = cur.get(l.id);
        const age = ageOn(l.date_of_birth, today);
        const eligible = t !== 'mlcat' || (age != null && age >= MIN_AGE);
        const state = !eligible ? 'not_eligible' : !c ? 'missing' : c.status === 'signed' ? 'signed' : c.status === 'withdrawn' ? 'withdrawn' : c.status === 'declined' ? 'declined' : 'missing';
        return { learner_id: l.id, name: learnerName(l), grade: l.grade_label, age, state, sent_at: c?.sent_at ?? null, reminders: c?.reminders ?? 0, signed_at: c?.signed_at ?? null, signed_by: c?.signed_by_name ?? null, signed_via: c?.signed_via ?? null, fingerprint: c?.fingerprint?.slice(0, 8) ?? null, withdrawn_at: c?.withdrawn_at ?? null, eligible_from: l.date_of_birth && !eligible ? new Date(Date.UTC(l.date_of_birth.getUTCFullYear() + MIN_AGE, l.date_of_birth.getUTCMonth(), l.date_of_birth.getUTCDate())) : null };
    });
    const count = (s: string) => rows.filter((r) => r.state === s).length;
    return jsonify({ type: t, counts: { signed: count('signed'), missing: count('missing') + count('declined'), withdrawn: count('withdrawn'), not_eligible: count('not_eligible') }, rows });
}

/** Sends (or reminds) a consent request. It reaches families in the family app; until then staff follow up on paper. */
export async function sendConsents(ctx: Ctx, type: string, learnerIds: string[]) {
    const { user, companyId } = await guidance(ctx).catch(async (e) => { if (rankOf(requireUser(ctx)) >= 80) return { user: requireUser(ctx), companyId: companyOf(ctx), roles: [] }; throw e; });
    const t = oneOf(type, CONSENT_TYPES, 'Type');
    const ids = [...new Set((learnerIds ?? []).map(String))];
    const learners = await prisma.binderLearner.findMany({ where: { id: { in: ids }, company_id: companyId, deleted_at: null }, select: { id: true } });
    const cur = await currentConsents(learners.map((l) => l.id), t);
    let sent = 0, reminded = 0;
    await prisma.$transaction(async (tx) => {
        for (const l of learners) {
            const c = cur.get(l.id);
            if (c?.status === 'signed') continue;
            if (c?.status === 'sent') { await tx.binderConsent.update({ where: { id: c.id }, data: { reminders: { increment: 1 }, last_reminded_at: new Date() } }); reminded++; }
            else { await tx.binderConsent.create({ data: { company_id: companyId, learner_id: l.id, type: t, created_by_id: user.id } }); sent++; }
        }
        await emitAudit({ actor: user, action: 'create', entity: 'BinderConsent', target_label: `${t} consent: ${sent} sent, ${reminded} reminded`, route_path: ROUTE }, tx);
    });
    return { sent, reminded };
}

const fingerprint = (p: { type: string; version: string; learner_id: string; name: string; at: Date }) => crypto.createHash('sha256').update(JSON.stringify(p)).digest('hex');
/** Staff record a signed paper form; the record is locked with a fingerprint. (Families sign in the family app.) */
export async function recordPaperConsent(ctx: Ctx, learnerId: string, type: string, signedBy: string) {
    const { user, companyId } = await guidance(ctx);
    const t = oneOf(type, CONSENT_TYPES, 'Type');
    const learner = await prisma.binderLearner.findFirst({ where: { id: learnerId, company_id: companyId, deleted_at: null } });
    if (!learner) throw new Error('Learner not found');
    const name = text(signedBy, 150, "The guardian's full name", true)!;
    const at = new Date();
    const c = (await currentConsents([learner.id], t)).get(learner.id);
    if (c?.status === 'signed') throw new Error('Already signed');
    const data = { status: 'signed', signed_at: at, signed_by_name: name, signed_via: 'paper', fingerprint: fingerprint({ type: t, version: c?.version ?? '1', learner_id: learner.id, name, at }) };
    await prisma.$transaction(async (tx) => {
        const r = c?.status === 'sent' ? await tx.binderConsent.update({ where: { id: c.id }, data }) : await tx.binderConsent.create({ data: { ...data, company_id: companyId, learner_id: learner.id, type: t, created_by_id: user.id } });
        await emitAudit({ actor: user, action: 'sign', entity: 'BinderConsent', entity_id: r.id, target_label: `${t} consent signed on paper by ${name} (${learnerName(learner)})`, route_path: ROUTE }, tx);
    });
    return true;
}
/**
 * Withdrawing (#65): no new screenings, the next one cancelled, past results kept (deletion is a separate request),
 * and Guidance is told so support continues other ways.
 */
export async function withdrawConsent(ctx: Ctx, learnerId: string, type: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    if (rankOf(user) < 80 && !(await rolesOf(companyId, user.id)).some((r) => GUIDANCE.includes(r))) throw new Error('Guidance staff or a manager record a withdrawal');
    const t = oneOf(type, CONSENT_TYPES, 'Type');
    const learner = await prisma.binderLearner.findFirst({ where: { id: learnerId, company_id: companyId, deleted_at: null } });
    if (!learner) throw new Error('Learner not found');
    const c = (await currentConsents([learner.id], t)).get(learner.id);
    if (!c || c.status !== 'signed') throw new Error('There is no signed consent to withdraw');
    const cancelled = await prisma.$transaction(async (tx) => {
        await tx.binderConsent.update({ where: { id: c.id }, data: { status: 'withdrawn', withdrawn_at: new Date(), withdrawn_by_id: user.id } });
        const { count } = t === 'mlcat' ? await tx.binderScreeningMember.updateMany({ where: { learner_id: learner.id, removed_at: null, group: { status: 'scheduled', scheduled_at: { gt: new Date() } } }, data: { removed_at: new Date() } }) : { count: 0 };
        await emitAudit({ actor: user, action: 'update', entity: 'BinderConsent', entity_id: c.id, target_label: `${t} consent withdrawn (${learnerName(learner)}); ${count} screening cancelled`, route_path: ROUTE }, tx);
        return count;
    });
    if (t === 'mlcat') await alert(await staffWith(companyId, ['counselor', 'safeguarding_lead']), 'Consent withdrawn', 'A family withdrew MLCAT consent. Support can continue other ways. Open MLCAT in the Binder.', ROUTE);
    return { cancelled };
}

// ================= scheduling (#50, #83) =================
/** Whether each learner of a class can be screened on a date: consent signed, aged 6 or more. */
export async function eligibility(ctx: Ctx, classId: string, at: string) {
    const { companyId } = await guidance(ctx);
    const when = new Date(at);
    if (Number.isNaN(+when)) throw new Error('Pick a date and time');
    const members = await prisma.binderClassLearner.findMany({ where: { class_id: classId, company_id: companyId, learner: { deleted_at: null, status: 'active' } }, include: { learner: true } });
    const cur = await currentConsents(members.map((m) => m.learner_id), 'mlcat');
    return jsonify(members.map(({ learner: l }) => {
        const age = ageOn(l.date_of_birth, when);
        const consent = consentOn(cur.get(l.id), when);
        const reason = age == null ? 'Birth date missing' : age < MIN_AGE ? `Under ${MIN_AGE}: observed, not screened` : !consent ? 'No consent' : null;
        return { learner_id: l.id, name: learnerName(l), age, consent, eligible: !reason, reason };
    }));
}

export async function createGroup(ctx: Ctx, input: any) {
    const { user, companyId } = await guidance(ctx);
    const cls = await prisma.binderClass.findFirst({ where: { id: String(input?.class_id ?? ''), company_id: companyId } });
    if (!cls) throw new Error('Class not found');
    const scheduled_at = new Date(String(input?.scheduled_at ?? ''));
    if (Number.isNaN(+scheduled_at) || +scheduled_at < Date.now() - 60_000) throw new Error('Pick a time that has not passed');
    const ids = [...new Set((Array.isArray(input?.learner_ids) ? input.learner_ids : []).map(String))] as string[];
    if (!ids.length || ids.length > GROUP_MAX) throw new Error(`A group has 1 to ${GROUP_MAX} learners`);
    const elig = await eligibility(ctx, cls.id, scheduled_at.toISOString());
    for (const id of ids) {
        const e = elig.find((x: any) => x.learner_id === id);
        if (!e) throw new Error("A learner isn't in this class");
        if (!e.eligible) throw new Error(`${e.name} can't be added: ${e.reason}`);
    }
    const clash = await prisma.binderScreeningGroup.findFirst({ where: { class_id: cls.id, status: 'scheduled', scheduled_at: { gt: new Date(+scheduled_at - CLASH_MS), lt: new Date(+scheduled_at + CLASH_MS) } } });
    if (clash) throw new Error(`That slot isn't free: this class already has a group at ${clash.scheduled_at.toISOString().slice(11, 16)} UTC`);
    const g = await prisma.$transaction(async (tx) => {
        const g = await tx.binderScreeningGroup.create({ data: {
            company_id: companyId, class_id: cls.id, scheduled_at, room: text(input?.room, 60, 'Room'), mode: oneOf(input?.mode, MODES, 'Mode', 'read_aloud'),
            kind: oneOf(input?.kind, KINDS, 'Kind', 'baseline'), created_by_id: user.id, members: { create: ids.map((learner_id) => ({ learner_id })) },
        } });
        await emitAudit({ actor: user, action: 'create', entity: 'BinderScreeningGroup', entity_id: g.id, target_label: `MLCAT group: ${cls.name}, ${ids.length} learners`, route_path: ROUTE }, tx);
        return g;
    });
    // Referral journeys move on: these learners now have a screen scheduled.
    for (const r of await prisma.binderReferral.findMany({ where: { learner_id: { in: ids }, stage: { in: ['teacher_concern', 'awaiting_consent'] } } })) await moveStage(r, 'screen_scheduled', user.id);
    return jsonify({ id: g.id });
}
export async function setGroupStatus(ctx: Ctx, id: string, status: string) {
    const { user, companyId } = await guidance(ctx);
    const g = await prisma.binderScreeningGroup.findFirst({ where: { id, company_id: companyId } });
    if (!g) throw new Error('Group not found');
    const s = oneOf(status, ['scheduled', 'done', 'cancelled'] as const, 'Status');
    await prisma.$transaction(async (tx) => {
        await tx.binderScreeningGroup.update({ where: { id }, data: { status: s } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderScreeningGroup', entity_id: id, target_label: `MLCAT group ${s}`, route_path: ROUTE }, tx);
    });
    return true;
}

/** The MLCAT page (#50): consent and results counts, groups, and who can't be scheduled and why. Names, no results. */
export async function schedule(ctx: Ctx) {
    const { companyId } = await guidance(ctx);
    const learners = await prisma.binderLearner.findMany({ where: { company_id: companyId, deleted_at: null, status: 'active' }, select: { id: true, ...nameSel, date_of_birth: true, grade_label: true } });
    const cur = await currentConsents(learners.map((l) => l.id), 'mlcat');
    const now = new Date();
    const eligible = learners.filter((l) => (ageOn(l.date_of_birth, now) ?? 0) >= MIN_AGE);
    const consented = eligible.filter((l) => consentOn(cur.get(l.id), now));
    const groups = await prisma.binderScreeningGroup.findMany({
        where: { company_id: companyId, scheduled_at: { gte: new Date(+now - 14 * DAY) } }, orderBy: { scheduled_at: 'asc' }, include: { members: true },
    });
    const classes = await prisma.binderClass.findMany({ where: { id: { in: groups.map((g) => g.class_id) } }, select: { id: true, name: true } });
    const [back, toReview] = await Promise.all([
        prisma.binderMlcatResult.count({ where: { company_id: companyId, received_at: { gte: new Date(+now - 90 * DAY) } } }),
        prisma.binderMlcatResult.count({ where: { company_id: companyId, reviewed_at: null } }),
    ]);
    const nameOf = (id: string) => { const l = learners.find((x) => x.id === id); return l ? learnerName(l) : '—'; };
    return jsonify({
        consent: { signed: consented.length, eligible: eligible.length }, results: { back, to_review: toReview },
        groups: groups.map((g) => ({ id: g.id, class_name: classes.find((c) => c.id === g.class_id)?.name ?? '—', class_id: g.class_id, scheduled_at: g.scheduled_at, room: g.room, mode: g.mode, kind: g.kind, status: g.status, learners: g.members.filter((m) => !m.removed_at).map((m) => nameOf(m.learner_id)), removed: g.members.filter((m) => m.removed_at).map((m) => nameOf(m.learner_id)) })),
        not_schedulable: [
            ...eligible.filter((l) => !consentOn(cur.get(l.id), now)).map((l) => ({ name: learnerName(l), grade: l.grade_label, reason: cur.get(l.id)?.status === 'withdrawn' ? 'Consent withdrawn' : cur.get(l.id) ? `No consent · ${cur.get(l.id)!.reminders ? `reminded ${cur.get(l.id)!.reminders}×` : 'request sent'}` : 'No consent' })),
            ...learners.filter((l) => !l.date_of_birth || (ageOn(l.date_of_birth, now) ?? 0) < MIN_AGE).map((l) => ({ name: learnerName(l), grade: l.grade_label, reason: l.date_of_birth ? `Under ${MIN_AGE}: observed only` : 'Birth date missing' })),
        ],
    });
}

// ================= results (#27): the signed intake and the restricted view =================
export type Domains = Record<(typeof DOMAINS)[number], (typeof LEVELS)[number]>;
/** The provisional result payload, checked: anything unexpected is refused, never repaired. */
export function parseResult(b: any) {
    const external_id = typeof b?.external_id === 'string' && /^[\w.-]{1,100}$/.test(b.external_id) ? b.external_id : null;
    const learner_number = typeof b?.learner_number === 'string' && b.learner_number.length <= 100 ? b.learner_number : null;
    const screened_on = typeof b?.screened_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.screened_on) ? new Date(`${b.screened_on}T00:00:00Z`) : null;
    if (!external_id || !learner_number || !screened_on || Number.isNaN(+screened_on)) throw new Error('external_id, learner_number and screened_on (YYYY-MM-DD) are required');
    const domains = {} as Domains;
    for (const d of DOMAINS) {
        if (!LEVELS.includes(b?.domains?.[d])) throw new Error(`domains.${d} must be one of ${LEVELS.join(', ')}`);
        domains[d] = b.domains[d];
    }
    return { external_id, learner_number, screened_on, kind: KINDS.includes(b?.kind) ? b.kind as string : 'baseline', domains, safety_flag: b?.safety_flag === true, psychologist_reviewed: b?.psychologist_reviewed === true };
}
const hmac = (secret: string, ts: string, body: Buffer) => crypto.createHmac('sha256', secret).update(`${ts}.`).update(body).digest('hex');
/** Checks a request's key, IP, time and signature; returns the client or throws a status and message. */
export async function verifyRequest(headers: Record<string, unknown>, ip: string, body: Buffer, now = Date.now()) {
    const keyId = String(headers['x-mlcat-key'] ?? ''), ts = String(headers['x-mlcat-timestamp'] ?? ''), sig = String(headers['x-mlcat-signature'] ?? '');
    const client = keyId ? await prisma.binderMlcatClient.findUnique({ where: { key_id: keyId } }) : null;
    if (!client || client.revoked_at) throw Object.assign(new Error('Unknown key'), { status: 401 });
    const allowed = (client.allowed_ips ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    if (allowed.length && !allowed.includes(ip.replace(/^::ffff:/, ''))) throw Object.assign(new Error('Address not allowed'), { status: 403 });
    if (!/^\d{10,16}$/.test(ts) || Math.abs(now - Number(ts)) > SKEW_MS) throw Object.assign(new Error('Stale or missing timestamp'), { status: 401 });
    const want = Buffer.from(hmac(open(client.secret)!, ts, body)), got = Buffer.from(sig);
    if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) throw Object.assign(new Error('Bad signature'), { status: 401 });
    return client;
}
/** Stores one result. Refused when the learner has no signed MLCAT consent for the screening date. */
export async function ingestResult(client: { id: string; company_id: string }, raw: unknown) {
    const r = parseResult(raw);
    const companyId = client.company_id;
    const dup = await prisma.binderMlcatResult.findUnique({ where: { company_id_external_id: { company_id: companyId, external_id: r.external_id } } });
    if (dup) return { duplicate: true, id: dup.id };
    const learner = await prisma.binderLearner.findFirst({ where: { company_id: companyId, learner_number: r.learner_number, deleted_at: null } });
    if (!learner) throw Object.assign(new Error('Unknown learner_number'), { status: 404 });
    if (!consentOn((await currentConsents([learner.id], 'mlcat')).get(learner.id), r.screened_on)) throw Object.assign(new Error('No signed MLCAT consent for that date'), { status: 409 });
    const { result, flag } = await runWithOrgContext({ companyId, branchId: null, userId: null }, () => prisma.$transaction(async (tx) => {
        const result = await tx.binderMlcatResult.create({ data: { company_id: companyId, learner_id: learner.id, client_id: client.id, external_id: r.external_id, screened_on: r.screened_on, kind: r.kind, domains: seal(JSON.stringify(r.domains))!, safety_flag: r.safety_flag, psychologist_reviewed: r.psychologist_reviewed } });
        let flag = null;
        if (r.safety_flag) {
            const reference = await nextDocumentNumber(tx as any, { docType: 'BINDER_FLAG', prefix: 'F', companyId, tenantId: companyId, padding: 4 });
            flag = await tx.binderFlag.create({ data: { company_id: companyId, learner_id: learner.id, reference, source: 'mlcat', source_id: result.id, ack_due_at: new Date(Date.now() + ACK_MS), checklist: {} } });
        }
        await emitAudit({ actor: null, action: 'create', entity: 'BinderMlcatResult', entity_id: result.id, target_label: `MLCAT result received${r.safety_flag ? ' with a safety flag' : ''} (${learnerName(learner)})`, route_path: ROUTE }, tx);
        await tx.binderMlcatClient.update({ where: { id: client.id }, data: { last_used_at: new Date() } });
        return { result, flag };
    }));
    const to = new Set(await staffWith(companyId, GUIDANCE));
    for (const c of await prisma.binderCareTeamMember.findMany({ where: { learner_id: learner.id, role: 'counselor' }, select: { user_id: true } })) to.add(c.user_id);
    await alert(to, flag ? 'URGENT: an MLCAT safety flag' : 'MLCAT results arrived', flag ? `Safety flag ${flag.reference} needs acknowledging within the hour. Open Records in the Binder.` : 'New screening results are ready to review. Open MLCAT in the Binder.', flag ? '/binder/records' : ROUTE);
    return { duplicate: false, id: result.id, flag: flag?.reference ?? null };
}
export const mlcatLimiter = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}|${String(req.headers['x-mlcat-key'] ?? '').slice(0, 40)}` });
/** POST /mlcat/results with the raw JSON body (the signature covers the exact bytes). */
export async function resultRoute(req: Request, res: Response) {
    try {
        const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
        const client = await verifyRequest(req.headers as Record<string, unknown>, req.ip ?? '', body);
        let json: unknown;
        try { json = JSON.parse(body.toString('utf8')); } catch { throw Object.assign(new Error('Body must be JSON'), { status: 400 }); }
        const out = await ingestResult(client, json);
        res.status(out.duplicate ? 200 : 201).json(out);
    } catch (e: any) {
        res.status(e.status ?? 400).json({ error: e.message });
    }
}

/** What each domain group feeds (#27). Context only for home & safety, which only the counselor sees. */
export const DOMAIN_LINKS: Record<string, string> = { emotional: 'Attitude · the child', behavior: 'Attitude · classroom', social: 'Attitude, Aptitude · peers', home_safety: 'Context only · counselor', learning: 'Academic effort' };
/** A learner's results, for those allowed restricted content. The pattern line is a prompt; nothing changes scores. */
export async function learnerResults(ctx: Ctx, learnerId: string) {
    const a = await restrictedFor(ctx, learnerId);
    const [rows, academic] = await Promise.all([
        prisma.binderMlcatResult.findMany({ where: { learner_id: a.learner.id }, orderBy: { screened_on: 'desc' } }),
        prisma.binderDimensionScore.findFirst({ where: { learner_id: a.learner.id, dimension: 'academic' }, orderBy: { computed_at: 'desc' } }),
    ]);
    const names = await userNames(rows.map((r) => r.reviewed_by_id));
    await emitAudit({ actor: a.user, action: a.via === 'break_glass' ? 'break_glass' : 'view', entity: 'BinderMlcatResult', entity_id: a.learner.id, target_label: `MLCAT results (${learnerName(a.learner)})`, route_path: ROUTE });
    return jsonify({
        learner_name: learnerName(a.learner), links: DOMAIN_LINKS,
        results: rows.map((r) => {
            const domains = JSON.parse(open(r.domains)!) as Domains;
            const up = (d: keyof Domains) => domains[d] !== 'typical';
            return {
                id: r.id, screened_on: r.screened_on, kind: r.kind, domains, safety_flag: r.safety_flag, psychologist_reviewed: r.psychologist_reviewed, received_at: r.received_at,
                reviewed_by: r.reviewed_by_id ? names.get(r.reviewed_by_id) ?? null : null, reviewed_at: r.reviewed_at,
                pattern: academic?.band === 'proficient' && up('emotional') && up('social') ? 'Strong A³ with elevated emotional and social groups: possibly masking. Consider a review for "Resilient but Overlooked".' : null,
            };
        }),
    });
}
export async function reviewResult(ctx: Ctx, id: string) {
    const r = await prisma.binderMlcatResult.findFirst({ where: { id, company_id: companyOf(ctx) } });
    if (!r) throw new Error('Result not found');
    const a = await restrictedFor(ctx, r.learner_id);
    await prisma.$transaction(async (tx) => {
        await tx.binderMlcatResult.update({ where: { id }, data: { reviewed_by_id: a.user.id, reviewed_at: new Date() } });
        await emitAudit({ actor: a.user, action: 'update', entity: 'BinderMlcatResult', entity_id: id, target_label: `Reviewed MLCAT result (${learnerName(a.learner)})`, route_path: ROUTE }, tx);
    });
    return true;
}
/** Results not yet reviewed, by learner name only, for Guidance's list. */
export async function resultsToReview(ctx: Ctx) {
    const { companyId } = await guidance(ctx);
    const rows = await prisma.binderMlcatResult.findMany({ where: { company_id: companyId }, orderBy: { received_at: 'desc' }, take: 100, include: { learner: { select: { id: true, ...nameSel } } } });
    return jsonify(rows.map((r) => ({ id: r.id, learner_id: r.learner.id, learner_name: learnerName(r.learner), screened_on: r.screened_on, kind: r.kind, safety_flag: r.safety_flag, reviewed: !!r.reviewed_at })));
}

// ================= referral journey (#15) =================
async function moveStage(r: { id: string; stage: string; history: unknown }, stage: string, by: string) {
    const history = [...((r.history as any[]) ?? []), { stage, at: new Date().toISOString(), by }];
    await prisma.binderReferral.update({ where: { id: r.id }, data: { stage, stage_since: new Date(), history, closed_at: stage === 'closed' ? new Date() : null } });
}
export async function openReferral(ctx: Ctx, learnerId: string, concernId?: string | null) {
    const { user, companyId } = await guidance(ctx);
    const learner = await prisma.binderLearner.findFirst({ where: { id: learnerId, company_id: companyId, deleted_at: null } });
    if (!learner) throw new Error('Learner not found');
    if (await prisma.binderReferral.findFirst({ where: { learner_id: learner.id, closed_at: null } })) throw new Error('This learner already has an open referral');
    const signed = consentOn((await currentConsents([learner.id], 'mlcat')).get(learner.id), new Date());
    const stage = signed ? 'teacher_concern' : 'awaiting_consent';
    const r = await prisma.$transaction(async (tx) => {
        const r = await tx.binderReferral.create({ data: { company_id: companyId, learner_id: learner.id, stage, history: [{ stage, at: new Date().toISOString(), by: user.id }], concern_id: concernId ?? null, opened_by_id: user.id } });
        await emitAudit({ actor: user, action: 'create', entity: 'BinderReferral', entity_id: r.id, target_label: `MLCAT referral (${learnerName(learner)})`, route_path: ROUTE }, tx);
        return r;
    });
    return jsonify({ id: r.id, stage });
}
export async function setReferralStage(ctx: Ctx, id: string, stage: string) {
    const { user, companyId } = await guidance(ctx);
    const r = await prisma.binderReferral.findFirst({ where: { id, company_id: companyId } });
    if (!r) throw new Error('Referral not found');
    const s = oneOf(stage, REFERRAL_STAGES, 'Stage');
    await moveStage(r, s, user.id);
    await emitAudit({ actor: user, action: 'update', entity: 'BinderReferral', entity_id: id, target_label: `Referral moved to ${s}`, route_path: ROUTE });
    return true;
}
/** The pipeline: each open referral with days in its step, and how many closed this term. */
export async function referrals(ctx: Ctx) {
    const { companyId } = await guidance(ctx);
    const rows = await prisma.binderReferral.findMany({ where: { company_id: companyId, OR: [{ closed_at: null }, { closed_at: { gte: new Date(Date.now() - 90 * DAY) } }] }, include: { learner: { select: { id: true, ...nameSel } } }, orderBy: { stage_since: 'asc' } });
    const consent = await currentConsents(rows.map((r) => r.learner_id), 'mlcat');
    const open_ = rows.filter((r) => !r.closed_at);
    return jsonify({
        stages: REFERRAL_STAGES.filter((s) => s !== 'closed').map((s) => {
            const here = open_.filter((r) => r.stage === s);
            return { stage: s, count: here.length, oldest_days: here.length ? Math.floor((Date.now() - +here[0].stage_since) / DAY) : 0 };
        }),
        closed_this_term: rows.filter((r) => r.closed_at).length,
        rows: open_.map((r) => {
            const c = consent.get(r.learner_id);
            return { id: r.id, learner_id: r.learner.id, learner_name: learnerName(r.learner), stage: r.stage, days: Math.floor((Date.now() - +r.stage_since) / DAY), consent: c ? { status: c.status, signed_at: c.signed_at, via: c.signed_via, fingerprint: c.fingerprint?.slice(0, 8) ?? null } : null };
        }),
    });
}

// ================= MLCAT senders (S4.7) =================
/** Rank 90 with a re-check. The secret is shown once; it is stored sealed. */
export async function createClient(ctx: Ctx, input: any) {
    const user = requireRank(ctx, 90);
    await requireStepUp((ctx as any).sessionId);
    const companyId = companyOf(ctx);
    const key_id = `mlc_${crypto.randomBytes(9).toString('base64url')}`;
    const secret = crypto.randomBytes(32).toString('base64url');
    const ips = text(input?.allowed_ips, 500, 'Allowed addresses');
    if (ips && ips.split(',').some((x) => !/^[\d.:a-fA-F]+$/.test(x.trim()))) throw new Error('Allowed addresses: IPs separated by commas');
    await prisma.$transaction(async (tx) => {
        const c = await tx.binderMlcatClient.create({ data: { company_id: companyId, name: text(input?.name, 100, 'Name', true)!, key_id, secret: seal(secret)!, allowed_ips: ips, created_by_id: user.id } });
        await emitAudit({ actor: user, action: 'create', entity: 'BinderMlcatClient', entity_id: c.id, target_label: `MLCAT sender ${c.name}`, route_path: '/binder/staff' }, tx);
    });
    return { key_id, secret };
}
export async function listClients(ctx: Ctx) {
    requireRank(ctx, 90);
    const rows = await prisma.binderMlcatClient.findMany({ where: { company_id: companyOf(ctx) }, orderBy: { created_at: 'desc' } });
    return jsonify(rows.map(({ secret, company_id, ...c }) => c));
}
export async function revokeClient(ctx: Ctx, id: string) {
    const user = requireRank(ctx, 90);
    await requireStepUp((ctx as any).sessionId);
    const c = await prisma.binderMlcatClient.findFirst({ where: { id, company_id: companyOf(ctx), revoked_at: null } });
    if (!c) throw new Error('Not found');
    await prisma.$transaction(async (tx) => {
        await tx.binderMlcatClient.update({ where: { id }, data: { revoked_at: new Date() } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderMlcatClient', entity_id: id, target_label: `Revoked MLCAT sender ${c.name}`, route_path: '/binder/staff' }, tx);
    });
    return true;
}
