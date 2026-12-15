// The Binder mobile app's devices (docs/MOBILE-PLAN.md M3): registration on sign-in, the device list, wiping a lost
// tablet (#60) and lock-screen pushes (#95).
// A wipe revokes the session signed in on that device at once, so the tablet can't read anything more; the next time
// the app reaches the server (signed in or not) it learns of the wipe with its device secret and erases its own data.
// Pushes go through Expo's push service with fixed wording only: never a learner's name or what happened, since the
// text passes through Expo and shows on a locked screen.
import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import prisma from '../../db.js';
import { config } from '@tracker/platform/config/index.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { revokeSessions } from '@tracker/platform/core/auth/security.js';
import { sessionClaims } from '@tracker/platform/lib/graphql-context.js';
import { requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, oneOf, rankOf, text } from './service.js';
import { setBinderPush } from '@tracker/platform/lib/notification.js';

const PLATFORMS = ['ios', 'android', 'web'] as const;
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const sameHash = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** The session id inside the caller's own token (Bearer header or cookie). */
function sessionIdOf(ctx: Ctx): string | null {
    const auth = String(ctx.req?.headers?.authorization ?? '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : ctx.req?.cookies?.auth_token;
    return token ? sessionClaims(token)?.sid ?? null : null;
}
const pushToken = (v: unknown) => {
    if (v == null || v === '') return null;
    const t = String(v);
    if (!/^(Exponent|Expo)PushToken\[[\w-]{10,100}\]$/.test(t)) throw new Error("That isn't a push token");
    return t;
};

/**
 * On every sign-in: a new device gets an id and a secret (returned once); a known one (proved by its secret) takes the
 * new person, session and push token. A device waiting to be wiped only hears that it must wipe.
 */
export async function registerDevice(ctx: Ctx, input: any) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const data = {
        user_id: user.id, session_id: sessionIdOf(ctx), push_token: pushToken(input?.push_token),
        name: text(input?.name, 100, 'Device name') ?? 'Tablet', platform: oneOf(input?.platform, PLATFORMS, 'Platform', 'android'), last_seen_at: new Date(),
    };
    if (input?.id && input?.secret) {
        const d = await prisma.binderDevice.findFirst({ where: { id: String(input.id), company_id: companyId } });
        if (d && sameHash(d.secret_hash, sha256(String(input.secret)))) {
            if (d.wipe_requested_at) return { id: d.id, wipe: true };
            // A push token belongs to one person at a time: the last one signed in on the tablet.
            if (data.push_token) await prisma.binderDevice.updateMany({ where: { push_token: data.push_token, id: { not: d.id } }, data: { push_token: null } });
            await prisma.binderDevice.update({ where: { id: d.id }, data });
            return { id: d.id, wipe: false };
        }
    }
    const secret = crypto.randomBytes(32).toString('base64url');
    if (data.push_token) await prisma.binderDevice.updateMany({ where: { push_token: data.push_token }, data: { push_token: null } });
    const d = await prisma.binderDevice.create({ data: { ...data, company_id: companyId, secret_hash: sha256(secret) } });
    return { id: d.id, secret, wipe: false };
}

/** Your own devices; administrators (rank 90) see the school's. */
export async function listDevices(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const all = rankOf(user) >= 90;
    const rows = await prisma.binderDevice.findMany({ where: { company_id: companyId, ...(all ? {} : { user_id: user.id }) }, orderBy: { last_seen_at: 'desc' } });
    const names = new Map((await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.user_id).filter((x): x is string => !!x) } }, select: { id: true, first_name: true, last_name: true, email: true } }))
        .map((u) => [u.id, `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email]));
    return rows.map((d) => ({
        id: d.id, name: d.name, platform: d.platform, user: d.user_id ? names.get(d.user_id) ?? null : null, mine: d.user_id === user.id,
        last_seen_at: d.last_seen_at, push: !!d.push_token, wipe_requested_at: d.wipe_requested_at, wiped_at: d.wiped_at,
    }));
}

/** #60: the device's own user or an administrator. Revokes its session now; it erases its data when it next connects. */
export async function wipeDevice(ctx: Ctx, id: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const d = await prisma.binderDevice.findFirst({ where: { id, company_id: companyId } });
    if (!d || (d.user_id !== user.id && rankOf(user) < 90)) throw new Error('Device not found');
    if (d.wipe_requested_at) return { id: d.id, wipe_requested_at: d.wipe_requested_at };
    const now = new Date();
    await prisma.$transaction(async (tx) => {
        await tx.binderDevice.update({ where: { id: d.id }, data: { wipe_requested_at: now, wipe_requested_by_id: user.id, push_token: null } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderDevice', entity_id: d.id, target_label: `Wipe requested: ${d.name}`, route_path: '/binder/settings' }, tx);
    });
    if (d.user_id && d.session_id) await revokeSessions(d.user_id, { only: d.session_id });
    return { id: d.id, wipe_requested_at: now };
}

// ================= the device's own calls (REST, its id and secret are the credential) =================
export const deviceLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => ipKeyGenerator(req.ip ?? '') });
async function proved(req: Request) {
    const { id, secret } = req.body ?? {};
    if (typeof id !== 'string' || typeof secret !== 'string') return null;
    const d = await prisma.binderDevice.findUnique({ where: { id } });
    return d && sameHash(d.secret_hash, sha256(secret)) ? d : null;
}
/** POST /binder-device/check { id, secret } → { wipe } */
export async function deviceCheckRoute(req: Request, res: Response) {
    const d = await proved(req);
    if (!d) return res.status(404).json({ error: 'Unknown device' });
    await prisma.binderDevice.update({ where: { id: d.id }, data: { last_seen_at: new Date() } });
    res.json({ wipe: !!d.wipe_requested_at && !d.wiped_at });
}
/** POST /binder-device/wiped { id, secret }: the device erased its data. */
export async function deviceWipedRoute(req: Request, res: Response) {
    const d = await proved(req);
    if (!d || !d.wipe_requested_at) return res.status(404).json({ error: 'Unknown device' });
    await prisma.binderDevice.update({ where: { id: d.id }, data: { wiped_at: d.wiped_at ?? new Date(), last_seen_at: new Date() } });
    res.json({ ok: true });
}

// ================= lock-screen pushes (#95) =================
const PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** The only words a push carries. */
export const PUSH_TEXT = { title: 'Education Binder', body: 'You have a new update. Open the app to see it.' };
/** Called by sendNotification for a Binder or family notification to one person. Never throws. */
setBinderPush((userId) => pushToUser(userId));
export async function pushToUser(userId: string) {
    try {
        const devices = await prisma.binderDevice.findMany({ where: { user_id: userId, push_token: { not: null }, wipe_requested_at: null }, select: { push_token: true } });
        if (!devices.length) return;
        await fetch(PUSH_URL, {
            method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(devices.map((d) => ({ to: d.push_token, ...PUSH_TEXT, sound: 'default', priority: 'high' }))),
            signal: AbortSignal.timeout(10_000),
        });
    } catch { /* a push is a nudge: the notification itself is already saved */ }
}

/** GET /binder-app/version (public, no secrets): the oldest app version the server still supports (#93). */
export function appVersionRoute(_req: Request, res: Response) {
    const a = config.binderApp;
    res.json({ min: a.minVersion, update_by: a.updateBy, store: { ios: a.storeIos, android: a.storeAndroid } });
}
