import { useEffect, useState } from 'react';
import { api } from './api';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { useAuthStore } from '../store/useAuthStore';
import en from '../locales/en.json';
import fil from '../locales/fil.json';
import es from '../locales/es.json';
import ar from '../locales/ar.json';

/** Languages the app ships, named in their own language. Keep in step with backend/src/core/auth/language.ts. */
export const LANGUAGES = [
    { code: 'en', label: 'English', dir: 'ltr' },
    { code: 'fil', label: 'Filipino', dir: 'ltr' },
    { code: 'es', label: 'Español', dir: 'ltr' },
    { code: 'ar', label: 'العربية', dir: 'rtl' },
] as const;
export const LOCALES: Record<string, unknown> = { en, fil, es, ar };

if (!i18n.isInitialized) {
    void i18n.use(initReactI18next).init({
        resources: Object.fromEntries(Object.entries(LOCALES).map(([k, v]) => [k, { translation: v as Record<string, unknown> }])),
        // The server always renders English; the user's language is applied after hydration (useAppLanguage).
        // shortcut: English shows for a moment on load; a language cookie read by the server would remove that flash.
        lng: 'en',
        fallbackLng: 'en',
        interpolation: { escapeValue: false }, // React escapes
        returnNull: false,
    });
}

/** Switches the app to `code` (English if unknown or empty) and sets <html lang> and dir for right-to-left scripts. */
export function applyLanguage(code?: string | null) {
    const lang = LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
    if (i18n.language !== lang.code) void i18n.changeLanguage(lang.code);
    if (typeof document !== 'undefined') {
        document.documentElement.lang = lang.code;
        document.documentElement.dir = lang.dir;
    }
}

/** The languages an administrator switched on and the default (Settings > General); all, English first, until known. */
export type LanguageOptions = { enabled: string[]; default: string };
const ALL: LanguageOptions = { enabled: LANGUAGES.map((l) => l.code), default: 'en' };
let options: LanguageOptions | null = null;
let asking: Promise<LanguageOptions> | null = null;
export function loadLanguageOptions(): Promise<LanguageOptions> {
    if (options) return Promise.resolve(options);
    asking ??= api.post('/graphql', { query: '{ languageOptions }' })
        .then((r) => (options = r.data?.data?.languageOptions ?? ALL)).catch(() => ALL).finally(() => { asking = null; });
    return asking;
}
/** The platform's languages, for pickers: all until the answer comes. */
export function useLanguageOptions(): LanguageOptions {
    const [o, setO] = useState<LanguageOptions>(options ?? ALL);
    useEffect(() => { loadLanguageOptions().then(setO); }, []);
    return o;
}
/** A person's language if they chose one and it's on, else the platform's default (which signed-out pages use too). */
export const effectiveLanguage = (mine: string | null | undefined, o: LanguageOptions) => (mine && o.enabled.includes(mine) ? mine : o.default);

/** Keeps the app in the signed-in user's language (saved on their profile), or the platform default. Call once in the app shell. */
export function useAppLanguage() {
    const language = useAuthStore((s) => s.user?.language);
    const o = useLanguageOptions();
    useEffect(() => applyLanguage(effectiveLanguage(language, o)), [language, o]);
}

/** "5 minutes ago" in the current language. */
export function relativeTime(iso: string, now = Date.now()): string {
    const s = Math.round((new Date(iso).getTime() - now) / 1000);
    const rtf = new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto' });
    const a = Math.abs(s);
    if (a < 60) return rtf.format(s, 'second');
    if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
    if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
    return rtf.format(Math.round(s / 86400), 'day');
}

// Import useTranslation from here, so i18next is set up before any component renders.
export { useTranslation } from 'react-i18next';
export default i18n;
