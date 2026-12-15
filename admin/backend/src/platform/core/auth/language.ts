/** UI languages the web app ships (frontend/src/locales/*.json). null = no choice yet: the platform's default applies. */
export const UI_LANGUAGES = ['en', 'fil', 'es', 'ar'] as const;

import prisma from '../../lib/prisma.js';

export type LanguageOptions = { enabled: string[]; default: string };
/** Keeps the shipped languages that are listed, in the shipped order; none listed (or nothing valid) means all. */
export function enabledFrom(list: unknown): string[] {
    const want = Array.isArray(list) ? list.map((x) => String(x).toLowerCase()) : [];
    const kept = UI_LANGUAGES.filter((l) => want.includes(l));
    return kept.length ? [...kept] : [...UI_LANGUAGES];
}
let hit: { at: number; o: LanguageOptions } | null = null;
/** The languages people may choose and the default (Settings > General), read at most every 30 seconds. */
export async function languageOptions(): Promise<LanguageOptions> {
    if (hit && Date.now() - hit.at < 30_000) return hit.o;
    const row: any = await prisma.platformSettings.findUnique({ where: { id: 'singleton' } }).catch(() => null);
    const enabled = enabledFrom(row?.enabled_languages);
    const o = { enabled, default: enabled.includes(row?.default_language) ? row.default_language : enabled[0] };
    hit = { at: Date.now(), o };
    return o;
}
export const forgetLanguageOptions = () => { hit = null; };
/** Refuses a language the administrator hasn't switched on (English included, when it's off). */
export async function assertLanguageEnabled(language: string | null | undefined) {
    const code = (language ?? '').trim().toLowerCase() || 'en';
    if (!(await languageOptions()).enabled.includes(code)) throw new Error('That language is not available on this platform.');
}

/** The value to store for a requested language: the code (English too, so it's kept as a choice), null for blank; throws for one the app doesn't ship. */
export function normalizeLanguage(language: string | null | undefined): string | null {
    const l = (language ?? '').trim().toLowerCase();
    if (!l) return null;
    if (!(UI_LANGUAGES as readonly string[]).includes(l)) throw new Error(`Unsupported language: ${language}`);
    return l;
}
