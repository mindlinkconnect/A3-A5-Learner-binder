// Settings > Auth Policy, two-step sign-in: methods people may set up, backup codes each, and the rank 2-step is
// required from when a company has no rule of its own.
import { beforeEach, describe, expect, it, vi } from 'vitest';

let policy: any = null;
let companySettings: any = {};
const created: any[] = [];
vi.mock('../src/platform/lib/prisma.js', () => ({ default: {
    authPolicy: { findUnique: vi.fn(async () => policy) },
    company: { findUnique: vi.fn(async () => ({ settings: companySettings })) },
    $transaction: async (f: any) => f({ twoFaBackupCode: { deleteMany: vi.fn(), createMany: vi.fn(async (a: any) => { created.push(...a.data); }) } }),
} }));
const sec = await import('../src/platform/core/auth/security.js');

beforeEach(() => { policy = null; companySettings = {}; created.length = 0; sec.forgetTwoFaPolicy(); });

describe('two-step settings', () => {
    it('defaults to everything on, 10 backup codes, and no platform-wide rule', async () => {
        expect(await sec.twoFaPolicy()).toEqual({ allow_totp: true, allow_email_2fa: true, allow_email_fallback: true, backup_code_count: 10, require_2fa_min_rank: null });
    });
    it('refuses setting up a method the administrator turned off', async () => {
        policy = { allow_totp: false, allow_email_2fa: true };
        await expect(sec.assertTwoFaMethodAllowed('totp')).rejects.toThrow(/authenticator app is turned off/);
        await expect(sec.assertTwoFaMethodAllowed('email')).resolves.toBeUndefined();
    });
    it('gives each person the set number of backup codes, kept within 5 to 20', async () => {
        policy = { backup_code_count: 6 };
        expect(await sec.newBackupCodes('ana')).toHaveLength(6);
        sec.forgetTwoFaPolicy(); policy = { backup_code_count: 99 };
        expect(await sec.newBackupCodes('ana')).toHaveLength(20);
    });
    it("requires 2-step from the platform's rank when the company has no rule, and the company's own rule wins", async () => {
        const teacher = { two_fa_enabled: false, permission: { hierarchy_rank: 50 } };
        expect(await sec.twoFaRequired(teacher, 'c1')).toBe(false);
        sec.forgetTwoFaPolicy(); policy = { require_2fa_min_rank: 40 };
        expect(await sec.twoFaRequired(teacher, 'c2')).toBe(true);
        companySettings = { require_2fa_min_rank: 80 };
        expect(await sec.twoFaRequired(teacher, 'c3')).toBe(false);
    });
});
