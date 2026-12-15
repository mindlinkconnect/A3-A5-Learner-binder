// What admin does for the other apps, which can't write its tables: writes to another app's data are requests to that
// app (docs/superpowers/specs/2026-12-12-database-per-app-design.md). Asked over POST /internal/ask/<operation>.
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import prisma from './platform/lib/prisma.js';
import { sendNotification } from './platform/lib/notification.js';
import type { Handler } from './platform/core/requests/index.js';
import { grantAppMembership } from './platform/core/org/membership.js';

const bad = (message: string) => Object.assign(new Error(message), { status: 400 });
const text = (v: unknown, field: string, max = 100) => {
    if (typeof v !== 'string' || !v.trim()) throw bad(`${field} is required`);
    return v.trim().slice(0, max);
};
const SYSTEM_EMAIL = /^[a-z0-9_.-]+@system\.local$/;
// <company id>:<the workspace's own user id> (MCP's SDK)
const EXTERNAL_KEY = /^[^:\s]{1,64}:[A-Za-z0-9_.:@-]{1,100}$/;
// Hashed by the asking app (bcrypt), so no password travels in the clear
const BCRYPT = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
// Company settings another app may change, by app: the Binder's switches (classnote.ts, staff.ts, retention.ts)
const APP_SETTINGS = new Set(['binder_ai', 'binder_role_2fa', 'binder_retention']);
const id = (v: unknown, field: string) => text(v, field, 64);
// Integrations another app keeps in admin's table, one per company (the tenant sits in config: the table has no column)
const APP_INTEGRATIONS = new Set(['recruiting:linkedin']);
async function integration({ kind, provider, tenant_id }: any) {
    if (!APP_INTEGRATIONS.has(`${kind}:${provider}`)) throw bad(`Not an integration an app may keep: ${kind}:${provider}`);
    const tenant = id(tenant_id, 'tenant_id');
    const rows = await prisma.integrationProvider.findMany({ where: { kind, provider } });
    return { kind: kind as string, provider: provider as string, tenant, row: rows.find((r) => (r.config as any)?.tenant_id === tenant) ?? null };
}

/** An app's role, its permission tier and teams in one company, checked: the role must belong to that app. */
async function appRole(tx: any, groupId: string, m: any) {
    const role_id = id(m.role_id, 'role_id');
    const permission_id = id(m.permission_id, 'permission_id');
    const [role, perm] = await Promise.all([
        tx.securityRole.findFirst({ where: { id: role_id, group_id: groupId }, select: { id: true } }),
        tx.securityPermission.findFirst({ where: { id: permission_id, is_active: true }, select: { id: true } }),
    ]);
    if (!role || !perm) throw bad("That role or permission isn't one of this app's");
    return { groupId, roleId: role_id, permissionId: permission_id, branchIds: Array.isArray(m.branch_ids) ? m.branch_ids.map((b: unknown) => id(b, 'branch_ids')) : [] };
}
/** Joins the account to the company for the app; answers the rows written, for the asking app's copies. */
async function join(tx: any, userId: string, companyId: string, groupId: string, m: any) {
    const { memberId } = await grantAppMembership(tx, { userId, companyId, ...(await appRole(tx, groupId, m)) });
    const teams = await tx.memberBranch.findMany({ where: { member_id: memberId }, select: { id: true } });
    return { user_id: userId, member_id: memberId, member_branch_ids: teams.map((t: { id: string }) => t.id) };
}

export const answers: Record<string, Handler> = {
    notify: (opts) => sendNotification(opts),

    /** An account the platform itself acts as (MCP's AI assistant): found by its email, made on first use. */
    'user.ensureSystem': async ({ email, username, first_name, last_name }) => {
        // Only the system domain: this must never find or make a real person's account
        if (typeof email !== 'string' || !SYSTEM_EMAIL.test(email)) throw bad('A system account needs an @system.local email');
        const found = await prisma.user.findUnique({ where: { email }, select: { id: true } });
        if (found) return found;
        return prisma.user.create({
            data: { email, username: text(username, 'username'), first_name: text(first_name, 'first_name'), last_name: text(last_name, 'last_name'), is_active: 1 },
            select: { id: true },
        });
    },

    /** A workspace's own user, for MCP's support chat: found by its key only, never by email, so no key reaches a real account. */
    'user.ensureExternal': async ({ external_key, name }) => {
        if (typeof external_key !== 'string' || !EXTERNAL_KEY.test(external_key)) throw bad('external_key: <workspace>:<user id>');
        const label = text(name, 'name');
        return prisma.user.upsert({
            where: { external_key },
            update: { first_name: label },
            create: { external_key, email: `${randomUUID()}@users.invalid`, username: label, first_name: label, last_name: '', is_active: 1 },
            select: { id: true },
        });
    },

    /**
     * Moves a workspace onto an MCP plan, from now. With a Stripe purchase, records its payment in the same step, once
     * per Stripe reference: a repeated delivery changes nothing and answers recorded: false.
     */
    'workspace.setPlan': async ({ company_id, usage_plan_id, stripe_subscription_id, payment }) => {
        const id = text(company_id, 'company_id', 64);
        const plan = usage_plan_id == null ? null : text(usage_plan_id, 'usage_plan_id', 64);
        const subscription = stripe_subscription_id == null ? null : text(stripe_subscription_id, 'stripe_subscription_id');
        const reference = payment ? text(payment.reference, 'payment.reference', 255) : null;
        return prisma.$transaction(async (tx) => {
            if (reference && (await tx.payment.findFirst({ where: { reference }, select: { id: true } }))) return { recorded: false };
            await tx.company.update({ where: { id }, data: { usage_plan_id: plan, plan_started_at: new Date(), stripe_subscription_id: subscription } });
            if (payment) {
                await tx.payment.create({
                    data: {
                        user_id: text(payment.user_id, 'payment.user_id', 64), amount: Number(payment.amount) || 0, currency: text(payment.currency, 'payment.currency', 10),
                        method: 'online', status: 'paid', reference, notes: typeof payment.notes === 'string' ? payment.notes.slice(0, 1000) : null,
                    },
                });
            }
            return { recorded: true };
        });
    },

    /** A cancelled (or long unpaid) Stripe subscription: its workspaces go back to the default plan. Answers how many. */
    'workspace.endSubscription': async ({ stripe_subscription_id }) => {
        const { count } = await prisma.company.updateMany({
            where: { stripe_subscription_id: text(stripe_subscription_id, 'stripe_subscription_id') },
            data: { usage_plan_id: null, stripe_subscription_id: null, plan_started_at: new Date() },
        });
        return count;
    },

    /**
     * An invite accepted in another app (the Binder's staff and family invites): the invited email's account, made with
     * the password the person chose (hashed) when there is none, joined to the company with the app's role.
     */
    'account.join': async ({ email, fresh, company_id, group_id, ...m }) => {
        const mail = text(email, 'email', 255).toLowerCase();
        if (fresh && (typeof fresh.password !== 'string' || !BCRYPT.test(fresh.password))) throw bad('The password must come hashed');
        return prisma.$transaction(async (tx) => {
            const groupId = id(group_id, 'group_id');
            const role = await appRole(tx, groupId, m);
            let user = await tx.user.findUnique({ where: { email: mail }, select: { id: true } });
            const created = !user;
            if (!user) {
                if (!fresh) throw bad('No account has that email yet');
                user = await tx.user.create({
                    data: { email: mail, username: mail.split('@')[0].slice(0, 100), password: fresh.password, first_name: text(fresh.first_name, 'first_name'), last_name: text(fresh.last_name, 'last_name'), email_verified: true, role_id: role.roleId, permission_id: role.permissionId },
                    select: { id: true },
                });
            }
            return { created, ...(await join(tx, user.id, id(company_id, 'company_id'), groupId, m)) };
        });
    },

    /** Decides a request to join (Sites) once; approving joins the person with the app's role, in the same step. */
    'joinRequest.decide': async ({ id: requestId, status, decided_by_id, grant }) => {
        if (status !== 'approved' && status !== 'rejected') throw bad('status: approved or rejected');
        return prisma.$transaction(async (tx) => {
            const reqId = id(requestId, 'id');
            const { count } = await tx.joinRequest.updateMany({ where: { id: reqId, status: 'pending' }, data: { status, decided_by_id: id(decided_by_id, 'decided_by_id'), decided_at: new Date() } });
            if (!count) throw Object.assign(new Error('This request was already decided'), { status: 409 });
            const req = await tx.joinRequest.findUniqueOrThrow({ where: { id: reqId }, select: { user_id: true, company_id: true, group_id: true } });
            if (status === 'rejected') return { user_id: req.user_id, member_id: null, member_branch_ids: [] };
            if (!grant) throw bad('grant is required to approve');
            return join(tx, req.user_id, req.company_id, req.group_id, grant);
        });
    },

    /** Another app's switches in a company's settings, merged here so a stale copy never undoes someone else's change. */
    'company.setSettings': async ({ company_id, settings }) => {
        const keys = Object.keys(settings ?? {});
        const other = keys.find((k) => !APP_SETTINGS.has(k));
        if (!keys.length || other) throw bad(`Not a setting an app may change: ${other ?? '(none given)'}`);
        const cid = id(company_id, 'company_id');
        return prisma.$transaction(async (tx) => {
            const c = await tx.company.findUniqueOrThrow({ where: { id: cid }, select: { settings: true } });
            await tx.company.update({ where: { id: cid }, data: { settings: { ...((c.settings as Record<string, unknown>) ?? {}), ...settings } } });
            return true;
        });
    },

    /**
     * Another app's password check (the POS's manager approval): the passwords and the login lockout stay admin's.
     * `via` marks the attempts; the asking app sets its own limits. The user's id when right, a 400 otherwise.
     */
    'password.check': async ({ login: rawLogin, password, via, max_attempts, lock_minutes }) => {
        const login = text(rawLogin, 'login', 200);
        if (typeof password !== 'string' || !password) throw bad('password is required');
        const max = Math.min(20, Math.max(1, Number(max_attempts) || 5)), minutes = Math.min(1440, Math.max(1, Number(lock_minutes) || 15));
        const locked = await prisma.securityLoginLock.findFirst({ where: { email: login, locked_until: { gt: new Date() } } });
        if (locked) throw bad('Too many wrong passwords for this login. Try again later.');
        const user = await prisma.user.findFirst({ where: { OR: [{ email: login }, { username: login }] }, select: { id: true, password: true } });
        const ok = !!user?.password && await bcrypt.compare(password, user.password);
        const ip = typeof via === 'string' ? via.slice(0, 100) : null;
        await prisma.securityLoginAttempt.create({ data: { email: login, user_id: user?.id ?? null, ip_address: ip, is_success: ok } }).catch(() => {});
        if (ok) return { user_id: user!.id };
        const fails = await prisma.securityLoginAttempt.count({ where: { email: login, is_success: false, created_at: { gte: new Date(Date.now() - minutes * 60_000) } } }).catch(() => 0);
        if (fails >= max) await prisma.securityLoginLock.create({ data: { email: login, user_id: user?.id ?? null, locked_until: new Date(Date.now() + minutes * 60_000) } }).catch(() => {});
        throw bad('Wrong login or password');
    },
    /** The default email or SMS provider, for the apps on their own database (providers/registry.ts): credentials stay sealed */
    'integration.default': async ({ kind }) => {
        if (kind !== 'email' && kind !== 'sms') throw bad('kind: email or sms');
        return prisma.integrationProvider.findFirst({ where: { kind, is_active: true, is_default: true }, select: { provider: true, credentials: true, config: true } });
    },
    /** HR's LinkedIn connection for a company: its sealed credentials, as HR saved them, and whether it is on. */
    'integration.find': async (input) => {
        const { row } = await integration(input);
        return row && { credentials: row.credentials, is_active: row.is_active };
    },
    'integration.save': async ({ credentials, display_name, ...key }) => {
        const { kind, provider, tenant, row } = await integration(key);
        if (typeof credentials !== 'string' || !credentials) throw bad('credentials are required');
        const data = { credentials, is_active: true, display_name: text(display_name, 'display_name') };
        if (row) await prisma.integrationProvider.update({ where: { id: row.id }, data });
        else await prisma.integrationProvider.create({ data: { kind, provider, config: { tenant_id: tenant }, ...data } });
        return true;
    },
    'integration.disable': async (input) => {
        const { row } = await integration(input);
        if (row) await prisma.integrationProvider.update({ where: { id: row.id }, data: { is_active: false } });
        return true;
    },

    /** The family app's Guardian role and its Family permission (prisma/seed.ts), for the Binder's family invites. */
    'family.guardianRole': async () => {
        const role = await prisma.securityRole.findFirst({ where: { name: 'Guardian', company_id: null, group: { domain: 'family' } }, select: { id: true, group_id: true } });
        const link = role && await prisma.securityPermissionRole.findFirst({ where: { role_id: role.id, permission: { name: 'Family', is_active: true } }, select: { permission_id: true } });
        if (!role?.group_id || !link) throw bad("The family app isn't set up yet: run the seed (prisma/seed.ts)");
        return { role_id: role.id, group_id: role.group_id, permission_id: link.permission_id };
    },
};
