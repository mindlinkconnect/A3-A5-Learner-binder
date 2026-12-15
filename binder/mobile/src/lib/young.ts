// #23 Younger and first-year learners: what is locked for them, why, and when it opens. The server enforces both rules;
// the app only explains them. shortcut: mirrors the server's MIN_AGE (binder/mlcat.ts) and YEAR (binder/profiles.ts);
// have binderLearner return these dates if either rule becomes a school setting.
export const MIN_AGE = 6;
const YEAR = 365 * 864e5;

const utc = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00Z');
/** Whole years on a day, birthday counted (the server's ageOn). */
export function ageOn(dob: string | null | undefined, on: Date) {
    if (!dob) return null;
    const b = utc(dob);
    let a = on.getUTCFullYear() - b.getUTCFullYear();
    if (on.getUTCMonth() < b.getUTCMonth() || (on.getUTCMonth() === b.getUTCMonth() && on.getUTCDate() < b.getUTCDate())) a--;
    return a;
}

export type Locks = {
    /** The wellbeing screen: not for under-6s (observed, not screened). eligible_from is null when the birth date is missing. */
    screen: { age: number | null; eligible_from: Date | null } | null;
    /** The learner profile: after one full school year of evidence. */
    profile: { unlock_on: Date; months: number } | null;
};

export function locksFor(l: { date_of_birth?: string | null; enrolled_on?: string | null; created_at: string }, now = new Date()): Locks {
    const age = ageOn(l.date_of_birth, now);
    const dob = l.date_of_birth ? utc(l.date_of_birth) : null;
    const screen = age == null || age < MIN_AGE
        ? { age, eligible_from: dob ? new Date(Date.UTC(dob.getUTCFullYear() + MIN_AGE, dob.getUTCMonth(), dob.getUTCDate())) : null }
        : null;
    const enrolled = new Date(l.enrolled_on ?? l.created_at);
    const unlock_on = new Date(+enrolled + YEAR);
    const profile = +now < +unlock_on ? { unlock_on, months: Math.min(12, Math.max(0, Math.floor((+now - +enrolled) / (YEAR / 12)))) } : null;
    return { screen, profile };
}
