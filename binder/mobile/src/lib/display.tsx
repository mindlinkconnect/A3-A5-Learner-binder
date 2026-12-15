// #25 Display: dark theme, larger text, reduce motion. Kept on this device only. The palette and text size change in
// place (theme.ts, ui.tsx) and the screens are drawn again; the phone's own dark mode, text size and reduce-motion
// settings are followed unless the person picks otherwise here.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Appearance } from 'react-native';
import { kv } from './storage';
import { applyPalette } from './theme';
import { restyle } from './ui';

export type Display = { theme: 'phone' | 'light' | 'dark'; text: number; reduceMotion: boolean };
export const TEXT_SIZES = [1, 1.15, 1.3, 1.5];
const KEY = 'binder.display';
const DEFAULT: Display = { theme: 'phone', text: 1, reduceMotion: false };

type Ctx = { display: Display; setDisplay: (d: Display) => void; motionOff: boolean; dark: boolean; drawn: number };
const DisplayCtx = createContext<Ctx>({ display: DEFAULT, setDisplay: () => {}, motionOff: false, dark: false, drawn: 0 });
export const useDisplay = () => useContext(DisplayCtx);

/** Renders nothing until the saved choice is applied, so the first screen is already in the right colours. */
export function DisplayProvider({ children }: { children: ReactNode }) {
    const [display, set] = useState<Display | null>(null);
    const [phoneDark, setPhoneDark] = useState(Appearance.getColorScheme() === 'dark');
    const [phoneReduce, setPhoneReduce] = useState(false);
    const [drawn, setDrawn] = useState(0);
    useEffect(() => { kv.get<Display>(KEY).then((d) => set({ ...DEFAULT, ...d })); }, []);
    useEffect(() => {
        const a = Appearance.addChangeListener(({ colorScheme }) => setPhoneDark(colorScheme === 'dark'));
        AccessibilityInfo.isReduceMotionEnabled().then(setPhoneReduce).catch(() => {});
        const r = AccessibilityInfo.addEventListener('reduceMotionChanged', setPhoneReduce);
        return () => { a.remove(); r.remove(); };
    }, []);
    const dark = display ? (display.theme === 'phone' ? phoneDark : display.theme === 'dark') : false;
    const text = display?.text ?? 1;
    // Apply before the children draw; `drawn` counts the changes, so each screen can draw itself again (see _layout).
    const [applied, setApplied] = useState<string | null>(null);
    const want = `${dark}:${text}`;
    if (display && applied !== want) { applyPalette(dark, text); restyle(); setApplied(want); setDrawn((n) => n + 1); }
    if (!display || applied !== want) return null;
    const setDisplay = (d: Display) => { set(d); void kv.set(KEY, d); };
    return <DisplayCtx.Provider value={{ display, setDisplay, motionOff: display.reduceMotion || phoneReduce, dark, drawn }}>{children}</DisplayCtx.Provider>;
}
