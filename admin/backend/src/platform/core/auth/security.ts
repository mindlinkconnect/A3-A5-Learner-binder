/**
 * Account security every app shares (docs/SECURITY-PHASES.md, phase S1):
 * - sessions: each sign-in is a SecurityLogin row and the token carries its id (`sid`), so one device, every other
 *   device, or a lost tablet can be signed out, and a password change ends the other sessions;
 * - a company rule that people from a rank up must use 2FA (Company settings.require_2fa_min_rank);
 * - one-time backup codes for a lost second factor.
 */
import { createHash, randomBytes } from 'node:crypto';
import { verifySync } from 'otplib';
import { signSession } from '../../lib/session-token.js';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import prisma from '../../lib/prisma.js';
import { COPIES, refreshCopy } from '../replica/index.js';
import { thisApp } from '../requests/index.js';

// ---------- sessions ----------

const DEFAULT_SESSION_HOURS = 168;
/** How often a live session's last_seen_at is written; reads in between don't touch the row. */
const TOUCH_MS = 5 * 60_000;

async function sessionHours(): Promise<number> {
    const row = await prisma.authPolicy.findUnique({ where: { id: 'singleton' }, select: { session_hours: true } }).catch(() => null);
    return row?.session_hours ?? DEFAULT_SESSION_HOURS;
}

/** Starts a session for a sign-in and returns its token. `extra` claims (chatRole, role_id) ride along as before. */
export async function issueSession(userId: string, req: Request | null | undefined, extra: Record<string, unknown> = {}): Promise<string> {
    const hours = await sessionHours();
    const ip = req ? (req.ip ?? req.socket?.remoteAddress ?? null) : null;
    const agent = String(req?.headers?.['user-agent'] ?? '').slice(0, 255) || null;
    // S1.7: the user has signed in before, but never from this device — flags read before the row below exists.
    const [sameDevice, anyBefore] = await Promise.all([
        prisma.securityLogin.findFirst({ where: { user_id: userId, ip_address: ip, user_agent: agent }, select: { id: true } }).catch(() => null),
        prisma.securityLogin.findFirst({ where: { user_id: userId }, select: { id: true } }).catch(() => null),
    ]);
    const session = await prisma.securityLogin.create({
        data: {
            user_id: userId,
            ip_address: ip,
            user_agent: agent,
            last_seen_at: new Date(),
            expires_at: new Date(Date.now() + hours * 3_600_000),
        },
    });
    if (!sameDevice && anyBefore) {
        void prisma.user.findUnique({ where: { id: userId }, select: { email: true } })
            .then((u: any) => sendSecurityAlert(u?.email, 'New sign-in to your account',
                `Your account was just signed in from a new device${agent ? ` (${agent})` : ''}${ip ? ` at ${ip}` : ''}.`))
            .catch(() => {});
    }
    return signSession({ ...extra, id: userId, sid: session.id }, `${hours}h`);
}

/**
 * The session a token's claims point at, while it is live (not signed out, not expired), else null.
 * Tokens from before sessions existed carry no sid and are refused, so everyone signs in once after this ships.
 */
export async function liveSession(claims: { id: string; sid?: string } | null) {
    if (!claims?.sid) return null;
    let session = await prisma.securityLogin.findUnique({ where: { id: claims.sid } });
    // On its own database the sessions are a copy that hears of a new sign-in a moment late: ask the owner now.
    if (!session && process.env.OWN_DATABASE === 'on' && thisApp.name && thisApp.name !== COPIES.SecurityLogin.owner) {
        await Promise.all([refreshCopy('SecurityLogin', [{ id: claims.sid }]), refreshCopy('User', [{ id: claims.id }])]).catch(() => {});
        session = await prisma.securityLogin.findUnique({ where: { id: claims.sid } });
    }
    if (!session || session.user_id !== claims.id || session.revoked_at) return null;
    if (!session.expires_at || session.expires_at <= new Date()) return null;
    if (!session.last_seen_at || Date.now() - +session.last_seen_at > TOUCH_MS) {
        await prisma.securityLogin.update({ where: { id: session.id }, data: { last_seen_at: new Date() } }).catch(() => {});
    }
    return session;
}

/** Signs out a user's sessions: just `only`, or all but `except`, or all. Returns how many were live. */
export async function revokeSessions(userId: string, opts: { only?: string; except?: string | null } = {}): Promise<number> {
    const { count } = await prisma.securityLogin.updateMany({
        where: {
            user_id: userId,
            revoked_at: null,
            ...(opts.only ? { id: opts.only } : opts.except ? { id: { not: opts.except } } : {}),
        },
        data: { revoked_at: new Date() },
    });
    return count;
}

// ---------- required 2FA per company ----------

/** The lowest rank that must use 2FA, from a company's settings; null when the company doesn't require it. */
export function twoFaMinRank(settings: unknown): number | null {
    const v = (settings as any)?.require_2fa_min_rank;
    return Number.isInteger(v) && v >= 0 && v <= 100 ? v : null;
}

const policyCache = new Map<string, { at: number; min: number | null }>();
export async function companyTwoFaMinRank(companyId: string | null | undefined): Promise<number | null> {
    if (!companyId) return null;
    const hit = policyCache.get(companyId);
    if (hit && Date.now() - hit.at < 30_000) return hit.min;
    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { settings: true } });
    const min = twoFaMinRank(company?.settings);
    policyCache.set(companyId, { at: Date.now(), min });
    return min;
}

type RankedUser = { two_fa_enabled?: boolean | null; permission?: { hierarchy_rank?: unknown } | null } | null | undefined;

/** Whether the active company requires 2FA for this user's rank (whether or not they have it on). */
export async function twoFaRequired(user: RankedUser, companyId: string | null | undefined): Promise<boolean> {
    if (!user) return false;
    // The company's own rule, else the platform's (Settings > Auth Policy).
    const min = (await companyTwoFaMinRank(companyId)) ?? (await twoFaPolicy()).require_2fa_min_rank;
    return min != null && Number(user.permission?.hierarchy_rank ?? 0) >= min;
}

/** Whether the user must turn 2FA on before they can do anything but manage their own account. */
export async function mustSetUpTwoFa(user: RankedUser, companyId: string | null | undefined): Promise<boolean> {
    return !!user && !user.two_fa_enabled && (await twoFaRequired(user, companyId));
}

/** Saves the company's rule; null switches it off. */
export async function setCompanyTwoFaMinRank(companyId: string, min: number | null): Promise<number | null> {
    if (min != null && (!Number.isInteger(min) || min < 0 || min > 100)) throw new Error('Pick a rank from 0 to 100, or switch the rule off');
    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { settings: true } });
    const settings: Record<string, unknown> = { ...((company?.settings as object) ?? {}) };
    if (min == null) delete settings.require_2fa_min_rank; else settings.require_2fa_min_rank = min;
    await prisma.company.update({ where: { id: companyId }, data: { settings: settings as any } });
    policyCache.delete(companyId);
    return min;
}

// ---------- backup codes ----------

export const BACKUP_CODE_COUNT = 10;

// ---------- the platform's two-step sign-in settings (Settings > Auth Policy) ----------
export type TwoFaPolicy = { allow_totp: boolean; allow_email_2fa: boolean; allow_email_fallback: boolean; backup_code_count: number; require_2fa_min_rank: number | null };
export const DEFAULT_TWO_FA_POLICY: TwoFaPolicy = { allow_totp: true, allow_email_2fa: true, allow_email_fallback: true, backup_code_count: BACKUP_CODE_COUNT, require_2fa_min_rank: null };
let policyHit: { at: number; p: TwoFaPolicy } | null = null;
/** The settings, read at most every 30 seconds (each sign-in asks). An older database without them gets the defaults. */
export async function twoFaPolicy(): Promise<TwoFaPolicy> {
    if (policyHit && Date.now() - policyHit.at < 30_000) return policyHit.p;
    const row: any = await prisma.authPolicy.findUnique({ where: { id: 'singleton' } }).catch(() => null);
    const p: TwoFaPolicy = {
        allow_totp: row?.allow_totp ?? true, allow_email_2fa: row?.allow_email_2fa ?? true, allow_email_fallback: row?.allow_email_fallback ?? true,
        backup_code_count: Number.isInteger(row?.backup_code_count) ? Math.min(20, Math.max(5, row.backup_code_count)) : BACKUP_CODE_COUNT,
        require_2fa_min_rank: Number.isInteger(row?.require_2fa_min_rank) ? row.require_2fa_min_rank : null,
    };
    policyHit = { at: Date.now(), p };
    return p;
}
/** After the administrator saves the settings, so they apply at once. */
export const forgetTwoFaPolicy = () => { policyHit = null; };
/** Refuses setting up a 2-step method the administrator has turned off. */
export async function assertTwoFaMethodAllowed(method: 'totp' | 'email') {
    const p = await twoFaPolicy();
    if (method === 'totp' && !p.allow_totp) throw new Error('The authenticator app is turned off for this platform. Use email codes, or ask an administrator.');
    if (method === 'email' && !p.allow_email_2fa) throw new Error('Email codes are turned off for this platform. Use an authenticator app, or ask an administrator.');
}
const normalise = (code: string) => code.replace(/[^a-z0-9]/gi, '').toLowerCase();
const hashCode = (code: string) => createHash('sha256').update(normalise(code)).digest('hex');
/** A typed code that isn't a 6-digit authenticator or email code is taken as a backup code (xxxx-xxxx-xxxx). */
export const looksLikeBackupCode = (code: string) => /^[a-f0-9]{12}$/.test(normalise(code));

/** Replaces the user's backup codes with fresh ones and returns them. They are shown once; only a hash is kept. */
export async function newBackupCodes(userId: string): Promise<string[]> {
    const codes = Array.from({ length: (await twoFaPolicy()).backup_code_count }, () => randomBytes(6).toString('hex').replace(/(.{4})(?=.)/g, '$1-'));
    await prisma.$transaction(async (tx: any) => {
        await tx.twoFaBackupCode.deleteMany({ where: { user_id: userId } });
        await tx.twoFaBackupCode.createMany({ data: codes.map((c) => ({ user_id: userId, code_hash: hashCode(c) })) });
    });
    return codes;
}

/** Uses up one backup code; false when it is wrong or already used. */
export async function useBackupCode(userId: string, code: string): Promise<boolean> {
    if (!looksLikeBackupCode(code)) return false;
    const row = await prisma.twoFaBackupCode.findFirst({ where: { user_id: userId, code_hash: hashCode(code), used_at: null } });
    if (!row) return false;
    // Two sign-ins racing with the same code: only one flips it.
    const { count } = await prisma.twoFaBackupCode.updateMany({ where: { id: row.id, used_at: null }, data: { used_at: new Date() } });
    return count === 1;
}

export const backupCodesLeft = (userId: string) => prisma.twoFaBackupCode.count({ where: { user_id: userId, used_at: null } });
export const clearBackupCodes = (userId: string) => prisma.twoFaBackupCode.deleteMany({ where: { user_id: userId } });

// ---------- trusted devices (mockup "Trust this device for 30 days") ----------

export const TRUSTED_DEVICE_DAYS = 30;

/** The user's trust for this IP while it is younger than TRUSTED_DEVICE_DAYS; else null and 2FA is asked again. */
export async function liveTrustedIp(userId: string, ip: string) {
    const row = await prisma.userTrustedIp.findUnique({ where: { user_id_ip_address: { user_id: userId, ip_address: ip } } });
    if (!row) return null;
    const granted = row.created_at ?? row.last_seen;
    return granted && Date.now() - +granted < TRUSTED_DEVICE_DAYS * 86_400_000 ? row : null;
}

/** Trusts (or re-trusts) this IP for TRUSTED_DEVICE_DAYS from now. */
export async function trustIp(userId: string, ip: string, label = 'Trusted after 2FA'): Promise<void> {
    const now = new Date();
    await prisma.userTrustedIp.upsert({
        where: { user_id_ip_address: { user_id: userId, ip_address: ip } },
        update: { last_seen: now, created_at: now },
        create: { user_id: userId, ip_address: ip, label },
    });
}

// ---------- password policy (S1.5, mockup "Change password") ----------

export const MIN_PASSWORD_LENGTH = 10;
export const PASSWORD_HISTORY_KEPT = 5;

/**
 * True when the password shows up in the Have I Been Pwned leak corpus. k-anonymity: only the hash's first
 * 5 characters leave the server. Network trouble never blocks the change (fail open).
 */
export async function isLeakedPassword(password: string): Promise<boolean> {
    try {
        const sha1 = createHash('sha1').update(password).digest('hex').toUpperCase();
        const res = await fetch(`https://api.pwnedpasswords.com/range/${sha1.slice(0, 5)}`, { signal: AbortSignal.timeout(3000) });
        return res.ok && (await res.text()).includes(sha1.slice(5));
    } catch {
        return false;
    }
}

/** Refuses a password that is too short, one of the user's last PASSWORD_HISTORY_KEPT, or found in known leaks. */
export async function assertPasswordAllowed(password: string, prior?: { userId: string; currentHash?: string | null }): Promise<void> {
    if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`Choose a password of at least ${MIN_PASSWORD_LENGTH} characters`);
    if (password.length > 200) throw new Error('That password is too long');
    if (prior && (await isRecentPassword(password, prior))) throw new Error(`Pick a password that isn't one of your last ${PASSWORD_HISTORY_KEPT}`);
    if (await isLeakedPassword(password)) throw new Error('That password appears in known data leaks. Pick a different one.');
}
/** The current password or one of the last PASSWORD_HISTORY_KEPT. */
export async function isRecentPassword(password: string, prior: { userId: string; currentHash?: string | null }): Promise<boolean> {
    const history = await prisma.securityPasswordHistory.findMany({
        where: { user_id: prior.userId }, orderBy: { created_at: 'desc' }, take: PASSWORD_HISTORY_KEPT,
    });
    const hashes = [prior.currentHash, ...history.map((h: any) => h.password_hash)].filter(Boolean) as string[];
    for (const hash of hashes) if (await bcrypt.compare(password, hash)) return true;
    return false;
}

/**
 * Binder #57: the change-password rules, checked while the person types. The history rule answers only with the right
 * current password, so a borrowed session can't use this to test guesses at past or present passwords. Nothing is saved.
 */
export async function checkNewPassword(user: { id: string; password?: string | null }, current: string, next: string) {
    const currentOk = !!current && !!user.password && (await bcrypt.compare(current, user.password));
    return {
        min_length: MIN_PASSWORD_LENGTH, history_kept: PASSWORD_HISTORY_KEPT,
        length_ok: next.length >= MIN_PASSWORD_LENGTH && next.length <= 200,
        current_ok: currentOk,
        history_ok: currentOk ? !(await isRecentPassword(next, { userId: user.id, currentHash: user.password })) : null,
        leak_ok: next.length >= MIN_PASSWORD_LENGTH ? !(await isLeakedPassword(next)) : null,
    };
}

/** Remembers a retired hash, keeping only the newest PASSWORD_HISTORY_KEPT per user. */
export async function recordPasswordHash(userId: string, hash: string): Promise<void> {
    await prisma.securityPasswordHistory.create({ data: { user_id: userId, password_hash: hash } });
    const keep = await prisma.securityPasswordHistory.findMany({
        where: { user_id: userId }, orderBy: { created_at: 'desc' }, take: PASSWORD_HISTORY_KEPT, select: { id: true },
    });
    await prisma.securityPasswordHistory.deleteMany({ where: { user_id: userId, id: { notIn: keep.map((k: any) => k.id) } } });
}

// ---------- security alert emails (S1.7) ----------

/** Emails the user about an account security change. Mail trouble never blocks the change itself. */
export async function sendSecurityAlert(email: string | null | undefined, subject: string, text: string): Promise<void> {
    if (!email) return;
    try {
        const { resolveDriver } = await import('../providers/registry.js');
        const mailer = await resolveDriver<{ send(mail: { to: string; subject: string; html: string }): Promise<unknown> }>('email');
        await mailer.send({
            to: email, subject,
            html: `<p>${text}</p><p>If this wasn't you, change your password and sign out your other devices (Profile → Sessions).</p>`,
        });
    } catch (e: any) {
        console.log(`[security] Alert email to ${email} failed: ${e?.message}`);
    }
}

// ---------- step-up re-check (SECURITY-PHASES S1.4) ----------

/** How long a re-check counts: sensitive actions within this window don't ask again. */
export const STEP_UP_MS = 5 * 60_000;
/** The message the UI recognises: it asks for the password (and code) and retries the action. */
export const STEP_UP_REQUIRED = 'STEP_UP_REQUIRED: Confirm it is you to continue.';

/**
 * The person re-enters their password, plus a code when they use an authenticator app (or a backup code), and this
 * session is marked as re-checked. Wrong answers count like failed sign-ins would: they just fail.
 */
export async function stepUp(userId: string, sessionId: string | null | undefined, password: string, code?: string | null) {
    if (!sessionId) throw new Error('Sign in again to continue');
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { password: true, two_fa_enabled: true, two_fa_method: true, totp_secret: true } });
    if (!user?.password || !(await bcrypt.compare(String(password ?? ''), user.password))) throw new Error('That password is not right');
    if (user.two_fa_enabled && user.two_fa_method === 'totp' && user.totp_secret) {
        const c = String(code ?? '').trim();
        const ok = (/^\d{6}$/.test(c) && verifySync({ token: c, secret: user.totp_secret, strategy: 'totp' }).valid) || (looksLikeBackupCode(c) && (await useBackupCode(userId, c)));
        if (!ok) throw new Error('Enter the code from your authenticator app, or a backup code');
    }
    const { count } = await prisma.securityLogin.updateMany({ where: { id: sessionId, user_id: userId, revoked_at: null }, data: { stepped_up_at: new Date() } });
    if (!count) throw new Error('Sign in again to continue');
    return true;
}

/** For sensitive actions: passes only when this session was re-checked within the last five minutes. */
export async function requireStepUp(sessionId: string | null | undefined, now = Date.now()) {
    const read = () => (sessionId ? prisma.securityLogin.findUnique({ where: { id: sessionId }, select: { stepped_up_at: true, revoked_at: true } }) : null);
    const fresh = (row: Awaited<ReturnType<typeof read>>) => !!row && !row.revoked_at && !!row.stepped_up_at && now - +row.stepped_up_at <= STEP_UP_MS;
    if (fresh(await read())) return;
    // On its own database the re-check (written by admin) reaches the copy by event: ask the owner before refusing.
    if (sessionId && process.env.OWN_DATABASE === 'on' && thisApp.name && thisApp.name !== COPIES.SecurityLogin.owner) {
        await refreshCopy('SecurityLogin', [{ id: sessionId }]).catch(() => {});
        if (fresh(await read())) return;
    }
    throw new Error(STEP_UP_REQUIRED);
}

