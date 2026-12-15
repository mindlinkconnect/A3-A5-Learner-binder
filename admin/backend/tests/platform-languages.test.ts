// Settings > General, languages: which of the shipped UI languages people may choose, and the default. All on, English
// first, until an administrator says otherwise; a profile can't save a language that's off.
import { beforeEach, describe, expect, it, vi } from 'vitest';

let row: any = null;
vi.mock('../src/platform/lib/prisma.js', () => ({ default: { platformSettings: { findUnique: vi.fn(async () => row) } } }));
const lang = await import('../src/platform/core/auth/language.js');

beforeEach(() => { row = null; lang.forgetLanguageOptions(); });

describe('platform languages', () => {
    it('offers every shipped language, English by default, until set', async () => {
        expect(await lang.languageOptions()).toEqual({ enabled: ['en', 'fil', 'es', 'ar'], default: 'en' });
    });
    it('keeps only shipped languages in the shipped order, and falls back to the first when the default is off', async () => {
        row = { enabled_languages: ['ar', 'FIL', 'klingon'], default_language: 'es' };
        expect(await lang.languageOptions()).toEqual({ enabled: ['fil', 'ar'], default: 'fil' });
    });
    it('refuses saving a language that is off, English included', async () => {
        row = { enabled_languages: ['fil'], default_language: 'fil' };
        await expect(lang.assertLanguageEnabled('fil')).resolves.toBeUndefined();
        await expect(lang.assertLanguageEnabled('es')).rejects.toThrow(/not available/);
        await expect(lang.assertLanguageEnabled(null)).rejects.toThrow(/not available/);
    });
});
