// Families (docs/BINDER-PLAN.md W5; mockup #8, #34, #53, #54, #96, #102). Guardians join the family app only from a
// one-use invite (7 days) sent to their email; the code is stored hashed and never shown to staff, so nobody can accept
// on a family's behalf. A guardian reaches only their own children, with full access, and never while paused. A pause
// is the safeguarding lead's decision; its reason is sealed and shown to the lead only.
// Ported from the therapy app's family module (invites, accepting them, the guardian's reach).
import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../../db.js';
import { config } from '@tracker/platform/config/index.js';
import { resolveDriver, type EmailDriver } from '@tracker/platform/core/providers/registry.js';
import { emitAudit, type AuditInput } from '@tracker/platform/core/audit/emit.js';
import { sendNotification } from '@tracker/platform/lib/notification.js';
import { issueUploadTicket } from '@tracker/platform/lib/private-files.js';
import { familyAppOff } from '@tracker/platform/core/org/page-guard.js';
import { runWithOrgContext } from '@tracker/platform/core/org/context.js';
import { assertPasswordAllowed } from '@tracker/platform/core/auth/security.js';
import { askOwner } from '@tracker/platform/core/requests/index.js';
import { copyJoined, type Joined } from '@tracker/platform/core/org/membership.js';
import { seal, open } from '@tracker/platform/lib/sealed.js';
import { jsonify, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, learnerName, oneOf, rankOf, requireLearner, shownNames, shownPhotos, text, userNames } from './service.js';
import { rolesOf } from './safeguarding.js';
import { DIMENSIONS } from './progress.js';

const RELATIONSHIPS = ['mother', 'father', 'guardian', 'grandparent', 'other'] as const;
const ACCESS = ['full', 'contact'] as const;
const LANGS = ['en', 'fil'] as const;
const INVITE_DAYS = 7;
const DAY = 864e5;
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const firstName = (s: { first_name: string; preferred_name?: string | null }) => s.preferred_name || s.first_name;
/** Audit rows carry the learner's company even when the request (a guardian's, or public) has none of its own. */
export const auditIn = (companyId: string, input: AuditInput) => runWithOrgContext({ companyId, branchId: null, userId: input.actor?.id ?? null }, () => emitAudit(input));
export async function mail(to: string, subject: string, html: string) {
    const mailer = await resolveDriver<EmailDriver>('email');
    await mailer.send({ to, subject: subject.slice(0, 200), html });
}
/** The Guardian role in the family app and its Family tier (prisma/seed.ts). */
// Admin's roles: the role-to-permission links aren't copied here, so admin answers (or says the family app isn't set up).
export const guardianRole = () => askOwner<{ role_id: string; group_id: string; permission_id: string }>('admin', 'family.guardianRole', {});
const isLead = async (companyId: string, userId: string) => (await rolesOf(companyId, userId)).some((r) => r === 'safeguarding_lead' || r === 'backup_lead');

// ================= guardians & access (#102), staff side =================
/** A learner's guardians, for anyone who can see the learner. Why a guardian is paused is for the lead only. */
export async function listGuardians(ctx: Ctx, learnerId: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const lead = await isLead(companyId, user.id);
    // The lead manages guardians school-wide (they pause any of them), so they need the list without teaching the child.
    const learner = lead ? await prisma.binderLearner.findFirst({ where: { id: learnerId, company_id: companyId, deleted_at: null } }) : (await requireLearner(ctx, learnerId)).learner;
    if (!learner) throw new Error('Learner not found');
    const rows = await prisma.binderGuardian.findMany({ where: { learner_id: learner.id }, include: { invites: { where: { used_at: null, expires_at: { gt: new Date() } }, select: { id: true } } }, orderBy: { created_at: 'asc' } });
    const names = await userNames(rows.map((g) => g.paused_by_id));
    return jsonify({
        lead, can_edit: lead || rankOf(user) >= 80,
        guardians: rows.map(({ invites, pause_reason, company_id, ...g }) => ({ ...g, has_app: !!g.user_id, invited: invites.length > 0, paused_by: g.paused_by_id ? names.get(g.paused_by_id) ?? null : null, pause_reason: lead ? open(pause_reason) : undefined })),
    });
}
/** The school office (rank 80) or the safeguarding lead adds and edits guardians. */
export async function saveGuardian(ctx: Ctx, learnerId: string, id: string | null | undefined, input: any) {
    const { user, companyId, learner } = await requireLearner(ctx, learnerId);
    if (rankOf(user) < 80 && !(await isLead(companyId, user.id))) throw new Error('The school office or the safeguarding lead manages guardians');
    if (id && !(await prisma.binderGuardian.findFirst({ where: { id, learner_id: learner.id } }))) throw new Error('Guardian not found');
    const email = text(input?.email, 200, 'Email');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('That email address is not valid');
    const data = {
        name: text(input?.name, 150, 'Name', true)!, relationship: oneOf(input?.relationship, RELATIONSHIPS, 'Relationship'), email: email?.toLowerCase() ?? null,
        phone: text(input?.phone, 40, 'Phone'), access: oneOf(input?.access, ACCESS, 'Access', 'full'), can_pick_up: input?.can_pick_up !== false, language: oneOf(input?.language, LANGS, 'Language', 'en'),
    };
    await prisma.$transaction(async (tx) => {
        const g = id ? await tx.binderGuardian.update({ where: { id }, data }) : await tx.binderGuardian.create({ data: { ...data, company_id: companyId, learner_id: learner.id, created_by_id: user.id } });
        await emitAudit({ actor: user, action: id ? 'update' : 'create', entity: 'BinderGuardian', entity_id: g.id, target_label: `${data.name}, ${data.relationship} of ${learnerName(learner)}`, route_path: `/binder/learners/${learner.id}?tab=family` }, tx);
    });
    return listGuardians(ctx, learnerId);
}
/** The safeguarding lead pauses (or restores) one guardian's access, with a sealed reason and a review date. */
export async function pauseGuardian(ctx: Ctx, guardianId: string, input: any) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    if (!(await isLead(companyId, user.id))) throw new Error("Only the safeguarding lead can pause a guardian's access");
    const g = await prisma.binderGuardian.findFirst({ where: { id: guardianId, company_id: companyId }, include: { learner: true } });
    if (!g) throw new Error('Guardian not found');
    const pause = input?.pause !== false;
    await prisma.$transaction(async (tx) => {
        await tx.binderGuardian.update({ where: { id: g.id }, data: pause
            ? { paused_at: new Date(), paused_by_id: user.id, pause_reason: seal(text(input?.reason, 2000, 'Reason', true)), pause_review_on: input?.review_on ? new Date(`${String(input.review_on).slice(0, 10)}T00:00:00Z`) : new Date(Date.now() + 30 * DAY) }
            : { paused_at: null, paused_by_id: null, pause_reason: null, pause_review_on: null } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderGuardian', entity_id: g.id, target_label: `${pause ? 'Paused' : 'Restored'} family access: ${g.name} (${learnerName(g.learner)})`, route_path: `/binder/learners/${g.learner_id}?tab=family` }, tx);
    });
    return true;
}

// ================= invites (#96) and accepting them (#34) =================
/** Emails a one-use link (7 days). Earlier unused links stop working. The code never reaches staff. */
export async function inviteGuardian(ctx: Ctx, guardianId: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const g = await prisma.binderGuardian.findFirst({ where: { id: guardianId, company_id: companyId }, include: { learner: true } });
    if (!g) throw new Error('Guardian not found');
    await requireLearner(ctx, g.learner_id);
    if (!g.email) throw new Error("Add the guardian's email first");
    if (g.access !== 'full') throw new Error('This guardian has contact access only, without the family app');
    if (g.paused_at) throw new Error("This guardian's access is paused");
    if (g.user_id) throw new Error('This guardian already uses the family app');
    await guardianRole();
    const site = config.corsOrigin[0];
    if (!site) throw new Error('CORS_ORIGIN is not set, so emailed links have no address');
    const code = crypto.randomBytes(24).toString('base64url');
    const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { name: true } });
    const inviter = (await shownNames([user.id])).get(user.id) ?? 'The school';
    const inv = await prisma.$transaction(async (tx) => {
        await tx.binderGuardianInvite.updateMany({ where: { guardian_id: g.id, used_at: null }, data: { expires_at: new Date() } });
        const inv = await tx.binderGuardianInvite.create({ data: { company_id: companyId, guardian_id: g.id, code_hash: sha256(code), email: g.email!, expires_at: new Date(Date.now() + INVITE_DAYS * DAY), invited_by_id: user.id } });
        await emitAudit({ actor: user, action: 'create', entity: 'BinderGuardianInvite', entity_id: inv.id, target_label: `Invited ${g.name} (${learnerName(g.learner)})`, route_path: `/binder/learners/${g.learner_id}?tab=family` }, tx);
        return inv;
    });
    try {
        // The email names only the child's first name and the inviter (#96): it could be forwarded.
        await mail(g.email, `You're invited to follow ${firstName(g.learner)}'s learning`, `<p>Hello,</p>
            <p>${esc(inviter)} at <b>${esc(company.name)}</b> invited you to see ${esc(firstName(g.learner))}'s learning: stories from class, reports and forms.</p>
            <p><a href="${esc(`${site}/family-invite?code=${code}`)}">Accept invite</a></p>
            <p>This link works once and expires in ${INVITE_DAYS} days. If you weren't expecting this, you can ignore it.</p>
            <p style="color:#666">We will never ask for your password by email.</p>`);
    } catch (e: any) {
        await prisma.binderGuardianInvite.update({ where: { id: inv.id }, data: { expires_at: new Date() } });
        throw new Error(`Could not send the invitation email: ${e.message}`);
    }
    return true;
}
async function openInvite(code: string) {
    const inv = await prisma.binderGuardianInvite.findUnique({ where: { code_hash: sha256(String(code ?? '')) }, include: { guardian: { include: { learner: { select: { first_name: true, preferred_name: true } } } } } });
    if (!inv || inv.used_at || inv.expires_at <= new Date() || inv.guardian.paused_at) throw new Error('This invitation has expired or was already used. Ask the school for a new one.');
    return inv;
}
/** Public: what an invite is for. Only the child's first name: the link might be forwarded. */
export async function invitePreview(code: string) {
    const inv = await openInvite(code);
    const [company, account, inviter] = await Promise.all([
        prisma.company.findUnique({ where: { id: inv.company_id }, select: { name: true } }),
        prisma.user.findUnique({ where: { email: inv.email }, select: { id: true } }),
        shownNames([inv.invited_by_id]),
    ]);
    return { company_name: company?.name ?? '', child_first_name: firstName(inv.guardian.learner), invited_by: inviter.get(inv.invited_by_id) ?? null, email: inv.email, has_account: !!account, expires_at: inv.expires_at };
}
/**
 * Public: accepts an invite. The code went only to the guardian's inbox, so it proves the email: a new account is made
 * (password checked like every other) or an existing one linked, with the Guardian role in the family app and a
 * guardian membership of the school. Next step for the family: the privacy notice (#28).
 */
export async function acceptInvite(code: string, input: { password?: string | null; first_name?: string | null; last_name?: string | null; agree?: boolean | null }) {
    if (input.agree !== true) throw new Error('Agree to the terms to continue');
    const inv = await openInvite(code);
    const role = await guardianRole();
    const existing = await prisma.user.findUnique({ where: { email: inv.email } });
    let fresh: { password: string; first_name: string; last_name: string } | null = null;
    if (!existing) {
        const password = String(input.password ?? '');
        await assertPasswordAllowed(password);
        fresh = { password: await bcrypt.hash(password, 10), first_name: text(input.first_name, 100, 'First name', true)!, last_name: text(input.last_name, 100, 'Last name', true)! };
    }
    const taken = () => new Error('This guardian is already linked to another account. Ask the school for help.');
    if (inv.guardian.user_id && inv.guardian.user_id !== existing?.id) throw taken();
    // Claimed first so the link works once; the account and the Guardian role are admin's (their other apps stay as they
    // are; the family app waits in the app switcher), and a failure there frees the link.
    const { count } = await prisma.binderGuardianInvite.updateMany({ where: { id: inv.id, used_at: null }, data: { used_at: new Date() } });
    if (!count) throw new Error('This invitation has expired or was already used. Ask the school for a new one.');
    let joined: Joined & { created: boolean };
    try {
        joined = await askOwner('admin', 'account.join', { email: inv.email, fresh, company_id: inv.company_id, group_id: role.group_id, role_id: role.role_id, permission_id: role.permission_id, branch_ids: [] });
    } catch (e) {
        await prisma.binderGuardianInvite.update({ where: { id: inv.id }, data: { used_at: null } });
        throw e;
    }
    await copyJoined(joined, role.group_id);
    const userId = joined.user_id;
    const { count: linked } = await prisma.binderGuardian.updateMany({ where: { id: inv.guardian_id, user_id: null }, data: { user_id: userId } });
    if (!linked && (await prisma.binderGuardian.findUnique({ where: { id: inv.guardian_id }, select: { user_id: true } }))?.user_id !== userId) throw taken();
    await auditIn(inv.company_id, { actor: { id: userId }, action: 'create', entity: 'BinderGuardian', entity_id: inv.guardian_id, target_label: `${inv.guardian.name} joined the family app`, route_path: `/binder/learners/${inv.guardian.learner_id}?tab=family` });
    return { created: joined.created, email: inv.email };
}

// ================= what a guardian reaches =================
/** A guardian's link to one learner: theirs, full access, not paused, the learner not removed. Fails like a missing child. */
export async function guardianOf(ctx: Ctx, learnerId: string) {
    const user = requireUser(ctx);
    const link = await prisma.binderGuardian.findFirst({ where: { user_id: user.id, learner_id: learnerId, access: 'full', paused_at: null, learner: { deleted_at: null } }, include: { learner: true } });
    if (!link) throw new Error('Not found');
    return { user, link, learner: link.learner, companyId: link.company_id };
}
const DAYS_AGO = (n: number) => new Date(Date.now() - n * DAY);

/**
 * #36 A staff member who is also a parent switches between the staff app and the family app. Nothing is granted here
 * (the page guard lets a live guardian link open the family pages); the switch is only logged.
 */
export async function switchRole(ctx: Ctx, to: string) {
    const user = requireUser(ctx);
    const t = oneOf(to, ['staff', 'family'] as const, 'Role');
    if (t === 'family' && (await familyAppOff())) throw new Error('The family app is switched off for this school. An administrator can turn it on in Settings → Apps in use.');
    if (t === 'family' && !(await prisma.binderGuardian.count({ where: { user_id: user.id, access: 'full', paused_at: null, learner: { deleted_at: null } } }))) throw new Error('This account has no children linked to it.');
    await emitAudit({ actor: user, action: 'open', entity: 'User', entity_id: user.id, target_label: t === 'family' ? 'Switched to the family app' : 'Switched to the staff app', route_path: t === 'family' ? '/family' : '/binder' });
    return true;
}

/** Family home (#53): each child as a card, what's waiting for the parent, and the latest updates. Their own children only. */
export async function familyHome(ctx: Ctx) {
    const user = requireUser(ctx);
    const links = await prisma.binderGuardian.findMany({ where: { user_id: user.id, learner: { deleted_at: null } }, include: { learner: { include: { class_memberships: { include: { class: { include: { staff: { select: { user_id: true } } } } } } } } }, orderBy: { created_at: 'asc' } });
    const live = links.filter((l) => l.access === 'full' && !l.paused_at);
    const ids = live.map((l) => l.learner_id);
    const [consents, stories, slots] = await Promise.all([
        prisma.binderConsent.findMany({ where: { learner_id: { in: ids } }, orderBy: { created_at: 'desc' } }),
        prisma.binderEvidence.findMany({ where: { learner_id: { in: ids }, shared_at: { not: null }, deleted_at: null }, orderBy: { shared_at: 'desc' }, take: 10, select: { id: true, learner_id: true, title: true, shared_at: true } }),
        prisma.binderConferenceSlot.findMany({ where: { guardian_user: user.id, starts_at: { gte: new Date() } }, orderBy: { starts_at: 'asc' } }),
    ]);
    const teacherIds = live.flatMap((l) => l.learner.class_memberships.flatMap((m) => m.class.staff.map((s) => s.user_id)));
    const [names, photos] = await Promise.all([shownNames(teacherIds), shownPhotos(teacherIds, user.id)]);
    const current = new Map<string, (typeof consents)[number]>();
    for (const c of consents) if (!current.has(`${c.learner_id}|${c.type}`)) current.set(`${c.learner_id}|${c.type}`, c);
    const waiting = [...current.values()].filter((c) => c.status === 'sent');
    const first = (id: string) => firstName(live.find((l) => l.learner_id === id)!.learner);
    return jsonify({
        paused: links.some((l) => l.paused_at),
        children: live.map((l) => {
            const cls = l.learner.class_memberships.find((m) => m.class.is_active)?.class;
            return {
                learner_id: l.learner_id, first_name: firstName(l.learner), grade: l.learner.grade_label, class_name: cls?.name ?? null,
                teacher: cls?.staff[0] ? names.get(cls.staff[0].user_id) ?? null : null, relationship: l.relationship,
                teacher_photo: cls?.staff[0] ? photos.get(cls.staff[0].user_id) ?? null : null,
                new_items: stories.filter((s) => s.learner_id === l.learner_id && s.shared_at! > DAYS_AGO(7)).length,
                needs_privacy_notice: !current.get(`${l.learner_id}|privacy`) || current.get(`${l.learner_id}|privacy`)!.status !== 'signed',
            };
        }),
        needs_you: waiting.map((c) => ({ kind: 'consent', consent_id: c.id, type: c.type, learner_id: c.learner_id, first_name: first(c.learner_id), sent_at: c.sent_at })),
        latest: stories.map((s) => ({ id: s.id, learner_id: s.learner_id, first_name: first(s.learner_id), title: s.title, at: s.shared_at })),
        conferences: slots.map((s) => ({ id: s.id, learner_id: s.learner_id, starts_at: s.starts_at, mode: s.mode })),
    });
}

/** The staff of a learner's classes, each once: who hears about moments from home. */
const teachersOf = async (learnerId: string) => [...new Set((await prisma.binderClassStaff.findMany({ where: { class: { learners: { some: { learner_id: learnerId } } } }, select: { user_id: true } })).map((s) => s.user_id))];

/**
 * #8 "Share a moment from home": a guardian sends a photo of their own child to the child's portfolio. It arrives as a
 * draft marked from home, through the same private upload (encrypted, scanned, typed by its bytes); the child's teachers
 * are told and decide whether it joins the portfolio. Photos only.
 */
export async function startFamilyMomentUpload(ctx: Ctx, input: any) {
    const { user, learner, companyId } = await guardianOf(ctx, String(input?.learner_id ?? ''));
    const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
    const term = await prisma.binderTerm.findFirst({ where: { company_id: companyId, starts_on: { lte: today }, ends_on: { gte: today } } });
    const file_name = text(input.file_name, 255, 'File name', true)!.replace(/[\\/\0]/g, '_');
    const note = text(input.note, 1000, 'What happened');
    const title = text(input.title, 200, 'Title') ?? 'A moment from home';
    const teachers = await teachersOf(learner.id);
    return issueUploadTicket({
        folder: `binder/${companyId}/${learner.id}`, size: Number(input.size), file_name, declared: String(input.mime_type ?? ''),
        accept: (mime) => mime.startsWith('image/'), reject_message: 'Send a photo.',
        onStored: (f) => runWithOrgContext({ companyId, branchId: null, userId: user.id }, async () => {
            const e = await prisma.$transaction(async (tx) => {
                const e = await tx.binderEvidence.create({ data: {
                    id: f.id, company_id: companyId, learner_id: learner.id, term_id: term?.id ?? null, theme: term?.theme ?? null, title, description: note, from_home: true,
                    file_name, mime_type: f.mime_type, size: f.size, sha256: f.sha256, storage_key: f.storage_key, scan_status: f.scan_status, created_by_id: user.id,
                } });
                await emitAudit({ actor: user, action: 'create', entity: 'BinderEvidence', entity_id: e.id, target_label: `From home: ${title} (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}?tab=portfolio` }, tx);
                return e;
            });
            for (const id of teachers) await sendNotification({ scope: 'self', target_user_id: id, type: 'info', title: 'A moment from home', message: `${firstName(learner)}'s family shared a photo. Review it in their portfolio.`, url: `/binder/learners/${learner.id}?tab=portfolio` }).catch(() => {});
            return { id: e.id, mime_type: e.mime_type, scan_status: e.scan_status };
        }),
    });
}

/**
 * A guardian takes back a moment they sent, even one the teacher added to the portfolio: it's their photo. Like any
 * removal the record stays (deleted_at) for the audit trail and the file is no longer served.
 */
export async function removeFamilyMoment(ctx: Ctx, id: string) {
    const user = requireUser(ctx);
    const e = await prisma.binderEvidence.findFirst({ where: { id: String(id), from_home: true, created_by_id: user.id, deleted_at: null } });
    if (!e) throw new Error('Not found');
    const { learner, companyId } = await guardianOf(ctx, e.learner_id);
    await runWithOrgContext({ companyId, branchId: null, userId: user.id }, () => prisma.$transaction(async (tx) => {
        await tx.binderEvidence.update({ where: { id: e.id }, data: { deleted_at: new Date() } });
        await emitAudit({ actor: user, action: 'delete', entity: 'BinderEvidence', entity_id: e.id, target_label: `From home, removed by the family: ${e.title} (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}?tab=portfolio` }, tx);
    }));
    // The teachers are told, so a photo they reviewed (or approved) doesn't just vanish from the portfolio.
    const where = e.status === 'approved' ? 'It has left their portfolio.' : 'It is no longer waiting for your review.';
    for (const id of await teachersOf(learner.id)) await sendNotification({ scope: 'self', target_user_id: id, type: 'info', title: 'A moment from home was removed', message: `${firstName(learner)}'s family removed a photo they shared. ${where}`, url: `/binder/learners/${learner.id}?tab=portfolio` }).catch(() => {});
    return true;
}

/**
 * #37 A family replies to a story shared with them. Only on their own child's shared, not-removed pieces; the child's
 * teachers are told (in the app: the push itself says only "open the app").
 */
export async function replyToStory(ctx: Ctx, evidenceId: string, body: string) {
    const e = await prisma.binderEvidence.findFirst({ where: { id: String(evidenceId), shared_at: { not: null }, deleted_at: null } });
    if (!e) throw new Error('Not found');
    const { user, learner, companyId } = await guardianOf(ctx, e.learner_id);
    const text_ = text(body, 1000, 'Reply', true)!;
    const reply = await runWithOrgContext({ companyId, branchId: null, userId: user.id }, () => prisma.$transaction(async (tx) => {
        const r = await tx.binderStoryReply.create({ data: { company_id: companyId, evidence_id: e.id, learner_id: learner.id, author_id: user.id, body: text_ } });
        await emitAudit({ actor: user, action: 'create', entity: 'BinderStoryReply', entity_id: r.id, target_label: `Family reply on ${e.title} (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}?tab=portfolio` }, tx);
        return r;
    }));
    const who = (await userNames([user.id])).get(user.id) ?? 'A family';
    for (const id of await teachersOf(learner.id)) await sendNotification({ scope: 'self', target_user_id: id, type: 'info', title: `${who} replied to "${e.title}"`, message: `A reply about ${firstName(learner)}'s portfolio piece. Open it in their portfolio.`, url: `/binder/learners/${learner.id}?tab=portfolio` }).catch(() => {});
    return jsonify({ id: reply.id, body: reply.body, at: reply.created_at, by: who, mine: true });
}

/** A child's week (#8): stories first (shared portfolio pieces), then this quarter's A3 in words, then anything to sign. */
export async function familyWeek(ctx: Ctx, learnerId: string) {
    const { user, learner, companyId } = await guardianOf(ctx, learnerId);
    const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
    const [stories, term, scores, consents, moments] = await Promise.all([
        prisma.binderEvidence.findMany({ where: { learner_id: learner.id, shared_at: { not: null }, deleted_at: null }, orderBy: { shared_at: 'desc' }, take: 12, include: { replies: { orderBy: { created_at: 'asc' }, take: 20 } } }),
        prisma.binderTerm.findFirst({ where: { company_id: companyId, locked_at: { not: null } }, orderBy: { ends_on: 'desc' } }),
        prisma.binderDimensionScore.findMany({ where: { learner_id: learner.id }, include: { term: true }, orderBy: { computed_at: 'desc' } }),
        prisma.binderConsent.findMany({ where: { learner_id: learner.id }, orderBy: { created_at: 'desc' } }),
        // The moments this guardian sent from home (#8), their own only: another guardian's stay theirs.
        prisma.binderEvidence.findMany({ where: { learner_id: learner.id, from_home: true, created_by_id: user.id, deleted_at: null }, orderBy: { created_at: 'desc' }, take: 20 }),
    ]);
    // Families see bands from closed quarters only: an open quarter's numbers still move.
    const closed = scores.filter((s) => s.term.locked_at);
    const lastTerm = closed[0]?.term_id;
    const bands = lastTerm ? Object.fromEntries(DIMENSIONS.map((d) => [d, closed.find((s) => s.term_id === lastTerm && s.dimension === d)?.band ?? null])) : null;
    const current = new Map<string, (typeof consents)[number]>();
    for (const c of consents) if (!current.has(c.type)) current.set(c.type, c);
    await auditIn(companyId, { actor: { id: user.id }, action: 'view', entity: 'BinderLearner', entity_id: learner.id, target_label: `Family view (${learnerName(learner)})`, route_path: '/family' });
    const { signedQuery } = await import('@tracker/platform/lib/private-files.js');
    const replyNames = await userNames(stories.flatMap((e) => e.replies.map((r) => r.author_id)));
    return jsonify({
        first_name: firstName(learner), grade: learner.grade_label, level: learner.level_code,
        to_sign: [...current.values()].filter((c) => c.status === 'sent').map((c) => ({ consent_id: c.id, type: c.type, sent_at: c.sent_at })),
        stories: stories.map((e) => ({ id: e.id, title: e.title, description: e.description, subject: e.subject, theme: e.theme, mime_type: e.mime_type, at: e.shared_at, ask: e.ask_at_home,
            replies: e.replies.map((r) => ({ id: r.id, body: r.body, at: r.created_at, by: replyNames.get(r.author_id) ?? 'Family', mine: r.author_id === user.id })), url: `/binder-files/${e.id}?${signedQuery('binder', e.id, user.id)}` })),
        moments: moments.map((e) => ({ id: e.id, title: e.title, note: e.description, status: e.status, at: e.created_at, mime_type: e.mime_type, url: `/binder-files/${e.id}?${signedQuery('binder', e.id, user.id)}` })),
        quarter: bands && closed[0] ? { label: `${closed[0].term.school_year} Q${closed[0].term.quarter}`, bands } : null,
        today: today.toISOString().slice(0, 10), last_closed_term: term ? `${term.school_year} Q${term.quarter}` : null,
    });
}

/** The family calendar (#54): conferences, screenings (only with consent), consent requests, and quarter dates. */
export async function familyCalendar(ctx: Ctx) {
    return jsonify(await calendarItems(requireUser(ctx).id));
}
/** The family calendar's items for one guardian: the last week and the next 60 days. Shared by the app and the .ics feed. */
async function calendarItems(userId: string) {
    const user = { id: userId };
    const links = await prisma.binderGuardian.findMany({ where: { user_id: user.id, access: 'full', paused_at: null, learner: { deleted_at: null } }, include: { learner: true } });
    const ids = links.map((l) => l.learner_id);
    const from = DAYS_AGO(7), to = new Date(Date.now() + 60 * DAY);
    const companyIds = [...new Set(links.map((l) => l.company_id))];
    const [slots, groups, consents, terms] = await Promise.all([
        prisma.binderConferenceSlot.findMany({ where: { guardian_user: user.id, starts_at: { gte: from, lte: to } } }),
        prisma.binderScreeningGroup.findMany({ where: { status: 'scheduled', scheduled_at: { gte: from, lte: to }, members: { some: { learner_id: { in: ids }, removed_at: null } } }, include: { members: true } }),
        prisma.binderConsent.findMany({ where: { learner_id: { in: ids }, status: 'sent' } }),
        prisma.binderTerm.findMany({ where: { company_id: { in: companyIds }, OR: [{ starts_on: { gte: from, lte: to } }, { ends_on: { gte: from, lte: to } }] } }),
    ]);
    const nameOf = (id: string | null) => { const l = links.find((x) => x.learner_id === id); return l ? firstName(l.learner) : ''; };
    const teacherNames = await shownNames(slots.map((s) => s.teacher_id));
    const items = [
        ...slots.map((s) => ({ at: s.starts_at, kind: 'conference', title: 'Parent–teacher conference', who: nameOf(s.learner_id), detail: `${teacherNames.get(s.teacher_id) ?? ''}${s.room ? ` · ${s.room}` : ''} · ${s.mode?.replace('_', ' ')}` })),
        ...groups.flatMap((g) => g.members.filter((m) => !m.removed_at && ids.includes(m.learner_id)).map((m) => ({ at: g.scheduled_at, kind: 'checkin', title: 'Wellbeing check-in (MLCAT)', who: nameOf(m.learner_id), detail: 'In a small group with the guidance counselor' }))),
        ...consents.map((c) => ({ at: new Date(+c.sent_at + 7 * DAY), kind: 'deadline', title: `Form to sign: ${c.type === 'mlcat' ? 'MLCAT consent' : `${c.type} consent`}`, who: nameOf(c.learner_id), detail: 'Open Forms to read and sign' })),
        ...terms.flatMap((t) => [{ at: t.starts_on, kind: 'school', title: `Quarter ${t.quarter} begins${t.theme ? ` · ${t.theme}` : ''}`, who: '', detail: t.school_year }, { at: t.ends_on, kind: 'school', title: `Quarter ${t.quarter} ends`, who: '', detail: t.school_year }]),
    ].filter((x) => +x.at >= +from && +x.at <= +to).sort((a, b) => +a.at - +b.at);
    return items;
}

// ================= #54 "Add to my calendar": a private .ics feed =================
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsTime = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsDay = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');
/** Long lines folded at 75 octets (RFC 5545), counting bytes so Filipino text with accents folds right. */
function fold(line: string) {
    const out: string[] = [];
    let cur = '', len = 0;
    for (const ch of line) {
        const n = Buffer.byteLength(ch);
        if (len + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; len = 0; }
        cur += ch; len += n;
    }
    out.push(cur);
    return out.join('\r\n ');
}
/**
 * The feed's calendar. Conferences keep their time; deadlines and quarter dates are all-day. Phone calendars often sync to
 * outside services, so wellbeing screenings appear only as "Check-in at school", never by name.
 */
export function toIcs(items: { at: Date; kind: string; title: string; who: string; detail: string }[], now = new Date()) {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Education Binder//Family calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:School (Education Binder)', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
    for (const x of items) {
        const at = new Date(x.at);
        const timed = x.kind === 'conference' || x.kind === 'checkin';
        const title = x.kind === 'checkin' ? 'Check-in at school' : x.title;
        const detail = x.kind === 'checkin' ? 'Open the family app for details.' : x.detail;
        const uid = crypto.createHash('sha256').update(`${x.kind}|${title}|${x.who}|${+at}`).digest('hex').slice(0, 32);
        lines.push('BEGIN:VEVENT', `UID:${uid}@education-binder`, `DTSTAMP:${icsTime(now)}`,
            ...(timed ? [`DTSTART:${icsTime(at)}`, `DTEND:${icsTime(new Date(+at + 30 * 60_000))}`] : [`DTSTART;VALUE=DATE:${icsDay(at)}`]),
            fold(`SUMMARY:${icsText(x.who ? `${title} · ${x.who}` : title)}`), ...(detail ? [fold(`DESCRIPTION:${icsText(detail)}`)] : []), 'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
}
/** The guardian's link: the same one each time, or (renew) a new one that stops the old link working. */
export async function calendarLink(ctx: Ctx, renew = false) {
    const user = requireUser(ctx);
    if (!(await prisma.binderGuardian.count({ where: { user_id: user.id, access: 'full', paused_at: null } }))) throw new Error('Not found');
    const had = await prisma.binderCalendarFeed.findUnique({ where: { user_id: user.id } });
    let token = had && !renew ? open(had.token_sealed) : null;
    if (!token) {
        token = crypto.randomBytes(32).toString('base64url');
        const data = { token_hash: sha256(token), token_sealed: seal(token)!, created_at: new Date() };
        await prisma.binderCalendarFeed.upsert({ where: { user_id: user.id }, update: data, create: { user_id: user.id, ...data } });
        await emitAudit({ actor: user, action: had ? 'update' : 'create', entity: 'BinderCalendarFeed', entity_id: user.id, target_label: had ? 'New family calendar link (the old one stopped working)' : 'Family calendar link made', route_path: '/family/calendar' });
    }
    return { path: `/binder-calendar/${token}.ics` };
}
/** GET /binder-calendar/:token.ics: the link is the credential. A paused or removed guardian gets an empty calendar. */
export async function calendarFeedRoute(req: Request, res: Response) {
    const token = String(req.params.token ?? '').replace(/\.ics$/, '');
    const feed = token.length >= 32 ? await prisma.binderCalendarFeed.findUnique({ where: { token_hash: sha256(token) } }) : null;
    if (!feed) { res.status(404).type('text/plain').send('This calendar link no longer works. Make a new one in the family app.'); return; }
    res.type('text/calendar; charset=utf-8').set('Cache-Control', 'private, max-age=900').send(toIcs(await calendarItems(feed.user_id)));
}

/** Staff share an approved portfolio piece with the family (photos and voice need the family's photos consent). */
export async function shareEvidence(ctx: Ctx, evidenceId: string, share: boolean, ask?: string | null) {
    const e = await prisma.binderEvidence.findFirst({ where: { id: evidenceId, company_id: companyOf(ctx), deleted_at: null } });
    if (!e) throw new Error('Evidence not found');
    const { learnerFor } = await import('./progress.js');
    const { user, learner } = await learnerFor(ctx, e.learner_id, true);
    if (share) {
        if (e.status !== 'approved') throw new Error('Approve it first');
        if (/^(image|audio|video)\//.test(e.mime_type)) {
            const c = await prisma.binderConsent.findFirst({ where: { learner_id: e.learner_id, type: 'photos' }, orderBy: { created_at: 'desc' } });
            if (c?.status !== 'signed') throw new Error("The family hasn't agreed to photos and voice in the portfolio");
        }
    }
    await prisma.$transaction(async (tx) => {
        // #8 "Ask Lia": an optional question for the family to ask at home, set when it's shared.
        await tx.binderEvidence.update({ where: { id: e.id }, data: { shared_at: share ? new Date() : null, ...(share && ask !== undefined ? { ask_at_home: text(ask, 200, 'Question for home') } : {}) } });
        await emitAudit({ actor: user, action: share ? 'share' : 'update', entity: 'BinderEvidence', entity_id: e.id, target_label: `${share ? 'Shared with' : 'Unshared from'} the family: ${e.title} (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}?tab=portfolio` }, tx);
    });
    return true;
}
