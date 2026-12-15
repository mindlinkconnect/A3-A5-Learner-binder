// Continuing education (docs/BINDER-PLAN.md W7; mockup #20, #48, #89). HR (rank 80) loads the school's modules, whose
// titles stay pending until OLPMC supplies them. A teacher works through them in order: progress, evidence files and
// a note, then submits; a supervisor (rank 80, never for themselves) approves or returns it. Coaching notes from
// practice observations sit next to the ticks, and the next planned observation is shown to the teacher.
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { sendNotification } from '@tracker/platform/lib/notification.js';
import { runWithOrgContext } from '@tracker/platform/core/org/context.js';
import { issueUploadTicket, linkValid, signedQuery, streamFile } from '@tracker/platform/lib/private-files.js';
import type { Request, Response } from 'express';
import { jsonify, requireRank, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, oneOf, rankOf, text, userNames } from './service.js';
import { binderMembers } from './staff.js';

/** The programme's length until the school sets its own list. */
export const DEFAULT_MODULES = 29;
const SCOPE = 'binder-ce';
const KINDS = ['note', 'practice_observation', 'planned'] as const;
const ACCEPT = (m: string) => /^(image\/(png|jpeg|webp)|application\/pdf|video\/(mp4|webm|quicktime)|audio\/(mpeg|mp4|webm|wav|x-wav))$/.test(m);
const link = (id: string, userId: string) => `/binder-ce-files/${id}?${signedQuery(SCOPE, id, userId)}`;

/** The modules, made on first use (titles pending). */
async function modules(companyId: string) {
    const n = await prisma.binderCeModule.count({ where: { company_id: companyId } });
    if (!n) await prisma.binderCeModule.createMany({ data: Array.from({ length: DEFAULT_MODULES }, (_, i) => ({ company_id: companyId, number: i + 1 })), skipDuplicates: true });
    return prisma.binderCeModule.findMany({ where: { company_id: companyId }, orderBy: { number: 'asc' } });
}
/** A module can be started once the one before it is approved (#48: "locked in order"). */
export function unlocked(number: number, approved: Set<number>) {
    return number === 1 || approved.has(number - 1);
}

/** #20: HR's school-wide view. */
export async function ceOverview(ctx: Ctx) {
    requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    const [mods, staff, rows] = await Promise.all([modules(companyId), binderMembers(companyId), prisma.binderCeProgress.findMany({ where: { company_id: companyId } })]);
    const classes = await prisma.binderClassStaff.findMany({ where: { user_id: { in: staff.map((s) => s.id) }, class: { company_id: companyId, is_active: true } }, select: { user_id: true, class: { select: { name: true } } } });
    const teachers = staff.map((s) => {
        const mine = rows.filter((r) => r.user_id === s.id);
        return { user_id: s.id, name: s.name, classes: classes.filter((c) => c.user_id === s.id).map((c) => c.class.name), approved: mine.filter((r) => r.status === 'approved').length, submitted: mine.filter((r) => r.status === 'submitted').map((r) => r.module_number), statuses: Object.fromEntries(mine.map((r) => [r.module_number, r.status])) };
    }).sort((a, b) => b.approved - a.approved);
    const total = staff.length * mods.length;
    return jsonify({ modules: mods, teachers, school_pct: total ? Math.round((rows.filter((r) => r.status === 'approved').length / total) * 100) : 0, awaiting: teachers.reduce((n, t) => n + t.submitted.length, 0) });
}

/** #48 (own) and #89 (HR or a supervisor): one teacher's modules, files, coaching notes and next observation. */
export async function ceTeacher(ctx: Ctx, userId?: string | null) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const id = userId || user.id;
    if (id !== user.id) requireRank(ctx, 80);
    if (!(await prisma.userCompanyRole.findFirst({ where: { company_id: companyId, user_id: id } }))) throw new Error('Not found');
    const [mods, rows, notes, all, staff] = await Promise.all([
        modules(companyId),
        prisma.binderCeProgress.findMany({ where: { company_id: companyId, user_id: id }, include: { files: { select: { id: true, file_name: true, mime_type: true, scan_status: true, created_at: true } } } }),
        prisma.binderCoachingNote.findMany({ where: { company_id: companyId, teacher_id: id }, orderBy: { on: 'desc' }, take: 50 }),
        prisma.binderCeProgress.count({ where: { company_id: companyId, status: 'approved' } }),
        binderMembers(companyId),
    ]);
    const names = await userNames([id, ...rows.map((r) => r.decided_by_id), ...notes.map((n) => n.author_id)]);
    const approved = new Set(rows.filter((r) => r.status === 'approved').map((r) => r.module_number));
    const now = new Date();
    const total = staff.length * mods.length;
    return jsonify({
        user_id: id, name: names.get(id) ?? 'Teacher', mine: id === user.id, can_decide: id !== user.id && rankOf(user) >= 80,
        approved: approved.size, total: mods.length, school_pct: total ? Math.round((all / total) * 100) : 0,
        modules: mods.map((m) => {
            const r = rows.find((x) => x.module_number === m.number);
            return { number: m.number, title: m.title, description: m.description, unlocked: unlocked(m.number, approved), status: r?.status ?? null, percent: r?.percent ?? 0, note: r?.note ?? null, submitted_at: r?.submitted_at ?? null, decided_at: r?.decided_at ?? null, decided_by: r?.decided_by_id ? names.get(r.decided_by_id) ?? null : null, decision_note: r?.decision_note ?? null, files: (r?.files ?? []).map((f) => ({ ...f, url: link(f.id, user.id) })) };
        }),
        notes: notes.filter((n) => n.kind !== 'planned' || n.on < now).map((n) => ({ ...n, author: names.get(n.author_id) ?? null })),
        next_observation: notes.filter((n) => n.kind === 'planned' && n.on >= now).sort((a, b) => +a.on - +b.on).map((n) => ({ ...n, author: names.get(n.author_id) ?? null }))[0] ?? null,
    });
}

async function ownModule(ctx: Ctx, number: number) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const mods = await modules(companyId);
    if (!mods.some((m) => m.number === number)) throw new Error('Module not found');
    const approved = new Set((await prisma.binderCeProgress.findMany({ where: { company_id: companyId, user_id: user.id, status: 'approved' }, select: { module_number: true } })).map((r) => r.module_number));
    if (!unlocked(number, approved)) throw new Error(`Finish module ${number - 1} first: modules open in order`);
    const row = await prisma.binderCeProgress.upsert({ where: { company_id_user_id_module_number: { company_id: companyId, user_id: user.id, module_number: number } }, update: {}, create: { company_id: companyId, user_id: user.id, module_number: number } });
    return { user, companyId, row };
}
/** The teacher saves progress and a note; an approved module is locked. */
export async function saveProgress(ctx: Ctx, number: number, input: any) {
    const { row } = await ownModule(ctx, number);
    if (row.status === 'approved' || row.status === 'submitted') throw new Error(row.status === 'approved' ? 'This module is approved' : 'Waiting for your supervisor: it was submitted');
    const percent = Math.round(Number(input?.percent ?? row.percent));
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw new Error('Progress is 0 to 100%');
    await prisma.binderCeProgress.update({ where: { id: row.id }, data: { percent, note: text(input?.note, 2000, 'Note') ?? row.note, status: 'in_progress' } });
    return ceTeacher(ctx);
}
/** Completions need evidence (#20): at least one file or a note. */
export async function submitModule(ctx: Ctx, number: number) {
    const { user, companyId, row } = await ownModule(ctx, number);
    if (row.status === 'approved') throw new Error('This module is approved');
    const files = await prisma.binderCeFile.count({ where: { progress_id: row.id } });
    if (!files && !row.note) throw new Error('Add evidence first: a file or a note on what you did');
    await prisma.$transaction(async (tx) => {
        await tx.binderCeProgress.update({ where: { id: row.id }, data: { status: 'submitted', percent: 100, submitted_at: new Date() } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderCeProgress', entity_id: row.id, target_label: `CE module ${number} submitted`, route_path: '/binder/ce' }, tx);
    });
    void companyId;  // supervisors see what's awaiting approval on the CE page
    return ceTeacher(ctx);
}
/** A one-time upload code for evidence on one of the teacher's own modules. */
export async function startCeUpload(ctx: Ctx, number: number, input: any) {
    const { user, companyId, row } = await ownModule(ctx, number);
    if (row.status === 'approved') throw new Error('This module is approved');
    const file_name = text(input?.file_name, 255, 'File name', true)!.replace(/[\\/\0]/g, '_');
    return issueUploadTicket({
        folder: `binder-ce/${companyId}/${user.id}`, size: Number(input?.size), file_name, declared: String(input?.mime_type ?? ''),
        accept: ACCEPT, reject_message: 'Use a photo, a PDF, a video or a voice recording.',
        onStored: (f) => runWithOrgContext({ companyId, branchId: null, userId: user.id }, () => prisma.$transaction(async (tx) => {
            await tx.binderCeFile.create({ data: { id: f.id, company_id: companyId, progress_id: row.id, file_name, mime_type: f.mime_type, size: f.size, sha256: f.sha256, storage_key: f.storage_key, scan_status: f.scan_status } });
            await emitAudit({ actor: { id: user.id, first_name: user.first_name, last_name: user.last_name, username: user.username }, action: 'create', entity: 'BinderCeFile', entity_id: f.id, target_label: `CE module ${number} evidence: ${file_name}`, route_path: '/binder/ce' }, tx);
            return { id: f.id };
        })),
    });
}
/** GET /binder-ce-files/:id: the signed link is the credential, issued only to the teacher and HR. */
export async function ceFileRoute(req: Request, res: Response) {
    const id = String(req.params.id);
    if (!linkValid(SCOPE, id, req.query as Record<string, unknown>)) { res.status(403).type('text/plain').send('This link has expired. Open CE modules again.'); return; }
    const f = await prisma.binderCeFile.findUnique({ where: { id } });
    if (!f) { res.status(404).type('text/plain').send('This file is no longer available.'); return; }
    await streamFile(res, f, req.query.download === '1');
}

/** A supervisor approves or returns a submitted module; never their own. */
export async function decideModule(ctx: Ctx, userId: string, number: number, approve: boolean, note?: string | null) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    if (userId === user.id) throw new Error('Someone else approves your own modules');
    const row = await prisma.binderCeProgress.findFirst({ where: { company_id: companyId, user_id: userId, module_number: number, status: 'submitted' } });
    if (!row) throw new Error('Nothing submitted for this module');
    const decision_note = text(note, 1000, 'Note', !approve);
    await prisma.$transaction(async (tx) => {
        await tx.binderCeProgress.update({ where: { id: row.id }, data: { status: approve ? 'approved' : 'returned', decided_at: new Date(), decided_by_id: user.id, decision_note } });
        await emitAudit({ actor: user, action: approve ? 'sign' : 'update', entity: 'BinderCeProgress', entity_id: row.id, target_label: `CE module ${number} ${approve ? 'approved' : 'returned'} for ${(await userNames([userId])).get(userId)}`, route_path: '/binder/ce' }, tx);
    });
    await sendNotification({ scope: 'self', target_user_id: userId, type: approve ? 'success' : 'info', title: `CE Module ${number} ${approve ? 'marked complete' : 'returned'}`, message: approve ? 'By your supervisor.' : 'Your supervisor left a note. Open My CE modules.', url: '/binder/ce', created_by: user.id }).catch(() => {});
    return ceTeacher(ctx, userId);
}
/** HR names a module (titles are pending until OLPMC supplies the list). */
export async function saveModule(ctx: Ctx, number: number, input: any) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    await modules(companyId);
    const m = await prisma.binderCeModule.findFirst({ where: { company_id: companyId, number } });
    if (!m) throw new Error('Module not found');
    const data = { title: text(input?.title, 200, 'Title'), description: text(input?.description, 1000, 'Description') };
    await prisma.$transaction(async (tx) => {
        await tx.binderCeModule.update({ where: { id: m.id }, data });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderCeModule', entity_id: m.id, target_label: `CE module ${number}: ${data.title ?? '(title pending)'}`, route_path: '/binder/ce' }, tx);
    });
    return ceOverview(ctx);
}
/** HR or a supervisor adds a coaching note, or plans the next practice observation (#89). */
export async function addCoachingNote(ctx: Ctx, teacherId: string, input: any) {
    const user = requireRank(ctx, 80);
    const companyId = companyOf(ctx);
    if (teacherId === user.id) throw new Error('Coaching notes are written by someone else');
    if (!(await prisma.userCompanyRole.findFirst({ where: { company_id: companyId, user_id: teacherId } }))) throw new Error('Not found');
    const kind = oneOf(input?.kind, KINDS, 'Kind', 'note');
    const on = input?.on ? new Date(String(input.on)) : new Date();
    if (Number.isNaN(+on)) throw new Error('When is not a date');
    if (kind === 'planned' && on < new Date()) throw new Error('A planned observation is in the future');
    await prisma.binderCoachingNote.create({ data: { company_id: companyId, teacher_id: teacherId, author_id: user.id, kind, body: text(input?.body, 2000, kind === 'planned' ? 'What it will focus on' : 'Note', true)!, on } });
    if (kind === 'planned') await sendNotification({ scope: 'self', target_user_id: teacherId, type: 'info', title: 'A practice observation is planned', message: `On ${on.toISOString().slice(0, 10)}. Open My CE modules.`, url: '/binder/ce', created_by: user.id }).catch(() => {});
    return ceTeacher(ctx, teacherId);
}
