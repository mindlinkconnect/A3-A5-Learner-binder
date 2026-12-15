/**
 * The AI worker: each app (POS, Operations, HR, Finance, Sales) can have one, switched on per company by a manager on
 * the app's AI Worker page, with each job on or off and its hour. Off by default. A loop every 5 minutes runs the jobs
 * that are due in the company's time zone, as the person chosen to run it (so it never reaches past their access and
 * drafts are theirs), keeps every run in AiWorkerRun, and tells the app's managers (rank 80+) and that person through
 * the in-app notifications. With "write it up with AI" on and a chat combo set up, the facts are rewritten in plain
 * words by the model, which is told to add nothing; otherwise the facts are sent as they are.
 * Jobs only read and make drafts: they never approve, pay, send, text or change records.
 */
import { onlyOne } from '../../lib/jobLock.js';
import prisma from '../../lib/prisma.js';
import { runWithOrgContext } from '../../core/tenancy/context.js';
import { offDomains } from '../../core/org/apps.js';
import { sendNotification } from '../../lib/notification.js';
import { emitAudit } from '../../core/audit/emit.js';
import { readCreds } from '../../core/providers/registry.js';
import { modelCaller, runCombo } from '../../ai/run.js';
import type { ComboNode } from '../../ai/combo-types.js';
import { chatSetup } from '../../ai/setup.js';
import { JOBS, APPS, type App, type Job, type JobResult } from './jobs.js';

type JobCfg = { enabled: boolean; hour: number };
export type AppCfg = { enabled: boolean; run_as: string | null; ai_writeup: boolean; jobs: Record<string, JobCfg> };
const isApp = (a: string): a is App => a in APPS;

export function resolveApp(app: App, raw: any): AppCfg {
    const r = raw && typeof raw === 'object' ? raw : {};
    return {
        enabled: r.enabled === true, run_as: typeof r.run_as === 'string' ? r.run_as : null, ai_writeup: r.ai_writeup === true,
        jobs: Object.fromEntries(JOBS.filter((j) => j.app === app).map((j) => {
            const h = Number(r.jobs?.[j.key]?.hour);
            return [j.key, { enabled: r.jobs?.[j.key]?.enabled !== false, hour: Number.isInteger(h) && h >= 0 && h <= 23 ? h : j.hour }];
        })),
    };
}
async function companyOf(companyId: string) {
    const c = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true, timezone: true, base_currency: true, settings: true } });
    return { name: c?.name ?? '', tz: c?.timezone || 'UTC', currency: c?.base_currency ?? null, settings: (c?.settings as any) ?? {} };
}
const localNow = (now: Date, tz: string) => {
    const v = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(now).map((p) => [p.type, p.value]));
    return { date: `${v.year}-${v.month}-${v.day}`, hour: Number(v.hour) % 24, monday: v.weekday === 'Mon' };
};
/** Is the job due: daily at its hour (once a day), hourly (55+ minutes since the last run), weekly on Monday at its hour */
export function isDue(job: Pick<Job, 'schedule'>, cfg: JobCfg, now: Date, tz: string, last: Date | null) {
    const n = localNow(now, tz);
    if (job.schedule === 'hourly') return !last || now.getTime() - last.getTime() >= 55 * 60_000;
    if (n.hour < cfg.hour) return false;
    if (job.schedule === 'weekly' && !n.monday) return false;
    if (!last) return true;
    const l = localNow(last, tz);
    return job.schedule === 'weekly' ? now.getTime() - last.getTime() > 6 * 86_400_000 : l.date !== n.date;
}

/** The app's managers in the company (rank 80+ in that app's role) and the person it runs as */
async function recipients(companyId: string, app: App, runAs: string | null) {
    const group = await prisma.securityGroup.findFirst({ where: { domain: APPS[app].domain }, select: { id: true } });
    const ids = new Set<string>(runAs ? [runAs] : []);
    if (!group) return [...ids];
    const members = new Set((await prisma.userCompanyRole.findMany({ where: { company_id: companyId }, select: { user_id: true } })).map((m) => m.user_id));
    const direct = await prisma.user.findMany({ where: { id: { in: [...members] }, role: { group_id: group.id }, permission: { hierarchy_rank: { gte: 80 } } }, select: { id: true } });
    const other = await prisma.userGroupRole.findMany({ where: { user_id: { in: [...members] }, group_id: group.id, permission: { hierarchy_rank: { gte: 80 } } }, select: { user_id: true } });
    for (const u of direct) ids.add(u.id);
    for (const u of other) ids.add(u.user_id);
    return [...ids];
}

/** The facts in plain words by the company's chat model, when it has one; null otherwise (the facts go as they are) */
async function writeUp(companyId: string, appName: string, r: JobResult) {
    // An optional polish: without MCP or a chat combo, the facts go as they are
    const setup = r.findings.length ? await chatSetup(companyId).catch((e) => { console.error('[aiworker] chat setup:', e?.message ?? e); return null; }) : null;
    if (!setup) return null;
    const { combo, conns } = setup;
    const message = `You write the ${appName} team's "${r.title}" note. Rewrite these facts as a short, friendly note for busy managers: ` +
        `most important first, one line each, keep every number, name and date exactly as given, add nothing that isn't in the facts, no greeting or sign-off.\n\nFACTS:\n${r.findings.map((f) => `- [${f.severity}] ${f.text}`).join('\n')}`;
    const out = await runCombo(combo.root as Extract<ComboNode, { kind: 'agent' }>, message, [], modelCaller(new Map(conns.map((c) => [c.id, c])), readCreds), async () => null)
        .catch(() => ({ reply: '' }));
    return out.reply?.trim() ? out.reply.trim().slice(0, 4000) : null;
}

/** Runs one job now (as the app's chosen person), logs it and tells the managers; quiet results tell no one */
export async function runJob(companyId: string, app: App, key: string, trigger: 'schedule' | 'manual', now = new Date()) {
    const job = JOBS.find((j) => j.app === app && j.key === key);
    if (!job) throw new Error('No such job');
    const co = await companyOf(companyId);
    const cfg = resolveApp(app, co.settings.ai_worker?.[app]);
    const runAs = cfg.run_as;
    if (!runAs) throw new Error('Choose who the AI worker runs as');
    const last = await prisma.aiWorkerRun.findFirst({ where: { company_id: companyId, app, job: key, status: 'ok' }, orderBy: { started_at: 'desc' } });
    const run = await prisma.aiWorkerRun.create({ data: { company_id: companyId, app, job: key, trigger, status: 'ok', title: job.name, summary: '', run_as: runAs, started_at: now } });
    try {
        // It reads what that person's job lets them read: they must still be one of the app's managers (logged as a
        // failed run, so the page shows why)
        if (!(await recipients(companyId, app, null)).includes(runAs)) throw new Error(`The person it runs as is no longer a ${APPS[app].name} manager here: choose someone else on the AI Worker page`);
        const r = await runWithOrgContext({ tenantId: companyId, companyId, branchId: null, userId: runAs }, () =>
            job.run({ tz: co.tz, today: localNow(now, co.tz).date, now, runAs: { id: runAs }, lastRunAt: last?.started_at ?? null, currency: co.currency }));
        const ai = cfg.ai_writeup ? await writeUp(companyId, APPS[app].name, r).catch(() => null) : null;
        const summary = ai ?? r.summary;
        let notified = 0;
        if (!r.quiet || trigger === 'manual') {
            const to = await recipients(companyId, app, runAs);
            const high = r.findings.some((f) => f.severity === 'high');
            for (const user of to) {
                await sendNotification({ scope: 'self', target_user_id: user, type: high ? 'warning' : 'info', title: `AI worker · ${APPS[app].name}: ${r.title}`.slice(0, 190), message: summary.slice(0, 900), url: `${APPS[app].page}?run=${run.id}`, created_by: runAs }).catch(() => {});
                notified++;
            }
            // Sales: each owner also gets their own items
            const owners = new Map<string, string[]>();
            for (const f of r.findings) if (f.owner_id && !to.includes(f.owner_id)) owners.set(f.owner_id, [...(owners.get(f.owner_id) ?? []), f.text]);
            for (const [owner, items] of owners) {
                await sendNotification({ scope: 'self', target_user_id: owner, type: 'info', title: `AI worker · ${APPS[app].name}: your follow-ups`, message: items.map((t) => `• ${t}`).join('\n').slice(0, 900), url: '/crm/opportunities', created_by: runAs }).catch(() => {});
                notified++;
            }
        }
        return prisma.aiWorkerRun.update({ where: { id: run.id }, data: { title: r.title.slice(0, 160), summary, findings: r.findings as any, drafts: (r.drafts ?? []) as any, ai_used: !!ai, notified, finished_at: new Date() } });
    } catch (e: any) {
        return prisma.aiWorkerRun.update({ where: { id: run.id }, data: { status: 'failed', summary: '', error: String(e?.message ?? e).slice(0, 500), finished_at: new Date() } });
    }
}

/** One pass of the loop: every company's due jobs, in the apps it has on and hasn't switched off (only `apps`: the ones this server runs) */
export async function runDue(now = new Date(), apps: App[] = Object.keys(APPS).filter(isApp)) {
    const companies = await prisma.company.findMany({ where: { deleted_at: null }, select: { id: true, settings: true, timezone: true } });
    let ran = 0;
    for (const c of companies) {
        const all = (c.settings as any)?.ai_worker;
        if (!all) continue;
        const off = new Set(offDomains(c.settings));
        for (const app of apps) {
            const cfg = resolveApp(app, all[app]);
            if (!cfg.enabled || !cfg.run_as || off.has(APPS[app].domain)) continue;
            for (const job of JOBS.filter((j) => j.app === app && cfg.jobs[j.key]?.enabled)) {
                const last = await prisma.aiWorkerRun.findFirst({ where: { company_id: c.id, app, job: job.key }, orderBy: { started_at: 'desc' } });
                if (!isDue(job, cfg.jobs[job.key], now, c.timezone || 'UTC', last?.started_at ?? null)) continue;
                await runJob(c.id, app, job.key, 'schedule', now).catch((e) => console.error(`[ai-worker] ${app}/${job.key}:`, e?.message ?? e));
                ran++;
            }
        }
    }
    return ran;
}
let loop: NodeJS.Timeout | null = null;
/** Runs the jobs of `apps` (default: all), one lock per app so each app's own server runs its own. */
export function startAiWorker(apps: App[] = Object.keys(APPS).filter(isApp), everyMs = 5 * 60_000) {
    if (loop) return;
    loop = setInterval(() => {
        for (const app of apps) onlyOne(`ai-worker:${app}`, () => runDue(new Date(), [app])).catch((e) => console.error('[ai-worker]', e?.message ?? e));
    }, everyMs);
    loop.unref();
}

// For the AI Worker page of each app
/** The app's managers, who it can run as */
export async function managers(companyId: string, app: App) {
    const ids = await recipients(companyId, app, null);
    const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, first_name: true, last_name: true, email: true } });
    return users.map((u) => ({ id: u.id, name: `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email }));
}
export async function workerView(companyId: string, app: string) {
    if (!isApp(app)) throw new Error('Unknown app');
    const co = await companyOf(companyId);
    const cfg = resolveApp(app, co.settings.ai_worker?.[app]);
    const runs = await prisma.aiWorkerRun.findMany({ where: { company_id: companyId, app }, orderBy: { started_at: 'desc' }, take: 30 });
    const runAs = cfg.run_as ? await prisma.user.findFirst({ where: { id: cfg.run_as }, select: { id: true, first_name: true, last_name: true, email: true } }) : null;
    const chat = !!(await chatSetup(companyId).catch(() => null));
    return {
        app, name: APPS[app].name, settings: cfg, time_zone: co.tz, ai_ready: chat, managers: await managers(companyId, app),
        run_as: runAs ? { id: runAs.id, name: `${runAs.first_name ?? ''} ${runAs.last_name ?? ''}`.trim() || runAs.email } : null,
        jobs: JOBS.filter((j) => j.app === app).map((j) => ({ key: j.key, name: j.name, description: j.description, schedule: j.schedule, drafts: !!j.drafts })),
        runs: runs.map((r) => ({ ...r, started_at: r.started_at.toISOString(), finished_at: r.finished_at?.toISOString() ?? null })),
    };
}
export async function saveWorker(actor: { id: string }, companyId: string, app: string, input: Partial<AppCfg>) {
    if (!isApp(app)) throw new Error('Unknown app');
    const co = await companyOf(companyId);
    const cur = resolveApp(app, co.settings.ai_worker?.[app]);
    // Turning it on without a "run as" makes it run as whoever turned it on
    const next = resolveApp(app, { ...cur, ...input, run_as: input.run_as ?? cur.run_as ?? (input.enabled ? actor.id : null), jobs: { ...cur.jobs, ...(input.jobs ?? {}) } });
    if (next.run_as && !(await recipients(companyId, app, null)).includes(next.run_as)) throw new Error(`It can only run as a ${APPS[app].name} manager (or above) in this company`);
    await prisma.company.update({ where: { id: companyId }, data: { settings: { ...co.settings, ai_worker: { ...(co.settings.ai_worker ?? {}), [app]: next } } } });
    await emitAudit({ actor: actor as any, action: 'update', entity: 'Company', entity_id: companyId, target_label: `AI worker (${APPS[app].name}): ${next.enabled ? `on, ${Object.entries(next.jobs).filter(([, j]) => j.enabled).map(([k]) => k).join(', ')}` : 'off'}`, route_path: APPS[app].page });
    return workerView(companyId, app);
}
