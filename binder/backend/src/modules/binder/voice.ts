// The learner's own voice (docs/BINDER-PLAN.md wave W1, mockup #6, #41, #112, #113). Learners never sign in: a class
// teacher opens Kid mode on the class tablet with a PIN, and the tablet then holds only a Kid mode token for that one
// class (security S6.2). The token reaches the /kid/* REST routes and nothing else: first names, a check-in, the
// week's goal and peer feedback. No scores, no other class, no staff screen. Leaving needs the PIN.
// A "talk to a grown-up" request goes privately to the learner's counselor (care team), else to their class teachers.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { runWithOrgContext } from '@tracker/platform/core/org/context.js';
import { sendNotification } from '@tracker/platform/lib/notification.js';
import { jsonify, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { activeOn, companyOf, learnerName, oneOf, optional, rankOf, text, userNames } from './service.js';
import { learnerFor } from './progress.js';

export const MOODS = ['happy', 'okay', 'worried', 'sad', 'angry', 'tired'] as const;
export const LEARNING = ['starting', 'growing', 'strong'] as const;
export const FEELINGS = ['great', 'okay', 'hard'] as const;
export const NEXT_STEPS = ['keep_going', 'try_new_way', 'ask_for_help'] as const;
export const PRAISE = ['helped_me', 'listened', 'shared_ideas', 'kind_words'] as const;
const KID_HOURS = 10;
const PIN_TRIES = 5;
const LOCK_MINUTES = 5;
const CHECKINS_PER_DAY = 5;

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const DAY = 864e5;
const utcToday = () => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
/** Monday of the week a date falls in (UTC), the key of a weekly goal and of peer feedback. */
export const mondayOf = (d: Date = new Date()) => {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    return new Date(+x - ((x.getUTCDay() + 6) % 7) * DAY);
};
/** How a child's name shows on the shared tablet: first name and last initial, never more. */
export const kidName = (l: { first_name: string; last_name: string; preferred_name?: string | null }) => `${l.preferred_name || l.first_name} ${l.last_name.charAt(0)}.`;

// ================= staff side =================

/** A class teacher opens Kid mode on this device. Managers who don't teach the class can't: the tablet is the class's. */
export async function startKidMode(ctx: Ctx, classId: string, pin: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const cls = await prisma.binderClass.findFirst({ where: { id: classId, company_id: companyId, is_active: true, staff: { some: { user_id: user.id } } } });
    if (!cls) throw new Error("Only this class's teachers can open Kid mode for it");
    if (!/^\d{4,6}$/.test(String(pin ?? ''))) throw new Error('The PIN must be 4 to 6 digits');
    const token = crypto.randomBytes(32).toString('base64url');
    const expires_at = new Date(Date.now() + KID_HOURS * 36e5);
    await prisma.$transaction(async (tx) => {
        const s = await tx.binderKidSession.create({ data: { company_id: companyId, class_id: cls.id, token_hash: sha256(token), pin_hash: await bcrypt.hash(String(pin), 10), opened_by_id: user.id, expires_at } });
        await emitAudit({ actor: user, action: 'open', entity: 'BinderKidSession', entity_id: s.id, target_label: `Kid mode: ${cls.name}`, route_path: '/binder/kid' }, tx);
    });
    return { token, class_name: cls.name, expires_at: expires_at.toISOString() };
}

/** A class's teacher (or a manager) ends Kid mode on every tablet of the class, e.g. when the PIN is forgotten. */
export async function endKidModes(ctx: Ctx, classId: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const cls = await prisma.binderClass.findFirst({ where: { id: classId, company_id: companyId, ...(rankOf(user) >= 80 ? {} : { staff: { some: { user_id: user.id } } }) } });
    if (!cls) throw new Error('Class not found');
    const { count } = await prisma.binderKidSession.updateMany({ where: { class_id: cls.id, ended_at: null }, data: { ended_at: new Date() } });
    await emitAudit({ actor: user, action: 'update', entity: 'BinderKidSession', entity_id: cls.id, target_label: `Ended Kid mode on ${count} tablet${count === 1 ? '' : 's'}: ${cls.name}`, route_path: '/binder/kid' });
    return count;
}

/** A teacher sets this week's goal with the learner, in kid words (#112). */
export async function setGoal(ctx: Ctx, learnerId: string, goal: string) {
    const { user, companyId, learner } = await learnerFor(ctx, learnerId, true);
    const week_of = mondayOf();
    const g = text(goal, 200, 'Goal', true)!;
    const row = await prisma.$transaction(async (tx) => {
        const r = await tx.binderGoal.upsert({
            where: { learner_id_week_of: { learner_id: learner.id, week_of } },
            update: { goal: g, set_by_id: user.id },
            create: { company_id: companyId, learner_id: learner.id, week_of, goal: g, set_by_id: user.id },
        });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderGoal', entity_id: r.id, target_label: `Weekly goal (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}` }, tx);
        return r;
    });
    return jsonify(row);
}

/** This week's goal for each learner of a class, for its teachers only (learner data: rank opens nothing). */
export async function weekGoals(ctx: Ctx, classId: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const cls = await prisma.binderClass.findFirst({ where: { id: classId, company_id: companyId, staff: { some: { user_id: user.id } } } });
    if (!cls) throw new Error('Class not found');
    const members = await prisma.binderClassLearner.findMany({ where: { class_id: cls.id, learner: { deleted_at: null, status: 'active' } }, include: { learner: true }, orderBy: { created_at: 'asc' } });
    const goals = await prisma.binderGoal.findMany({ where: { week_of: mondayOf(), learner_id: { in: members.map((m) => m.learner_id) } } });
    return jsonify(members.map(({ learner: l }) => {
        const g = goals.find((x) => x.learner_id === l.id);
        return { learner_id: l.id, name: learnerName(l), goal: g?.goal ?? null, feeling: g?.feeling ?? null, next_step: g?.next_step ?? null };
    }));
}

/** The learner's own voice for their teachers and care team: check-ins, weekly goals and stars from classmates. */
export async function voice(ctx: Ctx, learnerId: string) {
    const { user, learner } = await learnerFor(ctx, learnerId);
    // Wellbeing data: every read leaves a view row (SECURITY-PHASES S3.3), not throttled like ordinary views.
    await emitAudit({ actor: user, action: 'view', entity: 'BinderCheckin', entity_id: learner.id, target_label: `Own voice (${learnerName(learner)})`, route_path: `/binder/learners/${learner.id}` });
    const since = new Date(Date.now() - 8 * 7 * DAY);
    const [checkins, goals, given, stars] = await Promise.all([
        prisma.binderCheckin.findMany({ where: { learner_id: learner.id, created_at: { gte: since } }, orderBy: { created_at: 'desc' }, take: 60 }),
        prisma.binderGoal.findMany({ where: { learner_id: learner.id }, orderBy: { week_of: 'desc' }, take: 8 }),
        prisma.binderPeerFeedback.findMany({ where: { from_learner_id: learner.id, week_of: { gte: mondayOf(since) } }, orderBy: { week_of: 'desc' } }),
        prisma.binderPeerFeedback.findMany({ where: { star_to_id: learner.id, week_of: { gte: mondayOf(since) } }, select: { star_reason: true, week_of: true } }),
    ]);
    const names = await userNames(checkins.map((c) => c.handled_by_id));
    return jsonify({
        checkins: checkins.map(({ company_id, kid_session_id, ...c }) => ({ ...c, handled_by: c.handled_by_id ? names.get(c.handled_by_id) ?? null : null })),
        goals: goals.map(({ company_id, ...g }) => g),
        group_feelings: given.map((g) => ({ week_of: g.week_of, group_feeling: g.group_feeling })),
        stars: Object.fromEntries(PRAISE.map((p) => [p, stars.filter((s) => s.star_reason === p).length])),
    });
}

/**
 * Who answers a learner's "talk to a grown-up": their counselors on the care team, else their class teachers, else the
 * school's administrators (rank 90+), so a request never reaches nobody (mockup: every request gets a person).
 */
async function talkRecipients(learnerId: string) {
    const counselors = await prisma.binderCareTeamMember.findMany({ where: { learner_id: learnerId, role: 'counselor', ...activeOn() }, select: { user_id: true } });
    if (counselors.length) return [...new Set(counselors.map((c) => c.user_id))];
    const staff = await prisma.binderClassStaff.findMany({ where: { class: { is_active: true, learners: { some: { learner_id: learnerId } } } }, select: { user_id: true } });
    if (staff.length) return [...new Set(staff.map((s) => s.user_id))];
    const learner = await prisma.binderLearner.findUnique({ where: { id: learnerId }, select: { company_id: true } });
    const admins = learner ? await prisma.userCompanyRole.findMany({ where: { company_id: learner.company_id, user: { is_active: 1, permission: { hierarchy_rank: { gte: 90 } } } }, select: { user_id: true } }) : [];
    return [...new Set(admins.map((a) => a.user_id))];
}

/** Open talk requests addressed to this user (Today page). Nobody else, an administrator included, sees them. */
export async function talkRequestsFor(userId: string, companyId: string) {
    const open = await prisma.binderCheckin.findMany({
        where: { company_id: companyId, wants_talk: true, handled_at: null, created_at: { gte: new Date(Date.now() - 14 * DAY) }, learner: { deleted_at: null } },
        include: { learner: { select: { id: true, first_name: true, last_name: true, preferred_name: true } } },
        orderBy: { created_at: 'asc' },
    });
    const mine = [];
    for (const c of open) if ((await talkRecipients(c.learner_id)).includes(userId)) mine.push({ id: c.id, learner_id: c.learner_id, name: learnerName(c.learner), mood: c.mood, at: c.created_at });
    return mine;
}

/** The counselor (or teacher) marks a talk request as answered. Only a recipient can; anyone else gets "not found". */
export async function handleTalk(ctx: Ctx, checkinId: string) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    const c = await prisma.binderCheckin.findFirst({ where: { id: checkinId, company_id: companyId, wants_talk: true }, include: { learner: true } });
    if (!c || !(await talkRecipients(c.learner_id)).includes(user.id)) throw new Error('Request not found');
    if (c.handled_at) return true;
    await prisma.$transaction(async (tx) => {
        await tx.binderCheckin.update({ where: { id: c.id }, data: { handled_by_id: user.id, handled_at: new Date() } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderCheckin', entity_id: c.id, target_label: `Talked with ${learnerName(c.learner)}`, route_path: '/binder' }, tx);
    });
    return true;
}

// ================= the tablet (Kid mode token) =================

class KidAuthError extends Error {}
async function kidSession(token: string) {
    const s = token ? await prisma.binderKidSession.findUnique({ where: { token_hash: sha256(token) } }) : null;
    if (!s || s.ended_at || s.expires_at < new Date()) throw new KidAuthError('Kid mode has ended on this tablet. Ask your teacher.');
    return s;
}
/** A learner on the tablet: must be in the Kid mode class, active. */
async function kidLearner(classId: string, learnerId: unknown) {
    const m = await prisma.binderClassLearner.findFirst({ where: { class_id: classId, learner_id: String(learnerId ?? ''), learner: { deleted_at: null, status: 'active' } }, include: { learner: true } });
    if (!m) throw new Error('Pick your name');
    return m.learner;
}

/** What the tablet shows: the class's first names, who has checked in today, and each learner's goal this week. */
export async function kidInfo(token: string) {
    const s = await kidSession(token);
    const [cls, members, today, goals] = await Promise.all([
        prisma.binderClass.findUnique({ where: { id: s.class_id }, select: { name: true } }),
        prisma.binderClassLearner.findMany({ where: { class_id: s.class_id, learner: { deleted_at: null, status: 'active' } }, include: { learner: true }, orderBy: { created_at: 'asc' } }),
        prisma.binderCheckin.findMany({ where: { class_id: s.class_id, created_at: { gte: utcToday() } }, select: { learner_id: true } }),
        prisma.binderGoal.findMany({ where: { week_of: mondayOf(), learner: { class_memberships: { some: { class_id: s.class_id } } } }, select: { learner_id: true, goal: true, feeling: true } }),
    ]);
    const done = new Set(today.map((t) => t.learner_id));
    return {
        class_name: cls?.name ?? '', expires_at: s.expires_at,
        learners: members.map(({ learner: l }) => {
            const g = goals.find((x) => x.learner_id === l.id);
            return { id: l.id, name: kidName(l), checked_in: done.has(l.id), goal: g ? { text: g.goal, rated: !!g.feeling } : null };
        }),
    };
}

export async function kidCheckin(token: string, b: any) {
    const s = await kidSession(token);
    const l = await kidLearner(s.class_id, b?.learner_id);
    if ((await prisma.binderCheckin.count({ where: { learner_id: l.id, created_at: { gte: utcToday() } } })) >= CHECKINS_PER_DAY) throw new Error("You've checked in a lot today. Tell your teacher how you feel!");
    const row = await prisma.binderCheckin.create({ data: {
        company_id: s.company_id, learner_id: l.id, class_id: s.class_id, kid_session_id: s.id,
        mood: oneOf(b?.mood, MOODS, 'Feeling'), learning: optional(b?.learning, LEARNING, 'Learning'), wants_talk: b?.wants_talk === true,
    } });
    if (row.wants_talk) {
        // In-app only, and without the child's name: details open after sign-in (mockup #37, #95).
        const cls = await prisma.binderClass.findUnique({ where: { id: s.class_id }, select: { name: true } });
        for (const id of await talkRecipients(l.id)) {
            await sendNotification({ scope: 'self', target_user_id: id, type: 'warning', title: 'A learner asked to talk', message: `Someone in ${cls?.name ?? 'your class'} asked to talk to a grown-up. Open Today in the Binder.`, url: '/binder' }).catch(() => {});
        }
    }
    return { ok: true };
}

export async function kidGoal(token: string, b: any) {
    const s = await kidSession(token);
    const l = await kidLearner(s.class_id, b?.learner_id);
    const g = await prisma.binderGoal.findUnique({ where: { learner_id_week_of: { learner_id: l.id, week_of: mondayOf() } } });
    if (!g) throw new Error('No goal this week yet. Ask your teacher!');
    await prisma.binderGoal.update({ where: { id: g.id }, data: { feeling: oneOf(b?.feeling, FEELINGS, 'How it went'), next_step: oneOf(b?.next_step, NEXT_STEPS, 'Next step'), rated_at: new Date() } });
    return { ok: true };
}

/** One answer per learner per week; a new one replaces the last. A star can only go to a classmate, never to yourself. */
export async function kidPeer(token: string, b: any) {
    const s = await kidSession(token);
    const l = await kidLearner(s.class_id, b?.learner_id);
    const star_to_id = b?.star_to_id ? (await kidLearner(s.class_id, b.star_to_id)).id : null;
    if (star_to_id === l.id) throw new Error('Give your star to a friend');
    const week_of = mondayOf();
    await prisma.$transaction([
        prisma.binderPeerFeedback.deleteMany({ where: { from_learner_id: l.id, class_id: s.class_id, week_of } }),
        prisma.binderPeerFeedback.create({ data: {
            company_id: s.company_id, class_id: s.class_id, from_learner_id: l.id, week_of,
            group_feeling: oneOf(b?.group_feeling, FEELINGS, 'How your group worked'),
            star_to_id, star_reason: star_to_id ? oneOf(b?.star_reason, PRAISE, 'Why they get a star') : null,
        } }),
    ]);
    return { ok: true };
}

/** Leaving Kid mode needs the teacher's PIN; five wrong tries lock it for five minutes. */
export async function kidEnd(token: string, pin: unknown) {
    const s = await kidSession(token);
    if (s.locked_until && s.locked_until > new Date()) throw new Error(`Too many wrong PINs. Try again in ${Math.ceil((+s.locked_until - Date.now()) / 6e4)} min.`);
    if (!(await bcrypt.compare(String(pin ?? ''), s.pin_hash))) {
        const tries = s.pin_tries + 1;
        await prisma.binderKidSession.update({ where: { id: s.id }, data: tries >= PIN_TRIES ? { pin_tries: 0, locked_until: new Date(Date.now() + LOCK_MINUTES * 6e4) } : { pin_tries: tries } });
        throw new Error('Wrong PIN');
    }
    await prisma.binderKidSession.update({ where: { id: s.id }, data: { ended_at: new Date() } });
    await runWithOrgContext({ companyId: s.company_id, branchId: null, userId: null }, () =>
        emitAudit({ actor: null, action: 'update', entity: 'BinderKidSession', entity_id: s.id, target_label: 'Kid mode ended with the PIN', route_path: '/kid' }));
    return { ok: true };
}

// ================= REST: the token (Bearer) is the only credential, no cookies, so no CSRF check =================
const bearer = (req: Request) => String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '').trim();
export const kidLimiter = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}|${sha256(bearer(req)).slice(0, 16)}` });
const route = (fn: (token: string, body: any) => Promise<unknown>) => async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
        res.json(await fn(bearer(req), req.body ?? {}));
    } catch (e: any) {
        res.status(e instanceof KidAuthError ? 401 : 400).json({ error: e.message });
    }
};
export const kidInfoRoute = route((t) => kidInfo(t));
export const kidCheckinRoute = route(kidCheckin);
export const kidGoalRoute = route(kidGoal);
export const kidPeerRoute = route(kidPeer);
export const kidEndRoute = route((t, b) => kidEnd(t, b?.pin));
