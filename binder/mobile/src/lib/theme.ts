// The mockup's palette (binder/mockup/binder-combined.html :root), with mute, pro, app and beg darkened to reach
// WCAG AA contrast (4.5:1) on every background they sit on (bg, card, brand2 and their own pill backgrounds).
const LIGHT = {
    ink: '#1d2433', mute: '#5f6676', line: '#e6e8ee', bg: '#f4f1ea', card: '#ffffff',
    brand: '#2f5d50', brand2: '#e8f0ec', onBrand: '#ffffff',
    pro: '#276b43', proBg: '#e3f3e8', app: '#94600f', appBg: '#fbf0dc', beg: '#b03e32', begBg: '#fbe6e3',
};
// The mockup's dark screen (#25, .scr.dark). Brand is lightened, with dark text on it: no single green passes 4.5:1
// both as text on the dark card and under white text. Every pair here is 4.8:1 or more.
const DARK: typeof LIGHT = {
    ink: '#e8eaf0', mute: '#9aa2b4', line: '#2b313d', bg: '#11151c', card: '#1a1f28',
    brand: '#7cc4ae', brand2: '#1f3a32', onBrand: '#11151c',
    pro: '#7fd3a0', proBg: '#1d3526', app: '#e8b25a', appBg: '#3a2e17', beg: '#f39a8f', begBg: '#3d2220',
};

/** The colours in use. Changed in place by applyPalette (then the screens draw again), so `C.ink` always reads the current one. */
export const C = { ...LIGHT };
let scale = 1;
/** A font size at the chosen text size (the phone's own text size applies on top). */
export const fs = (n: number) => Math.round(n * scale);

export const BAND: Record<string, { fg: string; bg: string; label: string }> = {
    proficient: { get fg() { return C.pro; }, get bg() { return C.proBg; }, label: 'Proficient' },
    approaching: { get fg() { return C.app; }, get bg() { return C.appBg; }, label: 'Approaching' },
    beginner: { get fg() { return C.beg; }, get bg() { return C.begBg; }, label: 'Beginner' },
};

export function applyPalette(dark: boolean, textScale: number) {
    Object.assign(C, dark ? DARK : LIGHT);
    scale = textScale;
}
