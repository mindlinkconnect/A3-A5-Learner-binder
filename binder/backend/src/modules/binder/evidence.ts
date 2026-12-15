// The portfolio (docs/BINDER-PLAN.md W2, mockup #7, #45): evidence of learning captured as the teacher works, a photo,
// a voice note, a video or a scanned main-lesson book, tagged to a subject, an A3 criterion and the quarter's theme.
// Files go through the private store (src/lib/private-files.ts): encrypted at rest, scanned, typed by their bytes, and
// opened only through a link that expires. A learner's teachers capture and approve; their care team can look; rank
// opens nothing.
import type { Request, Response } from 'express';
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { runWithOrgContext } from '@tracker/platform/core/org/context.js';
import { issueUploadTicket, linkValid, signedQuery, streamFile } from '@tracker/platform/lib/private-files.js';
import { jsonify, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { activeOn, companyOf, learnerName, nameSel, oneOf, text, userNames } from './service.js';
import { DIMENSIONS, learnerFor, rulesOf } from './progress.js';

const SCOPE = 'binder';
const STATUSES = ['draft', 'approved'] as const;
const ACCEPT = (mime: string) => /^(image|audio|video)\//.test(mime) || mime === 'application/pdf';

/** "dimension:criterion" must name a criterion of the rules in use. */
async function checkCriterion(companyId: string, v: unknown) {
    if (v == null || v === '') return null;
    const [dim, ...rest] = String(v).split(':');
    const { rules } = await rulesOf(companyId);
    if (!DIMENSIONS.includes(dim as any) || !rules.criteria[dim as (typeof DIMENSIONS)[number]].includes(rest.join(':'))) throw new Error("That criterion isn't in the scoring rules");
    return String(v);
}
const link = (id: string, userId: string) => `/binder-files/${id}?${signedQuery(SCOPE, id, userId)}`;

/** Checks access and the details, then gives a one-time code to send the file with (mockup #7). */
export async function startEvidenceUpload(ctx: Ctx, input: any) {
    const { user, companyId, learner } = await learnerFor(ctx, String(input?.learner_id ?? ''), true);
    const class_id = input.class_id ? String(input.class_id) : null;
    if (class_id && !(await prisma.binderClassLearner.findFirst({ where: { class_id, learner_id: learner.id } }))) throw new Error('Class not found');
    const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
    const term = await prisma.binderTerm.findFirst({ where: { company_id: companyId, starts_on: { lte: today }, ends_on: { gte: today } } });
    const file_name = text(input.file_name, 255, 'File name', true)!.replace(/[\\/\0]/g, '_');
    const meta = {
        title: text(input.title, 200, 'Title') ?? file_name, description: text(input.description, 2000, 'What you saw'), subject: text(input.subject, 100, 'Subject'),
        criterion: await checkCriterion(companyId, input.criterion),
    };
    const actor = { id: user.id, first_name: user.first_name, last_name: user.last_name, username: user.username };
    return issueUploadTicket({
        folder: `binder/${companyId}/${learner.id}`, size: Number(input.size), file_name, declared: String(input.mime_type ?? ''),
        accept: ACCEPT, reject_message: "This kind of file can't go in a portfolio. Use a photo, a voice note, a video or a PDF.",
        onStored: (f) => runWithOrgContext({ companyId, branchId: null, userId: user.id }, () => prisma.$transaction(async (tx) => {
            const e = await tx.binderEvidence.create({ data: {
                id: f.id, company_id: companyId, learner_id: learner.id, class_id, term_id: term?.id ?? null, theme: term?.theme ?? null, ...meta,
                file_name, mime_type: f.mime_type, size: f.size, sha256: f.sha256, storage_key: f.storage_key, scan_status: f.scan_status, created_by_id: user.id,
            } });
            await emitAudit({ actor, action: 'create', entity: 'BinderEvidence', entity_id: e.id, target_label: `${meta.title} (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}?tab=portfolio` }, tx);
            return { id: e.id, mime_type: e.mime_type, scan_status: e.scan_status };
        })),
    });
}

/**
 * Evidence this user may see: one learner's (their teachers and care team), one class's (its staff), or everything
 * from the learners they teach or support. Each row carries a link that works for 10 minutes.
 */
export async function listEvidence(ctx: Ctx, f: { learner_id?: string | null; class_id?: string | null; status?: string | null }) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    let learnerIds: string[];
    if (f.learner_id) learnerIds = [(await learnerFor(ctx, f.learner_id)).learner.id];
    else if (f.class_id) {
        const cls = await prisma.binderClass.findFirst({ where: { id: f.class_id, company_id: companyId, staff: { some: { user_id: user.id } } }, include: { learners: { select: { learner_id: true } } } });
        if (!cls) throw new Error('Class not found');
        learnerIds = cls.learners.map((m) => m.learner_id);
    } else {
        const [taught, supported] = await Promise.all([
            prisma.binderClassLearner.findMany({ where: { company_id: companyId, class: { staff: { some: { user_id: user.id } } } }, select: { learner_id: true } }),
            prisma.binderCareTeamMember.findMany({ where: { company_id: companyId, user_id: user.id, ...activeOn() }, select: { learner_id: true } }),
        ]);
        learnerIds = [...new Set([...taught, ...supported].map((m) => m.learner_id))];
    }
    const rows = await prisma.binderEvidence.findMany({
        where: { learner_id: { in: learnerIds }, deleted_at: null, ...(f.status ? { status: oneOf(f.status, STATUSES, 'Status') } : {}) },
        include: { learner: { select: { id: true, ...nameSel } }, replies: { orderBy: { created_at: 'asc' }, take: 20 } }, orderBy: { created_at: 'desc' }, take: 200,
    });
    const names = await userNames(rows.flatMap((r) => [r.created_by_id, r.approved_by_id, ...r.replies.map((x) => x.author_id)]));
    return jsonify(rows.map(({ storage_key, sha256, company_id, learner, replies, ...r }) => ({
        ...r, learner_name: learnerName(learner), by: names.get(r.created_by_id) ?? 'Unknown user', approved_by: r.approved_by_id ? names.get(r.approved_by_id) ?? null : null,
        // #37 What the family said about a shared piece.
        replies: replies.map((x) => ({ id: x.id, body: x.body, at: x.created_at, by: names.get(x.author_id) ?? 'Family' })),
        mine: r.created_by_id === user.id, url: link(r.id, user.id),
    })));
}

const evidenceFor = async (ctx: Ctx, id: string) => {
    const e = await prisma.binderEvidence.findFirst({ where: { id, company_id: companyOf(ctx), deleted_at: null } });
    if (!e) throw new Error('Evidence not found');
    return { e, ...(await learnerFor(ctx, e.learner_id, true)) };
};

/** A teacher corrects the words and tags (the file itself can't change). */
export async function updateEvidence(ctx: Ctx, id: string, input: any) {
    const { user, companyId, learner, e } = await evidenceFor(ctx, id);
    const data = {
        title: text(input?.title, 200, 'Title', true)!, description: text(input?.description, 2000, 'What you saw'),
        subject: text(input?.subject, 100, 'Subject'), criterion: await checkCriterion(companyId, input?.criterion),
    };
    await prisma.$transaction(async (tx) => {
        await tx.binderEvidence.update({ where: { id }, data });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderEvidence', entity_id: id, target_label: `${data.title} (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}?tab=portfolio`, changes: { before: { title: e.title, description: e.description, subject: e.subject, criterion: e.criterion }, after: data } }, tx);
    });
    return true;
}

/** A teacher approves a draft for the portfolio. */
export async function approveEvidence(ctx: Ctx, id: string) {
    const { user, learner, e } = await evidenceFor(ctx, id);
    if (e.status === 'approved') return true;
    await prisma.$transaction(async (tx) => {
        await tx.binderEvidence.update({ where: { id }, data: { status: 'approved', approved_by_id: user.id, approved_at: new Date() } });
        await emitAudit({ actor: user, action: 'release', entity: 'BinderEvidence', entity_id: id, target_label: `Approved ${e.title} (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}?tab=portfolio` }, tx);
    });
    return true;
}

/** Whoever captured it removes it. The record stays (deleted_at) for the audit trail; the file is no longer served. */
export async function deleteEvidence(ctx: Ctx, id: string) {
    const { user, learner, e } = await evidenceFor(ctx, id);
    if (e.created_by_id !== user.id) throw new Error('Only whoever captured it can remove it');
    await prisma.$transaction(async (tx) => {
        await tx.binderEvidence.update({ where: { id }, data: { deleted_at: new Date() } });
        await emitAudit({ actor: user, action: 'delete', entity: 'BinderEvidence', entity_id: id, target_label: `${e.title} (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}?tab=portfolio` }, tx);
    });
    return true;
}

/** GET /binder-files/:id?u&e&s: the signed link is the credential (issued only after the access check). */
export async function downloadRoute(req: Request, res: Response) {
    const id = String(req.params.id);
    if (!linkValid(SCOPE, id, req.query as Record<string, unknown>)) { res.status(403).type('text/plain').send('This link has expired. Open the portfolio again.'); return; }
    const e = await prisma.binderEvidence.findUnique({ where: { id } });
    if (!e || e.deleted_at) { res.status(404).type('text/plain').send('This file is no longer available.'); return; }
    await streamFile(res, e, req.query.download === '1');
}
