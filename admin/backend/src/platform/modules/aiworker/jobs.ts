/**
 * The AI worker's jobs, per app. Each job works out its facts from the data (no AI needed), returns them as findings
 * and a plain summary, and may make drafts for a person to check (never approves, pays, sends or texts). The engine
 * (engine.ts) runs them on schedule, writes them up with AI when that's on, and tells the app's managers.
 */
import prisma from '../../lib/prisma.js';
/** Tables in the calling app's own database (finance's, ops's), not in admin's schema: untyped here */
const appDb: any = prisma;
import { requireCompanyId, requireTenantId } from '../../core/tenancy/context.js';

export type App = 'pos' | 'ops' | 'hr' | 'finance' | 'sales';
export type Finding = { severity: 'high' | 'medium' | 'info'; text: string; link?: string; owner_id?: string | null };
export type JobResult = { title: string; summary: string; findings: Finding[]; drafts?: { kind: string; label: string; link: string }[]; quiet?: boolean };
export type Ctx = { tz: string; today: string; now: Date; runAs: { id: string }; lastRunAt: Date | null; currency: string | null };
export type Job = { key: string; app: App; name: string; description: string; schedule: 'daily' | 'hourly' | 'weekly'; hour: number; drafts?: boolean; run: (c: Ctx) => Promise<JobResult> };

export const N = (v: unknown) => Number(v ?? 0) || 0;
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const money = (n: number, cur: string | null) => `${cur ? `${cur} ` : ''}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const weekday = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
export const scope = () => ({ tenant_id: requireTenantId(), company_id: requireCompanyId() });
export const stores = () => appDb.warehouse.findMany({ where: scope(), select: { id: true, name: true }, orderBy: { name: 'asc' } });
export const pct = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
export const summarize = (title: string, findings: Finding[], none: string) => (findings.length ? findings.map((f) => `• ${f.text}`).join('\n') : none);

// HR's job (attendance and leave, its own tables) is HR's: it registers it (hr/backend/src/modules/hr/aiworker.ts).

// Finance's job (bills and collections, its own tables) is finance's: it registers it (finance/backend/src/modules/accounting/aiworker.ts).

// Sales's job (pipeline follow-ups, its own tables) is sales's: it registers it (sales/backend/src/modules/crm/aiworker.ts).

/** Every job: each app adds its own when it starts (registerJobs). */
export const JOBS: Job[] = [];
export function registerJobs(jobs: Job[]) { for (const j of jobs) if (!JOBS.some((x) => x.app === j.app && x.key === j.key)) JOBS.push(j); }
export const APPS: Record<App, { name: string; domain: string; page: string }> = {
    pos: { name: 'POS', domain: 'pos', page: '/pos/ai-worker' },
    ops: { name: 'Operations', domain: 'ops', page: '/inventory/ai-worker' },
    hr: { name: 'HR', domain: 'hr', page: '/human_resources/ai-worker' },
    finance: { name: 'Finance', domain: 'finance', page: '/finance/ai-worker' },
    sales: { name: 'Sales', domain: 'sales', page: '/sales/ai-worker' },
};
