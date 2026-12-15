// HR's clock-ins and shifts (its own tables, database per app): asked of HR by the shared code and the other apps.
// In HR itself the ask runs in-process.
import { askOwner } from '../requests/index.js';

export type ClockEvent = { employee_id: string; direction: string; captured_at: Date; first_name: string; last_name: string };
export type Shift = { date_from: string; date_to: string; time_start: string; time_end: string };

/** The active company's accepted punches from `from` to `to`, oldest first, with each employee's name. */
export async function clockEvents(from: Date, to: Date): Promise<ClockEvent[]> {
    const rows = await askOwner<(Omit<ClockEvent, 'captured_at'> & { captured_at: string | Date })[]>('hr', 'attendance.events', { from: from.toISOString(), to: to.toISOString() });
    return rows.map((r) => ({ ...r, captured_at: new Date(r.captured_at) }));
}

/** The active company's approved shifts touching the days `from`..`to` (YYYY-MM-DD), of one branch's staff if given. */
export const approvedShifts = (from: string, to: string, locationId?: string | null) =>
    askOwner<Shift[]>('hr', 'schedules.shifts', { from, to, location_id: locationId ?? null });
