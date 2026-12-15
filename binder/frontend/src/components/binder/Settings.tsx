// /binder/settings (mockup #25; backend binder/prefs.ts): language, display (dark theme, larger text, reduced motion)
// on this device, the daily logging reminder on the server, and security. Safety-flag alerts are always on for
// restricted roles.
import { useEffect, useState } from 'react';
import { Settings as Cog, Loader2, Lock, Check } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { gql, inputCls, btnGhost, ErrorBanner, PageHeader } from '@tracker/ui/components/erp/_shared.tsx';
import { Field, cardCls } from './shared';
import { DevicesPanel } from './Devices';
import { MyDataPanel } from './MyData';

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string | null) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode: the choice lasts this page only */ } };
const SIZES = ['normal', 'large', 'larger'] as const;

/** A device choice: stored in this browser and applied to <html> at once (BaseLayout applies it on every page). */
function useDevice(key: string, fallback: string, apply: (v: string) => void) {
    const [v, setV] = useState(() => get(key) ?? fallback);
    return [v, (x: string) => { setV(x); put(key, x === fallback ? null : x); apply(x); }] as const;
}
const html = () => document.documentElement.classList;

export function BinderSettings() {
    const [lang, setLang] = useDevice('binder-lang', 'en', (x) => put('family-lang', x));
    const [theme, setTheme] = useDevice('theme', 'light', (x) => html().toggle('dark', x === 'dark'));
    const [size, setSize] = useDevice('text-size', 'normal', (x) => { html().remove('text-large', 'text-larger'); if (x !== 'normal') html().add(`text-${x}`); });
    const [motion, setMotion] = useDevice('reduce-motion', '0', (x) => html().toggle('reduce-motion', x === '1'));
    const [p, setP] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    useEffect(() => { gql(`{ binderPrefs }`).then((r) => setP(r.binderPrefs)).catch((e) => setError(e.message)); }, []);
    const save = async (patch: Record<string, unknown>) => {
        setError(null); setSaved(false);
        try { setP((await gql(`mutation($i:JSON!){ saveBinderPrefs(input:$i) }`, { i: { reminder_on: p.reminder_on, reminder_time: p.reminder_time, ...patch, tz_offset: -new Date().getTimezoneOffset() } })).saveBinderPrefs); setSaved(true); } catch (e: any) { setError(e.message); }
    };
    const toggle = (on: boolean, flip: () => void, label: string, disabled = false) => <button role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={flip} className={cn('w-10 h-6 rounded-full relative transition-colors shrink-0', on ? 'bg-primary' : 'bg-muted', disabled && 'opacity-60')}><span className={cn('absolute top-1 w-4 h-4 rounded-full bg-white transition-all', on ? 'left-5' : 'left-1')} /></button>;
    const row = (label: string, hint: string | null, control: React.ReactNode) => <div className="flex items-center justify-between gap-3 py-2 border-t border-border first:border-t-0"><span><span className="block text-sm text-foreground">{label}</span>{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</span>{control}</div>;
    return (
        <div className="p-6 max-w-2xl space-y-4">
            <PageHeader icon={<Cog className="w-5 h-5 text-primary" />} title="Settings" subtitle="English and Filipino, larger text and dark mode (WCAG 2.1 AA), your logging reminder and security" />
            <section aria-label="Language" className={cn(cardCls, 'p-4 space-y-2')}>
                <h2 className="text-sm font-semibold text-foreground">Language · Wika</h2>
                <div role="group" aria-label="Language" className="inline-flex rounded-lg border border-border overflow-hidden text-sm">{([['en', 'English'], ['fil', 'Filipino']] as const).map(([k, l]) => <button key={k} aria-pressed={lang === k} onClick={() => setLang(k)} className={cn('px-3 py-1.5', lang === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>{l}</button>)}</div>
                <p className="text-xs text-muted-foreground">Filipino shows beside English in the observation dropdowns, and in the family app, forms and report guides. The rest of the staff screens are in English for now.</p>
            </section>
            <section aria-label="Display" className={cn(cardCls, 'p-4')}>
                <h2 className="text-sm font-semibold text-foreground pb-1">Display <span className="text-xs font-normal text-muted-foreground">· this device</span></h2>
                {row('Dark theme', null, toggle(theme === 'dark', () => setTheme(theme === 'dark' ? 'light' : 'dark'), 'Dark theme'))}
                {row('Larger text', null, <span className="flex items-center gap-2 text-sm text-muted-foreground">Aa<input type="range" min={0} max={2} step={1} aria-label="Text size" value={SIZES.indexOf(size as any)} onChange={(e) => setSize(SIZES[Number(e.target.value)])} className="w-28 accent-primary" /><span className="text-lg">AA</span></span>)}
                {row('Reduce motion', null, toggle(motion === '1', () => setMotion(motion === '1' ? '0' : '1'), 'Reduce motion'))}
            </section>
            <section aria-label="Notifications" className={cn(cardCls, 'p-4')}>
                <h2 className="text-sm font-semibold text-foreground pb-1">Notifications</h2>
                {!p ? (error ? <ErrorBanner message={error} /> : <Loader2 className="w-4 h-4 animate-spin text-primary" />) : <>
                    {row('Daily logging reminder', 'School days, only if you have nothing logged yet that day', <span className="flex items-center gap-2"><input type="time" aria-label="Reminder time" value={p.reminder_time} onChange={(e) => setP({ ...p, reminder_time: e.target.value })} onBlur={() => p.reminder_on && save({})} className={cn(inputCls, 'w-28')} />{toggle(p.reminder_on, () => save({ reminder_on: !p.reminder_on }), 'Daily logging reminder')}</span>)}
                    {row('Safety flags', p.safety_flags_locked ? 'Always on for your role' : 'Sent to you when you are on the safety rota', p.safety_flags_locked ? <Lock className="w-4 h-4 text-muted-foreground" aria-label="Locked on" /> : toggle(true, () => {}, 'Safety flags', true))}
                    <ErrorBanner message={error} />
                    {saved && <p role="status" className="text-xs text-success"><Check className="inline w-3 h-3" /> Saved</p>}
                </>}
            </section>
            <section aria-label="Security" className={cn(cardCls, 'p-4')}>
                <h2 className="text-sm font-semibold text-foreground pb-1">Security</h2>
                {p && row('2-step sign-in', p.two_fa.on ? `On · ${p.two_fa.method === 'email' ? 'Email code' : 'Authenticator app'}` : 'Off: guidance, safeguarding and DPO roles need it', <a href="/profile" className={btnGhost}>{p.two_fa.on ? 'Manage' : 'Turn on'}</a>)}
            </section>
            <DevicesPanel />
            <MyDataPanel />
        </div>
    );
}
