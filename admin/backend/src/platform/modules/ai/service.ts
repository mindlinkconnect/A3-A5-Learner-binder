import prisma from '../../lib/prisma.js';
import { getOrgContext } from '../../core/org/context.js';
import { readCreds } from '../../core/providers/registry.js';
import { modelCaller, runCombo } from '../../ai/run.js';
import { chatSetup } from '../../ai/setup.js';
import { workspacePlan } from '../../core/plan/features.js';
import type { ComboNode } from '../../ai/combo-types.js';
import { businessTools } from './businessTools.js';
/**
 * Everything the assistant may know: the caller's own account in the active company (x-company-id, membership-checked)
 * and the pages of their subdomain (their role's group) they can open. The subdomain itself isn't passed: replies needn't name it.
 * Business data comes only through ai/businessTools.ts: read-only functions limited to the pages the role can open.
 */
export async function accountSnapshot(user: any) {
    const { companyId, branchId } = getOrgContext();
    // user.role_id / permission_id were already swapped to the active company's assignment in buildGraphQLContext.
    const [company, plan, role, permission, teams] = await Promise.all([
        companyId ? prisma.company.findUnique({
            where: { id: companyId },
            select: { name: true, kind: true, base_currency: true, timezone: true },
        }) : null,
        companyId ? workspacePlan(companyId).catch(() => null) : null,
        user.role_id ? prisma.securityRole.findUnique({
            where: { id: user.role_id },
            select: { name: true, group_id: true, group: { select: { is_active: true } } },
        }) : null,
        user.permission_id ? prisma.securityPermission.findUnique({ where: { id: user.permission_id }, select: { name: true } }) : null,
        user.role_id ? prisma.roleBranch.findMany({
            where: { role_id: user.role_id, branch: { is_active: true, OR: [{ company_id: null }, { company_id: companyId }] } },
            select: { branch: { select: { id: true, name: true } } },
        }) : [],
    ]);
    // The pages of their subdomain they can open: the same rows as their sidebar (myNavigation).
    const pages = role?.group?.is_active && user.permission_id ? await prisma.securityAccessPermission.findMany({
        where: { permission_id: user.permission_id, can_read: true, route: { is_active: true, group_id: role!.group_id } },
        select: { can_create: true, can_update: true, can_delete: true, route: { select: { name: true, route_path: true, parent: { select: { name: true } } } } },
        orderBy: { route: { sort_order: 'asc' } },
    }) : [];
    return {
        profile: {
            name: [user.first_name, user.middle_name, user.last_name].filter(Boolean).join(' '),
            username: user.username,
            email: user.email,
            email_verified: user.email_verified,
            mobile_number: user.mobile_number ?? null,
            location: user.location ?? null,
            two_factor: user.two_fa_enabled ? (user.two_fa_method ?? 'on') : 'off',
        },
        company: company && {
            name: company.name,
            type: company.kind,
            currency: company.base_currency,
            timezone: company.timezone,
            plan: plan?.name ?? 'default',
        },
        role: role?.name ?? null,
        access_level: permission?.name ?? null,
        pages: pages.map((p) => ({
            page: [p.route?.parent?.name, p.route?.name].filter(Boolean).join(' › '),
            path: p.route?.route_path ?? null,
            can: ['view', p.can_create && 'add', p.can_update && 'edit', p.can_delete && 'delete'].filter(Boolean),
        })),
        teams: teams.map((t) => t.branch.name),
        active_team: teams.find((t) => t.branch.id === branchId)?.branch.name ?? null,
    };
}
export async function askErp(user: any, question: string) {
    const account = await accountSnapshot(user);
    // Business data: only the functions of pages this user's role can open (ai/businessTools.ts)
    const data = await businessTools(user, new Set(account.pages.map((p) => p.path).filter((p): p is string => !!p)));
    const dataRules = data
        ? `You can also look up the business's data with your functions (${data.tools.map((t) => t.name).join(', ')}): call them for any question about sales, items, stock, staff, alerts or orders, ` +
          `and answer only from what they return: quote the numbers they give, with the store and the dates they cover, and name the page they point to for the details. ` +
          `Work out dates from today's date (list_stores gives it). If a function says your role can't see something, or no function covers the question, say so plainly; never guess a number. ` +
          `An alert is a reason to look, not proof: say so when you report one. `
        : `You can't look up the business's data (sales, stock, staff): your role has no pages for it. `;
    const message =
        `You are the in-app assistant. You help the signed-in user with their OWN account and with using the app's pages, ` +
        `using ONLY the ACCOUNT data below, your functions and your instructions. You have no access to other users' accounts, other companies, or records beyond your functions. ` +
        dataRules +
        `For "how do I…" questions, name the page from ACCOUNT.pages that does it (and its path), and only if its "can" list allows that action; ` +
        `give step-by-step detail only when your instructions describe that page. If no page fits, or the page doesn't allow it, say so and suggest asking an administrator. ` +
        `Refer to a page by its name and path only: never a full URL, domain or subdomain. Never guess or invent values, buttons or pages. Be concise.\n\nQUESTION:\n${question}\n\nACCOUNT:\n${JSON.stringify(account, null, 2)}`;
    const { companyId } = getOrgContext();
    // The combo picked on Proxy › Combo: the active company's own, else the platform-wide one (MCP's, ai/setup.ts).
    const setup = await chatSetup(companyId, true);
    if (!setup) return { answer: `The assistant isn't set up yet: an administrator needs to pick its combo on Proxy › Combo.`, used_agent: false };
    const { combo, conns, combos } = setup;
    const skills = new Map(setup.skills);
    // Its functions read the business's data only as far as the user's role can (businessTools); nothing writes.
    const out = await runCombo(combo.root as Extract<ComboNode, { kind: 'agent' }>, message, [],
        modelCaller(new Map(conns.map((c) => [c.id, c])), readCreds),
        async (cid) => (cid === combo.id ? null : ((combos.find((c) => c.id === cid)?.root as ComboNode | undefined) ?? null)),
        { skills, ...(data ? { appTools: data } : {}) }).catch((e) => ({ reply: '', steps: [{ status: 'fail', text: e.message }] }));
    if (!out.reply) {
        // The steps name agents and models: they go to the log, not to the user.
        console.error(`[askErp] combo/${combo.slug} gave no answer:`, out.steps.filter((s) => s.status === 'fail').map((s) => s.text).join(' | '));
        return { answer: 'The assistant couldn\'t answer right now. Try again in a moment.', used_agent: false };
    }
    return { answer: out.reply, used_agent: true };
}
