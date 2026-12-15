import prisma from '../../platform/lib/prisma.js';
import { requireRank, j, Ctx } from '../../platform/modules/_shared.js';
import { emitAudit } from '../../platform/core/audit/emit.js';
import { forgetTwoFaPolicy } from '../../platform/core/auth/security.js';
import { UI_LANGUAGES, enabledFrom, forgetLanguageOptions } from '../../platform/core/auth/language.js';
// Platform-wide settings pages (/settings/*). The tables have no company, so Super Administrator only.
// The public sides stay elsewhere: captchaProviders (signup form) in graphql/, /auth/config (login buttons) in rest/.
export const adminSettingsTypeDefs = `
  type AuthPolicyT {
    id: ID!
    max_login_attempts: Int!
    lockout_minutes: Int!
    "JWT lifetime in hours"
    session_hours: Int!
    allow_signup: Boolean!
    "Two-step sign-in: methods people may set up, the email fallback, backup codes each, and the rank it's required from"
    allow_totp: Boolean!
    allow_email_2fa: Boolean!
    allow_email_fallback: Boolean!
    backup_code_count: Int!
    require_2fa_min_rank: Int
  }
  type OAuthProvider {
    id: String!
    provider: OAuthProviderType!
    enabled: Boolean!
  }
  "Platform-wide defaults (/settings/general)"
  type PlatformSettingsT {
    "IANA timezone a new company starts with, e.g. Asia/Manila"
    company_timezone: String!
    "UI languages people may choose; every shipped one when none are set"
    enabled_languages: [String!]!
    "What new accounts and the sign-in page start in"
    default_language: String!
  }
  extend type Query {
    authPolicy: AuthPolicyT!
    platformSettings: PlatformSettingsT!
    oauthProviders: [OAuthProvider!]!
  }
  extend type Mutation {
    updateAuthPolicy(max_login_attempts: Int, lockout_minutes: Int, session_hours: Int, allow_signup: Boolean, allow_totp: Boolean, allow_email_2fa: Boolean, allow_email_fallback: Boolean, backup_code_count: Int, require_2fa_min_rank: Int, clear_2fa_min_rank: Boolean): AuthPolicyT!
    updatePlatformSettings(company_timezone: String, enabled_languages: [String!], default_language: String): PlatformSettingsT!
    upsertOAuthProvider(provider: OAuthProviderType!, enabled: Boolean!): OAuthProvider!
    "Only one captcha can be on: enabling one turns the others off"
    upsertCaptchaProvider(provider: CaptchaProviderType!, enabled: Boolean!): CaptchaProvider!
    updateCustomerServiceSettings(view_role_ids: [String!]!, transfer_role_ids: JSON!): CustomerServiceSettings!
  }
`;
export const DEFAULT_AUTH_POLICY = { max_login_attempts: 5, lockout_minutes: 15, session_hours: 168, allow_signup: true, allow_totp: true, allow_email_2fa: true, allow_email_fallback: true, backup_code_count: 10, require_2fa_min_rank: null as number | null };
export async function loadAuthPolicy() {
    const row = await prisma.authPolicy.findUnique({ where: { id: 'singleton' } }).catch(() => null);
    return row ?? { id: 'singleton', ...DEFAULT_AUTH_POLICY };
}
/** An IANA timezone name the runtime knows (Asia/Manila, UTC, …). */
export function isTimezone(tz: unknown): tz is string {
    if (typeof tz !== 'string' || !tz.trim()) return false;
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}
export async function loadPlatformSettings() {
    const row = await prisma.platformSettings.findUnique({ where: { id: 'singleton' } }).catch(() => null);
    const r: any = row ?? { id: 'singleton', company_timezone: 'UTC', enabled_languages: null, default_language: 'en' };
    const enabled = enabledFrom(r.enabled_languages);
    return { ...r, enabled_languages: enabled, default_language: enabled.includes(r.default_language) ? r.default_language : enabled[0] };
}
/** The timezone a new company starts with. */
export const defaultCompanyTimezone = async () => (await loadPlatformSettings()).company_timezone;
const admin = (ctx: Ctx) => requireRank(ctx, 100);
export const adminSettingsResolvers = {
    Query: {
        authPolicy: async (_: unknown, __: unknown, ctx: Ctx) => {
            admin(ctx);
            return j(loadAuthPolicy());
        },
        platformSettings: async (_: unknown, __: unknown, ctx: Ctx) => {
            admin(ctx);
            return j(loadPlatformSettings());
        },
        oauthProviders: async (_: unknown, __: unknown, ctx: Ctx) => {
            admin(ctx);
            return prisma.oAuthProvider.findMany({ orderBy: { provider: 'asc' } });
        },
    },
    Mutation: {
        updateAuthPolicy: async (_: unknown, args: any, ctx: Ctx) => {
            const user = admin(ctx);
            for (const [key, min] of [['max_login_attempts', 1], ['lockout_minutes', 1], ['session_hours', 1]] as const) {
                if (args[key] != null && (!Number.isInteger(args[key]) || args[key] < min)) throw new Error(`${key} must be a positive integer`);
            }
            const data = {
                ...(args.max_login_attempts != null ? { max_login_attempts: args.max_login_attempts } : {}),
                ...(args.lockout_minutes != null ? { lockout_minutes: args.lockout_minutes } : {}),
                ...(args.session_hours != null ? { session_hours: args.session_hours } : {}),
                ...(args.allow_signup != null ? { allow_signup: args.allow_signup } : {}),
                ...(args.allow_totp != null ? { allow_totp: args.allow_totp } : {}),
                ...(args.allow_email_2fa != null ? { allow_email_2fa: args.allow_email_2fa } : {}),
                ...(args.allow_email_fallback != null ? { allow_email_fallback: args.allow_email_fallback } : {}),
                ...(args.backup_code_count != null ? { backup_code_count: args.backup_code_count } : {}),
                ...(args.require_2fa_min_rank != null ? { require_2fa_min_rank: args.require_2fa_min_rank } : args.clear_2fa_min_rank ? { require_2fa_min_rank: null } : {}),
            };
            // Someone must be able to sign in with 2-step: at least one method stays on.
            const cur = await loadAuthPolicy() as any;
            if ((data.allow_totp ?? cur.allow_totp ?? true) === false && (data.allow_email_2fa ?? cur.allow_email_2fa ?? true) === false) throw new Error('Keep at least one two-step method on');
            if (data.backup_code_count != null && (!Number.isInteger(data.backup_code_count) || data.backup_code_count < 5 || data.backup_code_count > 20)) throw new Error('Backup codes: 5 to 20 each');
            if (data.require_2fa_min_rank != null && (!Number.isInteger(data.require_2fa_min_rank) || data.require_2fa_min_rank < 0 || data.require_2fa_min_rank > 100)) throw new Error('Pick a rank from 0 to 100');
            const row = await prisma.authPolicy.upsert({
                where: { id: 'singleton' },
                update: data,
                create: { id: 'singleton', ...DEFAULT_AUTH_POLICY, ...data },
            });
            forgetTwoFaPolicy();
            await emitAudit({ actor: user, action: 'update', entity: 'AuthPolicy', entity_id: row.id, target_label: 'Login & session policy', route_path: '/settings/security' });
            return j(Promise.resolve(row));
        },
        updatePlatformSettings: async (_: unknown, args: { company_timezone?: string | null; enabled_languages?: string[] | null; default_language?: string | null }, ctx: Ctx) => {
            const user = admin(ctx);
            const data: Record<string, unknown> = {};
            if (args.company_timezone != null) {
                const tz = String(args.company_timezone).trim();
                if (!isTimezone(tz)) throw new Error(`"${tz}" isn't a timezone; use a name like Asia/Manila`);
                data.company_timezone = tz;
            }
            // Languages: only shipped ones, at least one, and the default among them.
            const cur = await loadPlatformSettings();
            const enabled: string[] = args.enabled_languages != null ? args.enabled_languages.map((l) => String(l).toLowerCase()) : cur.enabled_languages;
            if (args.enabled_languages != null) {
                const unknown = enabled.filter((l) => !(UI_LANGUAGES as readonly string[]).includes(l));
                if (unknown.length) throw new Error(`Not a language the apps ship: ${unknown.join(', ')}`);
                if (!enabled.length) throw new Error('Keep at least one language on');
                data.enabled_languages = UI_LANGUAGES.filter((l) => enabled.includes(l));
            }
            const def = args.default_language != null ? String(args.default_language).toLowerCase() : cur.default_language;
            if (!enabled.includes(def)) throw new Error('The default language must be one of the languages that are on');
            if (args.default_language != null || args.enabled_languages != null) data.default_language = def;
            const row = await prisma.platformSettings.upsert({ where: { id: 'singleton' }, update: data, create: { id: 'singleton', company_timezone: 'UTC', ...data } });
            forgetLanguageOptions();
            await emitAudit({ actor: user, action: 'update', entity: 'PlatformSettings', entity_id: row.id, target_label: `Platform settings: ${Object.keys(data).join(', ')}`, route_path: '/settings/general' });
            return j(loadPlatformSettings());
        },
        upsertOAuthProvider: async (_: unknown, { provider, enabled }: { provider: any; enabled: boolean }, ctx: Ctx) => {
            const user = admin(ctx);
            const row = await prisma.oAuthProvider.upsert({ where: { provider }, update: { enabled }, create: { provider, enabled } });
            await emitAudit({ actor: user, action: 'update', entity: 'OAuthProvider', entity_id: row.id, target_label: `OAuth: ${provider} ${enabled ? 'on' : 'off'}`, route_path: '/settings/oauth' });
            return row;
        },
        upsertCaptchaProvider: async (_: unknown, { provider, enabled }: { provider: any; enabled: boolean }, ctx: Ctx) => {
            const user = admin(ctx);
            const row = await prisma.$transaction(async (tx) => {
                if (enabled) await tx.captchaProvider.updateMany({ data: { enabled: false } });
                return tx.captchaProvider.upsert({ where: { provider }, update: { enabled }, create: { provider, enabled } });
            });
            await emitAudit({ actor: user, action: 'update', entity: 'CaptchaProvider', entity_id: row.id, target_label: `Captcha: ${provider} ${enabled ? 'on' : 'off'}`, route_path: '/settings/captcha' });
            return row;
        },
        updateCustomerServiceSettings: async (_: unknown, { view_role_ids, transfer_role_ids }: { view_role_ids: string[]; transfer_role_ids: unknown }, ctx: Ctx) => {
            const user = admin(ctx);
            if (!transfer_role_ids || typeof transfer_role_ids !== 'object' || Array.isArray(transfer_role_ids)) throw new Error('transfer_role_ids must be an object of role id → role ids');
            const view = [...new Set(view_role_ids)];
            const transfer = Object.fromEntries(Object.entries(transfer_role_ids).map(([id, to]) => {
                if (!Array.isArray(to)) throw new Error('transfer_role_ids values must be lists of role ids');
                return [id, [...new Set(to.map(String))]];
            }));
            const ids = [...new Set([...view, ...Object.keys(transfer), ...Object.values(transfer).flat()])];
            const found = new Set((await prisma.securityRole.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((r) => r.id));
            const invalid = ids.filter((id) => !found.has(id));
            if (invalid.length) throw new Error(`Invalid role IDs: ${invalid.join(', ')}`);
            const data = { view_role_ids: view, transfer_role_ids: transfer };
            const row = await prisma.customerServiceSettings.upsert({ where: { id: 'singleton' }, update: data, create: { id: 'singleton', ...data } });
            await emitAudit({ actor: user, action: 'update', entity: 'CustomerServiceSettings', entity_id: row.id, target_label: 'Customer support roles', route_path: '/settings/customer-support' });
            return j(Promise.resolve(row));
        },
    },
};
