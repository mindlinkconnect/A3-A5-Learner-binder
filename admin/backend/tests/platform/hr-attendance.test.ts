// HR's clock-ins and shifts are HR's tables (database per app, step 4): the shared code and other apps ask HR.
import { expect, it, vi } from 'vitest';

const askOwner = vi.fn();
vi.mock('../../src/platform/core/requests/index.js', async (real) => ({ ...(await real<any>()), askOwner }));
const { clockEvents, approvedShifts } = await import('../../src/platform/core/hr/attendance.js');

it('asks HR for the punches of a window, dates back as dates', async () => {
    askOwner.mockResolvedValueOnce([{ employee_id: 'e1', direction: 'in', captured_at: '2026-12-13T01:00:00.000Z', first_name: 'Ana', last_name: 'Cruz' }]);
    const from = new Date('2026-12-12T16:00:00Z'), to = new Date('2026-12-13T16:00:00Z');
    const rows = await clockEvents(from, to);
    expect(askOwner).toHaveBeenLastCalledWith('hr', 'attendance.events', { from: from.toISOString(), to: to.toISOString() });
    expect(rows[0].captured_at).toEqual(new Date('2026-12-13T01:00:00Z'));
});

it("asks HR for the approved shifts of some days, one branch's if given", async () => {
    askOwner.mockResolvedValueOnce([{ date_from: '2026-12-13', date_to: '2026-12-13', time_start: '09:00', time_end: '17:00' }]);
    expect(await approvedShifts('2026-12-12', '2026-12-20', 'loc1')).toEqual([{ date_from: '2026-12-13', date_to: '2026-12-13', time_start: '09:00', time_end: '17:00' }]);
    expect(askOwner).toHaveBeenLastCalledWith('hr', 'schedules.shifts', { from: '2026-12-12', to: '2026-12-20', location_id: 'loc1' });
});
