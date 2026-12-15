// Sites (docs/superpowers/specs/2026-12-12-sites-design.md): each school's or client's website links to the shared
// sign-in page with ?site=<code>. A site belongs to one company (the school) and offers some apps. Managed by the
// Super Administrator on Admin > Organization > Sites.
import prisma from '../../platform/lib/prisma.js';
import { emitAudit } from '../../platform/core/audit/emit.js';
import { sendNotification } from '../../platform/lib/notification.js';

type Actor = { id: string };
export type SiteApp = { id: string; name: string; domain: string | null; is_selectable: boolean };
export type SiteInput = { id?: string | null; code: string; name: string; company_id: string; group_ids: string[]; website?: string | null };

const CODE = /^[a-z0-9-]{3,40}$/;
/** Admin hands out platform access; Family is joined through a guardian invite tied to the child. */
const NEVER_OFFERED = ['admin', 'family'];
const APP_SELECT = { id: true, name: true, domain: true, is_selectable: true } as const;
const offerable = { is_active: true, OR: [{ domain: null }, { domain: { notIn: NEVER_OFFERED } }] };
const SITE_INCLUDE = { company: { select: { name: true } }, apps: { where: { group: offerable }, select: { group: { select: APP_SELECT } } } } as const;

const toApp = (g: any): SiteApp => ({ id: g.id, name: g.name ?? '', domain: g.domain ?? null, is_selectable: !!g.is_selectable });
const toSite = (s: any) => ({
    id: s.id, code: s.code, name: s.name, website: s.website ?? null, is_active: s.is_active,
    company_id: s.company_id, company_name: s.company?.name ?? '',
    apps: ((s.apps ?? []) as any[]).map((a) => toApp(a.group)).sort((a, b) => a.name.localeCompare(b.name)) as SiteApp[],
});
export const normalCode = (code: unknown) => String(code ?? '').trim().toLowerCase();

export async function listSites() {
    return (await prisma.site.findMany({ include: SITE_INCLUDE, orderBy: { name: 'asc' } })).map(toSite);
}

export async function formOptions() {
    const [companies, apps] = await Promise.all([
        prisma.company.findMany({ where: { deleted_at: null, is_active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        prisma.securityGroup.findMany({ where: offerable, select: APP_SELECT, orderBy: { name: 'asc' } }),
    ]);
    return { companies, apps: apps.map(toApp) };
}

export async function saveSite(actor: Actor, input: SiteInput) {
    const code = normalCode(input.code);
    if (!CODE.test(code)) throw new Error('The code must be lowercase letters, digits and -, 3 to 40 characters');
    const name = String(input.name ?? '').trim();
    if (!name || name.length > 150) throw new Error('Enter the site name (up to 150 characters)');
    const website = String(input.website ?? '').trim() || null;
    if (website && website.length > 255) throw new Error('The website address is too long');
    const company = await prisma.company.findFirst({ where: { id: String(input.company_id ?? ''), deleted_at: null }, select: { id: true } });
    if (!company) throw new Error("Pick the school's company");
    const ids = [...new Set(input.group_ids ?? [])];
    if (!ids.length) throw new Error('Pick at least one app');
    const apps = await prisma.securityGroup.findMany({ where: { id: { in: ids }, ...offerable }, select: { id: true } });
    if (apps.length !== ids.length) throw new Error("One of those apps can't be offered by a site");
    const taken = await prisma.site.findUnique({ where: { code }, select: { id: true } });
    if (taken && taken.id !== input.id) throw new Error('That code is already used by another site');

    const data = { code, name, website, company_id: company.id };
    const saved = await prisma.$transaction(async (tx) => {
        const site = input.id
            ? await tx.site.update({ where: { id: input.id }, data })
            : await tx.site.create({ data: { ...data, created_by_id: actor.id } });
        await tx.siteApp.deleteMany({ where: { site_id: site.id } });
        await tx.siteApp.createMany({ data: ids.map((group_id) => ({ site_id: site.id, group_id })) });
        return site;
    });
    await emitAudit({ actor, action: input.id ? 'update' : 'create', entity: 'Site', entity_id: saved.id, target_label: `${name} (${code})`, route_path: '/organization/sites' });
    return toSite(await prisma.site.findUniqueOrThrow({ where: { id: saved.id }, include: SITE_INCLUDE }));
}

export async function setSiteActive(actor: Actor, id: string, active: boolean) {
    const site = await prisma.site.update({ where: { id }, data: { is_active: active }, include: SITE_INCLUDE });
    await emitAudit({ actor, action: 'update', entity: 'Site', entity_id: id, target_label: `${site.name}: ${active ? 'active' : 'inactive'}`, route_path: '/organization/sites' });
    return toSite(site);
}

/** The site behind a sign-in link, with its school and the apps it still offers; null when unknown or switched off. */
export async function activeSite(code: unknown) {
    const c = normalCode(code);
    if (!CODE.test(c)) return null;
    const site = await prisma.site.findFirst({ where: { code: c, is_active: true, company: { deleted_at: null } }, include: SITE_INCLUDE });
    if (!site) return null;
    const s = toSite(site);
    return { id: s.id, code: s.code, name: s.name, company_id: s.company_id, school: s.company_name, apps: s.apps };
}

export async function siteInfo(code: unknown) {
    const s = await activeSite(code);
    return s && { code: s.code, name: s.name, school: s.school, apps: s.apps };
}

// ---- Asking to join a school through its site. Signing in alone never adds anyone: a school admin approves the
// request (admin's modules/org for most apps, Binder's Staff page for Binder) and only then the role and membership
// are granted (core/org/membership.ts).
export type ActiveSite = NonNullable<Awaited<ReturnType<typeof activeSite>>>;
export type JoinStatus = { school: string; status: 'member' | 'pending' | 'rejected' | 'none'; app_name: string | null; apps: SiteApp[] };

/** The site behind a sign-in or sign-up, and the picked apps, all of which it must offer. */
export async function siteSignup(code: unknown, groupIds: (string | null | undefined)[]) {
    const site = await activeSite(code);
    if (!site) throw new Error("This school's sign-in link isn't active. Ask the school for its current link.");
    const ids = [...new Set(groupIds.filter((g): g is string => !!g))];
    if (!ids.length) throw new Error('Pick the app you want to join');
    const apps = ids.map((id) => site.apps.find((a) => a.id === id));
    if (apps.some((a) => !a)) throw new Error('That application is not offered by this school');
    return { site, apps: apps as SiteApp[] };
}

/** The groups of the user's roles: the active one and those waiting for switchApp. */
async function userGroups(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: { select: { group_id: true } }, parked_roles: { select: { group_id: true } } } }) as any;
    return new Set<string>([user?.role?.group_id, ...(user?.parked_roles ?? []).map((p: any) => p.group_id)].filter(Boolean));
}
async function isMember(userId: string, companyId: string, groupIds: string[]) {
    const member = await prisma.userCompanyRole.findUnique({ where: { user_id_company_id: { user_id: userId, company_id: companyId } }, select: { id: true } });
    if (!member) return null;
    const groups = await userGroups(userId);
    return groupIds.find((g) => groups.has(g)) ?? null;
}

/** Who can approve: the company's members of rank 90+ (their rank there, else their own), as for inviting. */
async function approvers(companyId: string) {
    const members = await prisma.userCompanyRole.findMany({
        where: { company_id: companyId },
        select: { user_id: true, permission: { select: { hierarchy_rank: true } }, user: { select: { permission: { select: { hierarchy_rank: true } } } } },
    });
    return members.filter((m: any) => Number((m.permission ?? m.user?.permission)?.hierarchy_rank ?? 0) >= 90).map((m) => m.user_id);
}

/** A pending request for this app of the site's school; nothing if one is already waiting or they're in already. */
export async function openJoinRequest(userId: string, site: ActiveSite, app: SiteApp) {
    if (await isMember(userId, site.company_id, [app.id])) return;
    const waiting = await prisma.joinRequest.findFirst({ where: { user_id: userId, company_id: site.company_id, group_id: app.id, status: 'pending' }, select: { id: true } });
    if (waiting) return;
    await prisma.joinRequest.create({ data: { user_id: userId, company_id: site.company_id, site_id: site.id, group_id: app.id } });
    const who = await prisma.user.findUnique({ where: { id: userId }, select: { first_name: true, last_name: true, email: true } });
    const name = [who?.first_name, who?.last_name].filter(Boolean).join(' ') || who?.email || 'Someone';
    const url = app.domain === 'binder' ? '/binder/staff' : '/mcp/member';
    for (const id of await approvers(site.company_id)) {
        await sendNotification({ scope: 'self', target_user_id: id, type: 'info', title: `A request to join ${site.school}`, message: `${name} asked to join ${app.name}.`, url, created_by: userId }).catch(() => {});
    }
}

const appName = async (groupId: string) => (await prisma.securityGroup.findUnique({ where: { id: groupId }, select: { name: true } }))?.name ?? null;

/**
 * Where the person stands with the site's school, for one app or any of the site's. Without a code: the newest pending
 * request of someone who has no role yet (signing in later without the link), else null.
 */
export async function joinStatus(userId: string, code: string | null | undefined, groupId?: string | null): Promise<JoinStatus | null> {
    if (!code) {
        const me = await prisma.user.findUnique({ where: { id: userId }, select: { role_id: true } });
        if (!me || me.role_id) return null;
        const r = await prisma.joinRequest.findFirst({ where: { user_id: userId, status: 'pending' }, orderBy: { created_at: 'desc' }, include: { company: { select: { name: true } }, group: { select: { name: true } } } });
        return r && { school: r.company.name, status: 'pending', app_name: r.group.name ?? null, apps: [] };
    }
    const site = await activeSite(code);
    if (!site) return null;
    const ids = groupId ? [groupId] : site.apps.map((a) => a.id);
    const base = { school: site.school, apps: site.apps };
    const member = await isMember(userId, site.company_id, ids);
    if (member) return { ...base, status: 'member', app_name: await appName(member) };
    const last = await prisma.joinRequest.findFirst({ where: { user_id: userId, company_id: site.company_id, group_id: { in: ids } }, orderBy: { created_at: 'desc' } });
    if (last && (last.status === 'pending' || last.status === 'rejected')) return { ...base, status: last.status, app_name: await appName(last.group_id) };
    return { ...base, status: 'none', app_name: null };
}

export async function requestToJoin(userId: string, code: string, groupId: string) {
    const { site, apps } = await siteSignup(code, [groupId]);
    await openJoinRequest(userId, site, apps[0]);
    return (await joinStatus(userId, code, groupId))!;
}
