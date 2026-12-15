import { beforeEach, describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';

// One Kid mode session, in memory: enough to check the PIN rules and the class boundary.
let session: any;
const members = new Map<string, string>([['s1', 'k1'], ['s2', 'k1'], ['x9', 'k2']]);
vi.mock('@tracker/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/notification.js', () => ({ sendNotification: vi.fn(async () => {}) }));
vi.mock('@tracker/platform/lib/prisma.js', () => ({
    default: {
        binderKidSession: {
            findUnique: vi.fn(async ({ where }: any) => (session && where.token_hash === session.token_hash ? { ...session } : null)),
            update: vi.fn(async ({ data }: any) => { Object.assign(session, data); return session; }),
        },
        binderClassLearner: {
            findFirst: vi.fn(async ({ where }: any) => (members.get(where.learner_id) === where.class_id ? { learner: { id: where.learner_id, first_name: 'A', last_name: 'B' } } : null)),
        },
        binderPeerFeedback: { deleteMany: vi.fn(() => 'del'), create: vi.fn(() => 'create') },
        $transaction: vi.fn(async (ops: any) => ops),
    },
}));

const crypto = await import('node:crypto');
const { mondayOf, kidName, kidEnd, kidPeer } = await import('../src/modules/binder/voice.js');
const TOKEN = 'tablet-token';

beforeEach(async () => {
    session = {
        id: 'ks1', company_id: 'c1', class_id: 'k1', token_hash: crypto.createHash('sha256').update(TOKEN).digest('hex'),
        pin_hash: await bcrypt.hash('2468', 4), pin_tries: 0, locked_until: null, ended_at: null, expires_at: new Date(Date.now() + 36e5),
    };
});

describe('Kid mode basics', () => {
    it('keys a week by its Monday', () => {
        expect(mondayOf(new Date('2026-11-12T10:00:00Z')).toISOString().slice(0, 10)).toBe('2026-11-09');  // Thursday
        expect(mondayOf(new Date('2026-11-15T23:00:00Z')).toISOString().slice(0, 10)).toBe('2026-11-09');  // Sunday
        expect(mondayOf(new Date('2026-11-09T00:00:00Z')).toISOString().slice(0, 10)).toBe('2026-11-09');  // Monday
    });

    it('shows only a first name and last initial on the shared tablet', () => {
        expect(kidName({ first_name: 'Lia', last_name: 'Bautista', preferred_name: null })).toBe('Lia B.');
        expect(kidName({ first_name: 'Maria', last_name: 'Cruz', preferred_name: 'Mia' })).toBe('Mia C.');
    });
});

describe('leaving Kid mode', () => {
    it('needs the PIN, and locks for five minutes after five wrong tries', async () => {
        for (let i = 0; i < 4; i++) await expect(kidEnd(TOKEN, '0000')).rejects.toThrow('Wrong PIN');
        await expect(kidEnd(TOKEN, '0000')).rejects.toThrow('Wrong PIN');
        expect(session.locked_until).toBeInstanceOf(Date);
        await expect(kidEnd(TOKEN, '2468')).rejects.toThrow(/Too many wrong PINs/);
    });

    it('ends with the right PIN, and the token stops working', async () => {
        await expect(kidEnd(TOKEN, '2468')).resolves.toEqual({ ok: true });
        await expect(kidEnd(TOKEN, '2468')).rejects.toThrow(/Kid mode has ended/);
    });

    it('refuses a token that was never issued', async () => {
        await expect(kidEnd('guessed', '2468')).rejects.toThrow(/Kid mode has ended/);
    });
});

describe('peer feedback', () => {
    it('only praises a classmate in the same class, never yourself', async () => {
        await expect(kidPeer(TOKEN, { learner_id: 's1', group_feeling: 'great', star_to_id: 's1', star_reason: 'listened' })).rejects.toThrow('Give your star to a friend');
        await expect(kidPeer(TOKEN, { learner_id: 's1', group_feeling: 'great', star_to_id: 'x9', star_reason: 'listened' })).rejects.toThrow('Pick your name');
        await expect(kidPeer(TOKEN, { learner_id: 'x9', group_feeling: 'great' })).rejects.toThrow('Pick your name');
        await expect(kidPeer(TOKEN, { learner_id: 's1', group_feeling: 'great', star_to_id: 's2', star_reason: 'listened' })).resolves.toEqual({ ok: true });
    });
});
