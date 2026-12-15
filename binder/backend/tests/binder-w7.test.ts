import { describe, expect, it, vi } from 'vitest';

vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: {} }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/notification.js', () => ({ sendNotification: vi.fn(async () => {}) }));
const { unlocked, DEFAULT_MODULES } = await import('../src/modules/binder/ce.js');

describe('CE modules open in order (#48)', () => {
    it('opens module 1, and each next one only once the one before is approved', () => {
        expect(DEFAULT_MODULES).toBe(29);
        expect(unlocked(1, new Set())).toBe(true);
        expect(unlocked(2, new Set())).toBe(false);
        expect(unlocked(18, new Set(Array.from({ length: 17 }, (_, i) => i + 1)))).toBe(true);
        expect(unlocked(19, new Set(Array.from({ length: 17 }, (_, i) => i + 1)))).toBe(false);
    });
});

const { scrubNames } = await import('../src/modules/binder/help.js');
describe('problem reports carry no learner names (#64, S5.7)', () => {
    it("replaces learners' names, whole words only, any case", () => {
        const names = ['Lia', 'Bautista', 'Marco', 'Cruz', ''];
        expect(scrubNames("After saving Lia's form, marco CRUZ's rubric stayed filled in.", names)).toBe("After saving [learner]'s form, [learner] [learner]'s rubric stayed filled in.");
        expect(scrubNames('The Liaison button and Cruzada page broke.', names)).toBe('The Liaison button and Cruzada page broke.');
        expect(scrubNames('Nothing to hide.', [])).toBe('Nothing to hide.');
    });
});

const { localNow, reminderDue } = await import('../src/modules/binder/prefs.js');
describe('daily logging reminder (#25)', () => {
    const p = { reminder_time: '14:45', tz_offset: 480, last_reminded_on: null as string | null };
    it("uses the teacher's own time zone, school days only, once a day", () => {
        expect(localNow(new Date('2026-11-12T06:50:00Z'), 480)).toEqual({ date: '2026-11-12', time: '14:50', weekday: 4 });
        expect(reminderDue(p, new Date('2026-11-12T06:40:00Z'))).toBe(false);  // 14:40 in Manila
        expect(reminderDue(p, new Date('2026-11-12T06:50:00Z'))).toBe(true);
        expect(reminderDue({ ...p, last_reminded_on: '2026-11-12' }, new Date('2026-11-12T08:00:00Z'))).toBe(false);
        expect(reminderDue(p, new Date('2026-11-14T07:00:00Z'))).toBe(false);  // Saturday
    });
});
