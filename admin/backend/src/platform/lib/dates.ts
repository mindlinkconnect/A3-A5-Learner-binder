/** Days in a company's time zone, shared by every app. */
/** The local day ("2026-10-26") in a time zone as [from, to) instants */
export function dayRange(day: string, tz: string) {
    const [y, m, d] = day.split('-').map(Number);
    const offset = (at: number) => {
        const v = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
            .formatToParts(new Date(at)).map((p) => [p.type, p.value]));
        return Date.UTC(+v.year, +v.month - 1, +v.day, +v.hour, +v.minute, +v.second) - Math.floor(at / 1000) * 1000;
    };
    const midnight = (y2: number, m2: number, d2: number) => { const guess = Date.UTC(y2, m2, d2); return new Date(guess - offset(guess - offset(guess))); };
    return { from: midnight(y, m - 1, d), to: midnight(y, m - 1, d + 1) };
}
/** The local day of an instant in a time zone, as YYYY-MM-DD */
export const localDate = (d: Date, timeZone: string) =>
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
