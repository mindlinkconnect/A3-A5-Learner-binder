import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Loader2, LayoutGrid, ArrowRight, Check } from 'lucide-react';
import { Button } from '@headlessui/react';
import { api } from '@tracker/ui/lib/api.ts';
import { btnPrimary } from '@tracker/ui/lib/ui.ts';
import { cn } from '@tracker/ui/lib/utils.ts';
import { savePickedApps } from '../../lib/picked-apps';
export type App = { id: string; name: string; domain: string | null; is_selectable: boolean };
export type AppChoice = ReturnType<typeof useAppChoice>;
/** A school's site (?site=code): its name, its company, and the apps its sign-in link offers. */
export type SiteInfo = { code: string; name: string; school: string; apps: App[] };
const SITE_INFO = 'query($c: String!) { siteInfo(code: $c) { code name school apps { id name domain is_selectable } } }';
// The app(s) to sign into or up for, picked before the form from the selectable groups. A login sent here from a
// group's subdomain (?app=admin) picks that group, hidden or not, and skips straight to the form.
// With nothing to pick, the form shows straight away. Opened from a school's link (?site=code), the list is that
// site's apps, offered or not; a link that isn't active shows a notice and the usual list.
export function useAppChoice(signup: boolean) {
    const [apps, setApps] = useState<App[] | null>(null);
    const [picked, setPickedState] = useState<App[]>([]);
    const [done, setDone] = useState(false);
    const [site, setSite] = useState<SiteInfo | null>(null);
    const [siteInactive, setSiteInactive] = useState(false);
    const [siteCode, setSiteCode] = useState<string | null>(null);
    const setPicked = (list: App[], code = siteCode) => { setPickedState(list); savePickedApps(list.map((a) => a.id), signup, code); };
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const domain = params.get('app');
        const code = params.get('site')?.trim().toLowerCase() || null;
        const info = code
            ? api.post('/graphql', { query: SITE_INFO, variables: { c: code } }).then((r) => (r.data?.data?.siteInfo ?? null) as SiteInfo | null).catch(() => null)
            : Promise.resolve(null);
        Promise.all([
            api.post('/graphql', { query: 'query($d: String) { selectableGroups(domain: $d) { id name domain is_selectable } }', variables: { d: domain } })
                .then((r) => (r.data?.data?.selectableGroups ?? []) as App[])
                .catch(() => [] as App[]),
            info,
        ])
            .then(([all, s]) => {
                setSite(s);
                setSiteInactive(!!code && !s);
                const active = s ? s.code : null;
                setSiteCode(active);
                if (s) { setApps(s.apps); setPicked([], active); setDone(!s.apps.length); return; }
                const list = all.filter((a) => a.is_selectable);
                // Hidden groups are never listed; a login from one's own subdomain still goes straight to its form.
                const from = (signup ? list : all).find((a) => a.domain === domain);
                setApps(list);
                setPicked(from ? [from] : [], null);
                setDone(!list.length || (!signup && !!from));
            });
    }, []);
    return { apps, picked, setPicked, done, setDone, site, siteInactive };
}
export function AppPicker({ choice, multiple, footer }: { choice: AppChoice; multiple?: boolean; footer?: ReactNode }) {
    const { apps, picked, setPicked, setDone, site, siteInactive } = choice;
    if (!apps) return <Loader2 className="w-6 h-6 animate-spin text-primary" aria-label="Loading applications" />;
    const isPicked = (a: App) => picked.some((p) => p.id === a.id);
    const choose = (a: App) => {
        if (!multiple) { setPicked([a]); setDone(true); return; }
        setPicked(isPicked(a) ? picked.filter((p) => p.id !== a.id) : [...picked, a]);
    };
    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="w-full max-w-md p-8 bg-card backdrop-blur-xl border border-border shadow-2xl rounded-3xl"
        >
            <div className="flex flex-col items-center justify-center mb-8 text-center">
                <div className="p-3 mb-4 text-primary bg-primary/10 border border-primary/20 rounded-2xl shadow-sm">
                    <LayoutGrid className="w-8 h-8" />
                </div>
                <h1 className="text-3xl font-bold tracking-tight text-foreground">
                    {site ? (multiple ? `Join ${site.school}` : `Sign in to ${site.school}`) : multiple ? 'Choose your applications' : 'Choose an application'}
                </h1>
                {siteInactive && (
                    <p role="alert" className="mt-3 px-3 py-2 text-xs rounded-xl bg-warning/10 border border-warning/30 text-foreground">
                        This school's sign-in link isn't active. Ask the school for its current link.
                    </p>
                )}
                <p className="mt-2 text-sm text-muted-foreground">
                    {multiple ? 'Pick every app you want to register for. You can choose more than one.' : 'Pick the app you want to sign in to.'}
                </p>
            </div>
            <div className="space-y-2">
                {apps.map((a) => (
                    <button
                        key={a.id}
                        type="button"
                        onClick={() => choose(a)}
                        aria-pressed={multiple ? isPicked(a) : undefined}
                        className={cn(
                            'flex w-full items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-left transition-colors',
                            isPicked(a) ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted',
                        )}
                    >
                        <span className="min-w-0">
                            <span className="block text-sm font-medium text-foreground truncate">{a.name}</span>
                            {a.domain && <span className="block text-xs text-muted-foreground truncate">{a.domain}.{window.location.hostname}</span>}
                        </span>
                        {multiple ? (
                            <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-md border', isPicked(a) ? 'border-primary bg-primary text-primary-foreground' : 'border-input')}>
                                {isPicked(a) && <Check className="w-3.5 h-3.5" />}
                            </span>
                        ) : (
                            <ArrowRight className="w-4 h-4 shrink-0 text-muted-foreground" />
                        )}
                    </button>
                ))}
            </div>
            {multiple && (
                <Button
                    type="button"
                    disabled={!picked.length}
                    onClick={() => setDone(true)}
                    className={cn(btnPrimary, 'w-full h-12 mt-6 text-base shadow-lg shadow-primary/25')}
                >
                    Continue
                </Button>
            )}
            {footer && <div className="mt-6">{footer}</div>}
        </motion.div>
    );
}
// Shown on the form once picked, with a way back to the list.
export function PickedApps({ choice }: { choice: AppChoice }) {
    if (!choice.picked.length) return null;
    return (
        <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm rounded-xl bg-primary/10 border border-primary/20">
            <span className="min-w-0 truncate text-foreground">{choice.picked.map((a) => a.name).join(', ')}</span>
            <button type="button" onClick={() => choice.setDone(false)} className="shrink-0 text-xs font-medium text-primary hover:underline">
                Change
            </button>
        </div>
    );
}
