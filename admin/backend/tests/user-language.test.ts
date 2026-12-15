import { describe, expect, it } from 'vitest';
import { normalizeLanguage } from '../src/platform/core/auth/language.js';

describe('user language', () => {
    it('stores English and blank as null', () => {
        // English is a choice like any other, so the platform's default doesn't replace it.
        expect(normalizeLanguage('en')).toBe('en');
        expect(normalizeLanguage('')).toBeNull();
        expect(normalizeLanguage(null)).toBeNull();
    });
    it('keeps a shipped language, trimmed and lower-cased', () => {
        expect(normalizeLanguage('fil')).toBe('fil');
        expect(normalizeLanguage(' AR ')).toBe('ar');
    });
    it('refuses a language the app does not ship', () => {
        expect(() => normalizeLanguage('xx')).toThrow('Unsupported language');
        expect(() => normalizeLanguage('en-US; DROP')).toThrow();
    });
});
