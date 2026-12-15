// Counts export (mockup #108; SECURITY-PHASES S4.4). Administrators take totals out of the Binder, never a learner's
// own scores: every file is watermarked with who exported it and when, any group of fewer than MIN_GROUP learners is
// hidden so no child can be picked out, and each export is in the audit log.
import type { Request, Response } from 'express';
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { runWithOrgContext } from '@tracker/platform/core/tenancy/context.js';
import { buildGraphQLContext } from '@tracker/platform/lib/graphql-context.js';
import { assertPathAccess } from '@tracker/platform/core/org/page-guard.js';
import { generateExport, type ExportFormat, type TableData } from '@tracker/platform/core/exports/generate.js';
import { requireRank, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, userNames } from './service.js';
import { DIMENSIONS, termScores } from './progress.js';

export const MIN_GROUP = 5;
const HIDDEN = `Hidden: fewer than ${MIN_GROUP} learners`;
const BANDS = ['proficient', 'approaching', 'beginner'] as const;
const LEVEL_NAMES: Record<string, string> = { GENED: 'General Education', ILC: 'ILC (SPED)', CASA: 'Casa' };
const label = (t: { school_year: string; quarter: number }) => `${t.school_year} Q${t.quarter}`;
export const REPORTS = ['bands', 'coverage', 'consent', 'ce'] as const;
import { auditReader, auditRows } from './staff.js';

/** A row for a group, or the group with every number blanked when it is too small to show. */
export const guard = <T extends Record<string, unknown>>(learners: number, row: T, keep: (keyof T)[]): Record<string, unknown> =>
    learners >= MIN_GROUP ? row : { ...Object.fromEntries(keep.map((k) => [k, row[k]])), note: HIDDEN };

async function build(ctx: Ctx, report: string, termId: string): Promise<TableData> {
    const companyId = companyOf(ctx);
    // Consent and CE completion are as of today; bands and coverage are for one quarter.
    const term = ['bands', 'coverage'].includes(report) ? await prisma.binderTerm.findFirst({ where: { id: termId, company_id: companyId } }) : null;
    if (['bands', 'coverage'].includes(report) && !term) throw new Error('Quarter not found');
    if (report === 'bands' && term) {
        // A³ bands by grade: per grade label inside a level, never added across levels.
        const { learners, by } = await termScores(companyId, term);
        const grades = await prisma.binderLearner.findMany({ where: { id: { in: learners.map((l) => l.id) } }, select: { id: true, level_code: true, grade_label: true } });
        const groups = new Map<string, string[]>();
        for (const g of grades) { const k = `${LEVEL_NAMES[g.level_code ?? ''] ?? 'No level'} · ${g.grade_label ?? 'No grade'}`; groups.set(k, [...(groups.get(k) ?? []), g.id]); }
        const rows = [...groups].sort(([a], [b]) => a.localeCompare(b)).flatMap(([group, ids]) => DIMENSIONS.map((d) => {
            const scored = ids.map((id) => by.get(id)?.[d]).filter(Boolean);
            return guard(ids.length, { group, dimension: d.charAt(0).toUpperCase() + d.slice(1), learners: ids.length, scored: scored.length, ...Object.fromEntries(BANDS.map((b) => [b, scored.filter((s) => s!.band === b).length])) }, ['group', 'dimension']);
        }));
        return { title: `A³ bands by grade · ${label(term)}`, subtitle: term.locked_at ? `Closed quarter, scoring rules v${term.rule_set_version}` : 'Open quarter: a preview, numbers still move', columns: [
            { key: 'group', label: 'Grade' }, { key: 'dimension', label: 'Dimension' }, { key: 'learners', label: 'Learners', numeric: true }, { key: 'scored', label: 'With a score', numeric: true },
            { key: 'proficient', label: 'Proficient', numeric: true }, { key: 'approaching', label: 'Approaching', numeric: true }, { key: 'beginner', label: 'Beginner', numeric: true }, { key: 'note', label: 'Note' },
        ], rows };
    }
    if (report === 'coverage' && term) {
        // Observation coverage by class: how many learners have at least one entry this quarter.
        const classes = await prisma.binderClass.findMany({ where: { company_id: companyId, is_active: true }, include: { learners: { where: { learner: { deleted_at: null, status: 'active' } }, select: { learner_id: true } } }, orderBy: { name: 'asc' } });
        const obs = await prisma.binderObservation.groupBy({ by: ['learner_id'], where: { company_id: companyId, observed_on: { gte: term.starts_on, lte: term.ends_on } }, _count: { _all: true } });
        const count = new Map(obs.map((o) => [o.learner_id, o._count._all]));
        const rows = classes.map((c) => {
            const ids = c.learners.map((l) => l.learner_id);
            const covered = ids.filter((id) => count.has(id)).length;
            return guard(ids.length, { group: c.name, learners: ids.length, covered, entries: ids.reduce((n, id) => n + (count.get(id) ?? 0), 0), pct: ids.length ? Math.round((covered / ids.length) * 100) : 0 }, ['group']);
        });
        return { title: `Observation coverage by class · ${label(term)}`, columns: [
            { key: 'group', label: 'Class' }, { key: 'learners', label: 'Learners', numeric: true }, { key: 'covered', label: 'With an entry', numeric: true }, { key: 'pct', label: 'Covered %', numeric: true }, { key: 'entries', label: 'Entries', numeric: true }, { key: 'note', label: 'Note' },
        ], rows };
    }
    if (report === 'consent') {
        // Consent completion: the latest answer per learner and type. (CE module completion comes with W7.)
        const rows = await prisma.binderConsent.findMany({ where: { company_id: companyId, learner: { deleted_at: null, status: 'active' } }, orderBy: { created_at: 'desc' }, select: { learner_id: true, type: true, status: true } });
        const latest = new Map<string, string>();
        for (const r of rows) if (!latest.has(`${r.type}|${r.learner_id}`)) latest.set(`${r.type}|${r.learner_id}`, r.status);
        const types = [...new Set(rows.map((r) => r.type))].sort();
        const STATUSES = ['sent', 'signed', 'declined', 'withdrawn'];
        return { title: 'Consent completion', subtitle: `As of ${new Date().toISOString().slice(0, 10)}`, columns: [
            { key: 'group', label: 'Consent' }, { key: 'learners', label: 'Learners asked', numeric: true }, ...STATUSES.map((s) => ({ key: s, label: s.charAt(0).toUpperCase() + s.slice(1), numeric: true })), { key: 'note', label: 'Note' },
        ], rows: types.map((t) => {
            const mine = [...latest].filter(([k]) => k.startsWith(`${t}|`)).map(([, s]) => s);
            return guard(mine.length, { group: t.replace('_', ' '), learners: mine.length, ...Object.fromEntries(STATUSES.map((s) => [s, mine.filter((x) => x === s).length])) }, ['group']);
        }) };
    }
    if (report === 'ce') {
        // CE completion: staff per module, never a teacher's name.
        const { binderMembers } = await import('./staff.js');
        const staff = (await binderMembers(companyId)).map((s) => s.id);
        const mods = await prisma.binderCeModule.findMany({ where: { company_id: companyId }, orderBy: { number: 'asc' } });
        const rows = await prisma.binderCeProgress.findMany({ where: { company_id: companyId, user_id: { in: staff } }, select: { module_number: true, status: true } });
        return { title: 'CE module completion', subtitle: `${staff.length} staff · as of ${new Date().toISOString().slice(0, 10)}`, columns: [
            { key: 'group', label: 'Module' }, { key: 'title', label: 'Title' }, { key: 'approved', label: 'Completed', numeric: true }, { key: 'working', label: 'In progress', numeric: true }, { key: 'pct', label: 'Completed %', numeric: true },
        ], rows: mods.map((m) => { const mine = rows.filter((r) => r.module_number === m.number); const approved = mine.filter((r) => r.status === 'approved').length; return { group: `Module ${m.number}`, title: m.title ?? 'Title pending', approved, working: mine.length - approved, pct: staff.length ? Math.round((approved / staff.length) * 100) : 0 }; }) };
    }
    throw new Error(`Unknown report "${report}"`);
}

/** GET /binder-exports/counts?report=bands|coverage|consent&term_id=…&format=csv|xlsx|pdf */
export async function binderCountsExport(req: Request, res: Response) {
    try {
        const ctx = await buildGraphQLContext({ req, res }) as Ctx;
        if (!ctx.user) return res.status(401).json({ error: 'Sign in first' });
        if ((ctx as any).twoFaRequired) return res.status(403).json({ error: 'Turn on two-step sign-in first: your company requires it for your role' });
        const companyId = (ctx as any).org?.companyId;
        if (!companyId) return res.status(400).json({ error: 'Select a company first' });
        const format = String(req.query.format ?? 'xlsx') as ExportFormat;
        if (!['csv', 'xlsx', 'pdf'].includes(format)) return res.status(400).json({ error: 'format must be csv, xlsx or pdf' });
        const report = String(req.query.report ?? '');
        if (!(REPORTS as readonly string[]).includes(report)) return res.status(400).json({ error: 'Unknown report' });
        const out = await runWithOrgContext({ tenantId: companyId, companyId, branchId: (ctx as any).org.branchId ?? null, userId: ctx.user.id }, async () => {
            const user = requireRank(ctx, 80);
            await assertPathAccess(ctx.user, ['/binder/quarters'], 'read');
            const data = await build(ctx, report, String(req.query.term_id ?? ''));
            const who = (await userNames([user.id])).get(user.id) ?? 'Unknown user';
            data.watermark = `${who} · ${new Date().toISOString().slice(0, 10)} · counts only · groups under ${MIN_GROUP} hidden`;
            const file = await generateExport(data, format);
            await emitAudit({ actor: user, action: 'export', entity: 'BinderTerm', entity_id: String(req.query.term_id ?? '') || undefined, target_label: `Counts export: ${data.title} (${format})`, route_path: '/binder/quarters' });
            return file;
        });
        res.setHeader('Content-Type', out.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="binder-${report}-${new Date().toISOString().slice(0, 10)}.${out.extension}"`);
        res.setHeader('Cache-Control', 'no-store');
        res.send(out.buffer);
    } catch (e: any) {
        res.status(e?.extensions?.code === 'FORBIDDEN' ? 403 : 400).json({ error: e?.message ?? 'Export failed' });
    }
}

/** GET /binder-exports/audit?filter=…&format=…: the audit log (#51), watermarked, and the export itself audited. */
export async function binderAuditExport(req: Request, res: Response) {
    try {
        const ctx = await buildGraphQLContext({ req, res }) as Ctx;
        if (!ctx.user) return res.status(401).json({ error: 'Sign in first' });
        const companyId = (ctx as any).org?.companyId;
        if (!companyId) return res.status(400).json({ error: 'Select a company first' });
        const format = String(req.query.format ?? 'csv') as ExportFormat;
        if (!['csv', 'xlsx', 'pdf'].includes(format)) return res.status(400).json({ error: 'format must be csv, xlsx or pdf' });
        const filter = req.query.filter ? String(req.query.filter) : null;
        const out = await runWithOrgContext({ tenantId: companyId, companyId, branchId: (ctx as any).org.branchId ?? null, userId: ctx.user.id }, async () => {
            const { user } = await auditReader(ctx);
            const rows = await auditRows(companyId, filter, null, 5000);
            const who = (await userNames([user.id])).get(user.id) ?? 'Unknown user';
            const file = await generateExport({ title: `Binder audit log${filter ? ` (${filter})` : ''}`, watermark: `${who} · ${new Date().toISOString().slice(0, 10)} · append-only audit log`, columns: [
                { key: 'created_at', label: 'When' }, { key: 'actor_name', label: 'Who' }, { key: 'action', label: 'Action' }, { key: 'entity', label: 'What' }, { key: 'target_label', label: 'Detail' }, { key: 'route_path', label: 'Page' },
            ], rows: rows.map((r) => ({ ...r, created_at: r.created_at.toISOString().replace('T', ' ').slice(0, 19) })) }, format);
            await emitAudit({ actor: user, action: 'export', entity: 'BinderAudit', target_label: `Audit log export${filter ? ` (${filter})` : ''} (${format}, ${rows.length} rows)`, route_path: '/binder/staff' });
            return file;
        });
        res.setHeader('Content-Type', out.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="binder-audit-${new Date().toISOString().slice(0, 10)}.${out.extension}"`);
        res.setHeader('Cache-Control', 'no-store');
        res.send(out.buffer);
    } catch (e: any) {
        res.status(400).json({ error: e?.message ?? 'Export failed' });
    }
}
