import { describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';

vi.mock('@tracker/platform/config/index.js', async (load) => {
    const real: any = await load();
    real.config.storage = { ...real.config.storage, key: crypto.randomBytes(32).toString('base64') };
    return real;
});
// The session store for step-up, in memory.
const sessions = new Map<string, { stepped_up_at: Date | null; revoked_at: Date | null }>();
vi.mock('@tracker/platform/lib/prisma.js', () => ({
    default: { securityLogin: { findUnique: vi.fn(async ({ where }: any) => sessions.get(where.id) ?? null) } },
}));
const { seal, open } = await import('@tracker/platform/lib/sealed.js');
const { requireStepUp, STEP_UP_REQUIRED, STEP_UP_MS } = await import('@tracker/platform/core/auth/security.js');
const { suggest, PERSONALITIES } = await import('../src/modules/binder/profiles.js');

describe('sealed fields (S4.2)', () => {
    it('stores only ciphertext, opens back to the same words, and refuses a changed value', () => {
        const words = '"it doesn\'t matter what I think"';
        const stored = seal(words)!;
        expect(stored.startsWith('s1:')).toBe(true);
        expect(stored).not.toContain('matter');
        expect(open(stored)).toBe(words);
        expect(seal(words)).not.toBe(stored);  // a fresh IV every time
        const tampered = stored.slice(0, -4) + (stored.endsWith('AAAA') ? 'BBBB' : 'AAAA');
        expect(() => open(tampered)).toThrow();
        expect(seal(null)).toBeNull();
    });
});

describe('step-up re-check (S1.4)', () => {
    it('passes only within five minutes of re-entering the password, on a live session', async () => {
        const now = Date.now();
        sessions.set('fresh', { stepped_up_at: new Date(now - 60_000), revoked_at: null });
        sessions.set('stale', { stepped_up_at: new Date(now - STEP_UP_MS - 1000), revoked_at: null });
        sessions.set('never', { stepped_up_at: null, revoked_at: null });
        sessions.set('revoked', { stepped_up_at: new Date(now), revoked_at: new Date(now) });
        await expect(requireStepUp('fresh', now)).resolves.toBeUndefined();
        for (const id of ['stale', 'never', 'revoked', 'missing']) await expect(requireStepUp(id, now)).rejects.toThrow(STEP_UP_REQUIRED);
        await expect(requireStepUp(null, now)).rejects.toThrow(STEP_UP_REQUIRED);
    });
});

describe('profile suggestion (#10): a prompt, never an assignment', () => {
    it("matches the latest bands to each personality's typical signature", () => {
        expect(suggest({ aptitude: 'proficient', attitude: 'proficient', academic: 'proficient' }, false).personalities).toEqual(['The Secure Explorer']);
        expect(suggest({ aptitude: 'approaching', attitude: 'approaching', academic: 'proficient' }, false).personalities).toEqual(['The Quiet Achiever']);
    });
    it('puts the Quiet Achiever first when strong academics come with a falling attitude', () => {
        expect(suggest({ aptitude: 'proficient', attitude: 'beginner', academic: 'proficient' }, true).personalities[0]).toBe('The Quiet Achiever');
        expect(suggest({ aptitude: 'proficient', attitude: 'beginner', academic: 'proficient' }, false).personalities).toEqual([]);
    });
    it('has the eight personalities of the A3 profiles draft', () => {
        expect(PERSONALITIES).toHaveLength(8);
    });
});
