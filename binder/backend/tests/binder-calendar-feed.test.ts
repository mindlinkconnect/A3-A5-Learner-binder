// #54 "Add to my calendar": the family calendar as an .ics feed (RFC 5545). Conferences keep their time, dates are
// all-day, text is escaped and long lines folded, and wellbeing screenings never appear by name.
import { describe, expect, it, vi } from 'vitest';

vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: {} }));
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/notification.js', () => ({ sendNotification: vi.fn(async () => {}) }));
const { toIcs } = await import('../src/modules/binder/family.js');
const now = new Date('2026-11-22T10:00:00Z');

describe('the family calendar feed', () => {
    const ics = toIcs([
        { at: new Date('2026-11-25T08:00:00Z'), kind: 'conference', title: 'Parent–teacher conference', who: 'Lia', detail: 'Teacher Ana · Room 2B · at school' },
        { at: new Date('2026-11-27T01:00:00Z'), kind: 'checkin', title: 'Wellbeing check-in (MLCAT)', who: 'Lia', detail: 'In a small group with the guidance counselor' },
        { at: new Date('2026-11-28T00:00:00Z'), kind: 'deadline', title: 'Form to sign: trips consent', who: 'Lia', detail: 'Open Forms to read and sign' },
        { at: new Date('2026-12-15T00:00:00Z'), kind: 'school', title: 'Quarter 3 ends', who: '', detail: '2026-2027; with a comma, here' },
    ], now);
    const lines = ics.split('\r\n');

    it('is a calendar with CRLF lines, one event each', () => {
        expect(ics.endsWith('\r\n')).toBe(true);
        expect(lines[0]).toBe('BEGIN:VCALENDAR');
        expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(4);
        expect(ics).toContain('DTSTAMP:20261122T100000Z');
    });
    it('keeps a conference time and makes deadlines and quarter dates all-day', () => {
        expect(ics).toContain('DTSTART:20261125T080000Z');
        expect(ics).toContain('DTEND:20261125T083000Z');
        expect(ics).toContain('DTSTART;VALUE=DATE:20261128');
        expect(ics).toContain('DTSTART;VALUE=DATE:20261215');
    });
    it('never names the wellbeing screening', () => {
        expect(ics).not.toMatch(/MLCAT|Wellbeing|counselor/);
        expect(ics).toContain('SUMMARY:Check-in at school · Lia');
    });
    it('escapes commas and semicolons and folds long lines at 75 octets', () => {
        expect(ics).toContain('DESCRIPTION:2026-2027\\; with a comma\\, here');
        expect(lines.every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
        const long = toIcs([{ at: now, kind: 'deadline', title: 'Ä'.repeat(80), who: '', detail: '' }], now).split('\r\n');
        expect(long.some((l) => l.startsWith(' '))).toBe(true);
        expect(long.every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    });
    it('gives each event a stable id, so a phone updates rather than duplicates it', () => {
        expect(toIcs([{ at: now, kind: 'deadline', title: 'x', who: 'Lia', detail: '' }], now).match(/UID:.*/)?.[0])
            .toBe(toIcs([{ at: now, kind: 'deadline', title: 'x', who: 'Lia', detail: '' }], new Date()).match(/UID:.*/)?.[0]);
    });
});
