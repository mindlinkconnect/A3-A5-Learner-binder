/**
 * The apps a company uses (Company → Apps in use): a company that only runs HR, or only the POS, switches the others
 * off, and their pages leave the menus, the app switcher, search and the page guard for everyone in that company.
 * Apps are the platform's security groups, keyed by their domain (stable across installs). Nothing is stored for a
 * company that never chose, so every app stays on; the platform's own Admin app can't be switched off.
 */
import prisma from '../../lib/prisma.js';

export const ALWAYS_ON = new Set(['admin']);

/** The app domains a company switched off (settings.apps_off) */
export function offDomains(settings: unknown): string[] {
    const list = (settings as any)?.apps_off;
    return Array.isArray(list) ? [...new Set(list.filter((d): d is string => typeof d === 'string' && !ALWAYS_ON.has(d)))] : [];
}

const cache = new Map<string, { at: number; ids: Set<string> }>();
/** Group ids of the apps switched off for a company (empty when none, or no company) */
export async function offGroupIds(companyId: string | null | undefined): Promise<Set<string>> {
    if (!companyId) return new Set();
    const hit = cache.get(companyId);
    if (hit && Date.now() - hit.at < 30_000) return hit.ids;
    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { settings: true } });
    const domains = offDomains(company?.settings);
    const ids = new Set(domains.length ? (await prisma.securityGroup.findMany({ where: { domain: { in: domains } }, select: { id: true } })).map((g) => g.id) : []);
    cache.set(companyId, { at: Date.now(), ids });
    return ids;
}
export const forgetApps = (companyId: string) => cache.delete(companyId);

/** Every app a company may switch on or off, with whether it is on */
export async function companyApps(companyId: string) {
    const [company, groups] = await Promise.all([
        prisma.company.findUnique({ where: { id: companyId }, select: { settings: true } }),
        prisma.securityGroup.findMany({ where: { is_active: true, is_selectable: true, domain: { not: null } }, select: { id: true, name: true, domain: true, icon: true }, orderBy: { name: 'asc' } }),
    ]);
    const off = new Set(offDomains(company?.settings));
    return groups.filter((g) => !ALWAYS_ON.has(g.domain!)).map((g) => ({ ...g, on: !off.has(g.domain!) }));
}

/** Saves which apps the company uses; at least one stays on */
export async function setCompanyApps(companyId: string, on: string[]) {
    const apps = await companyApps(companyId);
    const keep = new Set(on);
    if (!apps.some((a) => keep.has(a.domain!))) throw new Error('Keep at least one app on');
    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { settings: true } });
    const apps_off = apps.filter((a) => !keep.has(a.domain!)).map((a) => a.domain!);
    await prisma.company.update({ where: { id: companyId }, data: { settings: { ...((company?.settings as object) ?? {}), apps_off } } });
    forgetApps(companyId);
    return companyApps(companyId);
}
