// Settings (docs/BINDER-PLAN.md W7; mockup #25). Display choices (text size, reduced motion, language) live in the
// browser; the daily logging reminder lives here, because the server sends it: on school days (Monday to Friday), at
// the teacher's time in their own time zone, only if they haven't logged anything that day. It never names a child.
import { onlyOne } from '@tracker/platform/lib/jobLock.js';
import prisma from '../../db.js';
import { sendNotification } from '@tracker/platform/lib/notification.js';
import { jsonify, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf } from './service.js';
import { RESTRICTED_ROLES, rolesOf } from './safeguarding.js';

export async function myPrefs(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const [p, roles, me] = await Promise.all([
        prisma.binderUserPref.findUnique({ where: { user_id: user.id } }),
        rolesOf(companyId, user.id),
        prisma.user.findUnique({ where: { id: user.id }, select: { two_fa_enabled: true, two_fa_method: true } }),
    ]);
    return jsonify({
        reminder_on: p?.reminder_on ?? false, reminder_time: p?.reminder_time ?? '14:45',
        // Safety-flag alerts can't be switched off by restricted roles (#25).
        safety_flags_locked: roles.some((r) => RESTRICTED_ROLES.includes(r)),
        two_fa: { on: !!me?.two_fa_enabled, method: me?.two_fa_method ?? null },
    });
}
export async function savePrefs(ctx: Ctx, input: any) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const time = String(input?.reminder_time ?? '14:45');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Pick a time like 14:45');
    const offset = Math.round(Number(input?.tz_offset ?? 0));
    if (!Number.isFinite(offset) || Math.abs(offset) > 14 * 60) throw new Error('Bad time zone');
    const data = { company_id: companyId, reminder_on: input?.reminder_on === true, reminder_time: time, tz_offset: offset };
    await prisma.binderUserPref.upsert({ where: { user_id: user.id }, update: data, create: { user_id: user.id, ...data } });
    return myPrefs(ctx);
}

/** Local date and time for a UTC moment and an offset in minutes east of UTC. */
export function localNow(now: Date, offsetMin: number) {
    const t = new Date(+now + offsetMin * 60_000);
    return { date: t.toISOString().slice(0, 10), time: t.toISOString().slice(11, 16), weekday: t.getUTCDay() };
}
/** Whether a reminder is due now: a school day, past the chosen time, not yet sent today. */
export function reminderDue(p: { reminder_time: string; tz_offset: number; last_reminded_on: string | null }, now: Date) {
    const l = localNow(now, p.tz_offset);
    return l.weekday >= 1 && l.weekday <= 5 && l.time >= p.reminder_time && p.last_reminded_on !== l.date;
}
export async function sendReminders(now = new Date()) {
    const prefs = await prisma.binderUserPref.findMany({ where: { reminder_on: true } });
    let sent = 0;
    for (const p of prefs) {
        const l = localNow(now, p.tz_offset);
        if (!reminderDue({ ...p, last_reminded_on: p.last_reminded_on?.toISOString().slice(0, 10) ?? null }, now)) continue;
        await prisma.binderUserPref.update({ where: { user_id: p.user_id }, data: { last_reminded_on: new Date(`${l.date}T00:00:00Z`) } });
        const startLocal = new Date(+new Date(`${l.date}T00:00:00Z`) - p.tz_offset * 60_000);
        if (await prisma.binderObservation.findFirst({ where: { company_id: p.company_id, created_by_id: p.user_id, created_at: { gte: startLocal } }, select: { id: true } })) continue;
        await sendNotification({ scope: 'self', target_user_id: p.user_id, type: 'info', title: "Time to log today's observations", message: 'A minute per learner: open Observations.', url: '/binder/observations' }).catch(() => {});
        sent++;
    }
    return sent;
}
let timer: NodeJS.Timeout | null = null;
export function startReminderWatch() {
    if (timer) return;
    timer = setInterval(() => { onlyOne('binder-reminders', sendReminders).catch((e) => console.error('[binder] reminders', e?.message ?? e)); }, 5 * 60_000);
    timer.unref?.();
}
