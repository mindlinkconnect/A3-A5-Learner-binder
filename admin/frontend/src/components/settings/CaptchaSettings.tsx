import { useState, useEffect } from 'react';
import { Loader2, CheckCircle2, ShieldCheck } from 'lucide-react';
import { gql } from '@tracker/ui/components/erp/_shared.tsx';
const PROVIDERS = [
    {
        key: 'cloudflare_turnstile',
        label: 'Cloudflare Turnstile',
        description: 'Privacy-first CAPTCHA by Cloudflare',
        icon: (
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="#F48120">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z"/>
            </svg>
        ),
    },
    {
        key: 'hcaptcha',
        label: 'hCaptcha',
        description: 'Privacy-focused CAPTCHA alternative',
        icon: (
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="#00B3FF">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
            </svg>
        ),
    },
    {
        key: 'altcha',
        label: 'Altcha',
        description: 'Open-source, self-hosted CAPTCHA',
        icon: (
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="#6366F1">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
        ),
    },
    {
        key: 'google_recaptcha',
        label: 'Google reCAPTCHA',
        description: 'reCAPTCHA v2 / v3 by Google',
        icon: (
            <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
        ),
    },
];
const QUERY = `query { captchaProviders { provider enabled } }`;
const MUTATION = `
  mutation UpsertCaptchaProvider($provider: CaptchaProviderType!, $enabled: Boolean!) {
    upsertCaptchaProvider(provider: $provider, enabled: $enabled) { provider enabled }
  }
`;
export function CaptchaSettings() {
    const [states, setStates] = useState<Record<string, boolean>>({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState<string | null>(null);
    const [saved, setSaved] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        gql(QUERY).then(d => {
            const list: any[] = d?.captchaProviders || [];
            const map: Record<string, boolean> = {};
            list.forEach(p => { map[p.provider] = p.enabled; });
            setStates(map);
        }).catch(e => setError(e.message)).finally(() => setLoading(false));
    }, []);
    const toggle = async (providerKey: string, enabled: boolean) => {
        const before = states;
        const next: Record<string, boolean> = {};
        PROVIDERS.forEach(p => { next[p.key] = false; });
        if (enabled) next[providerKey] = true;
        setStates(next);
        setSaving(providerKey);
        setError(null);
        try {
            await gql(MUTATION, { provider: providerKey, enabled });
            setSaved(providerKey);
            setTimeout(() => setSaved(null), 1500);
        } catch (e: any) {
            setStates(before);
            setError(e.message);
        } finally {
            setSaving(null);
        }
    };
    if (loading) return (
        <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
    );
    const activeProvider = PROVIDERS.find(p => states[p.key]);
    return (
        <div className="max-w-xl">
            <div className="mb-6">
                <div className="flex items-center gap-2 mb-1">
                    <ShieldCheck className="w-5 h-5 text-primary" />
                    <h1 className="text-xl font-semibold text-foreground">CAPTCHA</h1>
                </div>
                <p className="text-sm text-muted-foreground">
                    Only one provider can be active at a time.
                    {activeProvider && <span className="ml-1 text-primary font-medium">{activeProvider.label} is currently active.</span>}
                </p>
            </div>
            {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
            <div className="space-y-2">
                {PROVIDERS.map(p => {
                    const enabled = states[p.key] ?? false;
                    const isSaving = saving === p.key;
                    const isSaved = saved === p.key;
                    return (
                        <div key={p.key} className="flex items-center justify-between px-5 py-4 bg-card border border-border rounded-2xl">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 flex items-center justify-center bg-muted border border-border rounded-xl">
                                    {p.icon}
                                </div>
                                <div>
                                    <p className="font-medium text-foreground text-sm">{p.label}</p>
                                    <p className="text-xs text-muted-foreground">{p.description}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                {isSaved && <CheckCircle2 className="w-4 h-4 text-success" />}
                                {isSaving && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={enabled}
                                    disabled={isSaving}
                                    onClick={() => toggle(p.key, !enabled)}
                                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none disabled:opacity-50 ${enabled ? 'bg-primary' : 'bg-muted'}`}
                                >
                                    <span className={`inline-block h-4 w-4 transform rounded-full bg-card shadow transition-transform ${enabled ? 'translate-x-6' : 'translate-x-1'}`} />
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}