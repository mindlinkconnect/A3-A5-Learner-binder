// Binder #57: the change-password rules while typing. Length is always answered; "not a recent password" only with
// the right current password (so it can't be used to test guesses); the leak check only once the length is reached.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';

const history: { password_hash: string }[] = [];
vi.mock('../src/platform/lib/prisma.js', () => ({ default: { securityPasswordHistory: { findMany: vi.fn(async () => history) } } }));
const { checkNewPassword } = await import('../src/platform/core/auth/security.js');

const current = 'correct-horse-battery';
let user: { id: string; password: string };
const leaked = new Set<string>();
beforeEach(async () => {
    user = { id: 'ana', password: await bcrypt.hash(current, 4) };
    history.length = 0;
    history.push({ password_hash: await bcrypt.hash('old-password-one', 4) });
    leaked.clear();
    // The leak check asks Have I Been Pwned by hash prefix: answer from a local list instead of the network.
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
        const { createHash } = await import('node:crypto');
        const suffixes = [...leaked].map((p) => createHash('sha1').update(p).digest('hex').toUpperCase()).filter((h) => url.endsWith(h.slice(0, 5))).map((h) => `${h.slice(5)}:3`);
        return { ok: true, text: async () => suffixes.join('\n') };
    }));
});

describe('checking a new password while typing', () => {
    it('answers the length rule straight away, and nothing else for a short one', async () => {
        expect(await checkNewPassword(user, current, 'short')).toMatchObject({ min_length: 10, length_ok: false, leak_ok: null });
    });
    it('says whether it is a recent password only with the right current password', async () => {
        expect(await checkNewPassword(user, current, 'old-password-one')).toMatchObject({ current_ok: true, history_ok: false });
        expect(await checkNewPassword(user, current, current)).toMatchObject({ history_ok: false });
        expect(await checkNewPassword(user, current, 'a-brand-new-passphrase')).toMatchObject({ length_ok: true, history_ok: true });
        // A wrong current password learns nothing about the history.
        expect(await checkNewPassword(user, 'wrong-guess', 'old-password-one')).toMatchObject({ current_ok: false, history_ok: null });
    });
    it('flags a password found in known leaks', async () => {
        leaked.add('password12345');
        expect(await checkNewPassword(user, current, 'password12345')).toMatchObject({ leak_ok: false });
        expect(await checkNewPassword(user, current, 'a-brand-new-passphrase')).toMatchObject({ leak_ok: true });
    });
});
