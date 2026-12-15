// Password reset (docs/BINDER-PLAN.md W7; mockup #35, #97). The answer is the same whether or not the email has an
// account, so nobody can find out who uses the app. The link works once, for 30 minutes; the token is stored hashed.
// A reset signs out every session (2-step is asked again at the next sign-in) and emails "your password was changed".
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import prisma from '../../lib/prisma.js';
import { config } from '../../config/index.js';
import { resolveDriver, type EmailDriver } from '../providers/registry.js';
import { assertPasswordAllowed, recordPasswordHash, revokeSessions } from './security.js';

export const RESET_MINUTES = 30;
/** One email per address per minute, at most. */
export const RESEND_SECONDS = 60;
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function mail(to: string, subject: string, html: string) {
    const mailer = await resolveDriver<EmailDriver>('email');
    await mailer.send({ to, subject, html });
}

/** Always resolves true. Sends a link only to an active account, and not twice within a minute. */
export async function requestPasswordReset(email: string): Promise<true> {
    const address = String(email ?? '').trim().toLowerCase().slice(0, 200);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) return true;
    const user = await prisma.user.findUnique({ where: { email: address }, select: { id: true, email: true, is_active: true } });
    if (!user || user.is_active !== 1) return true;
    const recent = await prisma.securityUserPasswordReset.findFirst({ where: { user_id: user.id, is_active: 1, created_at: { gt: new Date(Date.now() - RESEND_SECONDS * 1000) } } });
    const site = config.corsOrigin[0];
    if (recent || !site) return true;
    const token = crypto.randomBytes(32).toString('base64url');
    await prisma.$transaction([
        prisma.securityUserPasswordReset.updateMany({ where: { user_id: user.id, is_active: 1 }, data: { is_active: 0 } }),
        prisma.securityUserPasswordReset.create({ data: { user_id: user.id, email: user.email, reset_token: sha256(token), is_active: 1 } }),
    ]);
    // The email carries no learner details, so it's safe even if forwarded (#97).
    await mail(user.email, 'Reset your password', `<p>Someone asked to reset the password for this account. The link works for ${RESET_MINUTES} minutes.</p>
        <p><a href="${esc(`${site}/reset-password?token=${token}`)}">Reset password</a></p>
        <p>Didn't ask? Ignore this: your password stays the same.</p>`).catch((e) => console.error('[auth] reset email', e?.message ?? e));
    return true;
}

/** Sets the new password with the emailed token, then signs out every session. */
export async function resetPassword(token: string, password: string): Promise<true> {
    const row = await prisma.securityUserPasswordReset.findFirst({ where: { reset_token: sha256(String(token ?? '')), is_active: 1, created_at: { gt: new Date(Date.now() - RESET_MINUTES * 60_000) } } });
    const user = row?.user_id ? await prisma.user.findUnique({ where: { id: row.user_id }, select: { id: true, email: true, password: true, is_active: true } }) : null;
    if (!row || !user || user.is_active !== 1) throw new Error('This reset link has expired or was already used. Ask for a new one.');
    await assertPasswordAllowed(String(password ?? ''), { userId: user.id, currentHash: user.password });
    const hash = await bcrypt.hash(String(password), 10);
    const { count } = await prisma.securityUserPasswordReset.updateMany({ where: { id: row.id, is_active: 1 }, data: { is_active: 0 } });
    if (!count) throw new Error('This reset link has expired or was already used. Ask for a new one.');
    await prisma.user.update({ where: { id: user.id }, data: { password: hash } });
    if (user.password) await recordPasswordHash(user.id, user.password);
    await revokeSessions(user.id);
    await mail(user.email, 'Your password was changed', `<p>The password for this account was just changed.</p><p>If this wasn't you, contact the school office now.</p>`).catch(() => {});
    return true;
}
