import { useState, useEffect } from 'react';
import { Loader2, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { api } from '@tracker/ui/lib/api.ts';
const QUERY = `query { authPolicy { id max_login_attempts lockout_minutes session_hours allow_signup allow_totp allow_email_2fa allow_email_fallback backup_code_count require_2fa_min_rank } }`;
const MUTATION = `mutation($max_login_attempts: Int, $lockout_minutes: Int, $session_hours: Int, $allow_signup: Boolean, $allow_totp: Boolean, $allow_email_2fa: Boolean, $allow_email_fallback: Boolean, $backup_code_count: Int, $require_2fa_min_rank: Int, $clear_2fa_min_rank: Boolean){
  updateAuthPolicy(max_login_attempts: $max_login_attempts, lockout_minutes: $lockout_minutes, session_hours: $session_hours, allow_signup: $allow_signup, allow_totp: $allow_totp, allow_email_2fa: $allow_email_2fa, allow_email_fallback: $allow_email_fallback, backup_code_count: $backup_code_count, require_2fa_min_rank: $require_2fa_min_rank, clear_2fa_min_rank: $clear_2fa_min_rank){ id }
}`;
/** Two-step sign-in: which methods people may set up, the email fallback, backup codes each, and the rank it's required from. */
type TwoStep = { allow_totp: boolean; allow_email_2fa: boolean; allow_email_fallback: boolean; backup_code_count: number; required: boolean; min_rank: number };
export function AuthPolicySettings() {
    const [form, setForm] = useState({ max_login_attempts: 5, lockout_minutes: 15, session_hours: 168, allow_signup: true });
    const [two, setTwo] = useState<TwoStep>({ allow_totp: true, allow_email_2fa: true, allow_email_fallback: true, backup_code_count: 10, required: false, min_rank: 80 });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        api.post('/graphql', { query: QUERY }).then(res => {
            const p = res.data.data?.authPolicy;
            if (p) setForm({
                max_login_attempts: p.max_login_attempts,
                lockout_minutes: p.lockout_minutes,
                session_hours: p.session_hours,
                allow_signup: p.allow_signup,
            });
            if (p) setTwo({ allow_totp: p.allow_totp ?? true, allow_email_2fa: p.allow_email_2fa ?? true, allow_email_fallback: p.allow_email_fallback ?? true, backup_code_count: p.backup_code_count ?? 10, required: p.require_2fa_min_rank != null, min_rank: p.require_2fa_min_rank ?? 80 });
            if (res.data.errors) setError(res.data.errors[0]?.message);
        }).catch(e => setError(e.message)).finally(() => setLoading(false));
    }, []);
    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            if (!two.allow_totp && !two.allow_email_2fa) throw new Error('Keep at least one two-step method on.');
            const res = await api.post('/graphql', { query: MUTATION, variables: {
                ...form, allow_totp: two.allow_totp, allow_email_2fa: two.allow_email_2fa, allow_email_fallback: two.allow_email_fallback, backup_code_count: two.backup_code_count,
                ...(two.required ? { require_2fa_min_rank: two.min_rank } : { clear_2fa_min_rank: true }),
            } });
            if (res.data.errors) throw new Error(res.data.errors[0]?.message);
            setSaved(true);
            setTimeout(() => setSaved(false), 1500);
        } catch (e: any) {
            setError(e.message ?? 'Save failed');
        } finally {
            setSaving(false);
        }
    };
    if (loading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
    const num = (key: 'max_login_attempts' | 'lockout_minutes' | 'session_hours', label: string, hint: string) => (
        <div>
            <label className="text-xs text-muted-foreground block mb-1">{label}</label>
            <input
                type="number"
                min={1}
                value={form[key]}
                onChange={e => setForm(f => ({ ...f, [key]: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-ring"
            />
            <p className="text-[11px] text-muted-foreground mt-1">{hint}</p>
        </div>
    );
    return (
        <div className="max-w-xl">
            <div className="mb-6">
                <div className="flex items-center gap-2 mb-1">
                    <ShieldCheck className="w-5 h-5 text-primary" />
                    <h1 className="text-xl font-semibold text-foreground">Login &amp; Session</h1>
                </div>
                <p className="text-sm text-muted-foreground">Brute-force lockout, session lifetime, self-service signup and two-step sign-in.</p>
            </div>
            <div className="bg-card border border-border rounded-2xl px-5 py-4 space-y-4">
                {num('max_login_attempts', 'Max failed login attempts', 'Failures within the lockout window before the account is locked.')}
                {num('lockout_minutes', 'Lockout duration (minutes)', 'How long logins are blocked after too many failures.')}
                {num('session_hours', 'Session lifetime (hours)', '168 hours = 7 days. Applies to new logins.')}
                <label className="flex items-center gap-2 text-sm text-foreground">
                    <input type="checkbox" checked={form.allow_signup} onChange={e => setForm(f => ({ ...f, allow_signup: e.target.checked }))} className="rounded-md" />
                    Allow self-service signup
                </label>
                <section aria-label="Two-step sign-in" className="border-t border-border pt-4 space-y-3">
                    <div>
                        <h2 className="text-sm font-semibold text-foreground">Two-step sign-in</h2>
                        <p className="text-[11px] text-muted-foreground">Turning a method off stops new setups; people already using it can still sign in with it.</p>
                    </div>
                    <label className="flex items-start gap-2 text-sm text-foreground">
                        <input type="checkbox" checked={two.allow_totp} onChange={e => setTwo(x => ({ ...x, allow_totp: e.target.checked }))} className="rounded-md mt-0.5" />
                        <span>Authenticator app (TOTP)<span className="block text-[11px] text-muted-foreground">Google Authenticator, Authy, 1Password and similar.</span></span>
                    </label>
                    <label className="flex items-start gap-2 text-sm text-foreground">
                        <input type="checkbox" checked={two.allow_email_2fa} onChange={e => setTwo(x => ({ ...x, allow_email_2fa: e.target.checked }))} className="rounded-md mt-0.5" />
                        <span>Codes by email<span className="block text-[11px] text-muted-foreground">A one-time code sent to the account's email at each sign-in.</span></span>
                    </label>
                    <label className="flex items-start gap-2 text-sm text-foreground">
                        <input type="checkbox" checked={two.allow_email_fallback} onChange={e => setTwo(x => ({ ...x, allow_email_fallback: e.target.checked }))} className="rounded-md mt-0.5" />
                        <span>Send a code by email when the app can't be used<span className="block text-[11px] text-muted-foreground">Lets authenticator users sign in with an emailed code instead. Off makes the authenticator stronger: then only a backup code helps someone without their phone.</span></span>
                    </label>
                    <div>
                        <label htmlFor="backup-codes" className="text-xs text-muted-foreground block mb-1">Backup codes each</label>
                        <input id="backup-codes" type="number" min={5} max={20} value={two.backup_code_count} onChange={e => setTwo(x => ({ ...x, backup_code_count: Number(e.target.value) }))}
                            className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-ring" />
                        <p className="text-[11px] text-muted-foreground mt-1">5 to 20 one-time codes, for when the phone is lost. Applies the next time someone makes new codes.</p>
                    </div>
                    <label className="flex items-start gap-2 text-sm text-foreground">
                        <input type="checkbox" checked={two.required} onChange={e => setTwo(x => ({ ...x, required: e.target.checked }))} className="rounded-md mt-0.5" />
                        <span>Require two-step sign-in from a rank<span className="block text-[11px] text-muted-foreground">For companies that haven't set their own rule. A company's own rule wins.</span></span>
                    </label>
                    {two.required && (
                        <div>
                            <label htmlFor="min-rank" className="text-xs text-muted-foreground block mb-1">From rank</label>
                            <input id="min-rank" type="number" min={0} max={100} value={two.min_rank} onChange={e => setTwo(x => ({ ...x, min_rank: Number(e.target.value) }))}
                                className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-ring" />
                            <p className="text-[11px] text-muted-foreground mt-1">0 to 100: everyone at this rank and above must turn it on before using the apps.</p>
                        </div>
                    )}
                </section>
                <div className="flex items-center justify-end gap-2">
                    {saved && <CheckCircle2 className="w-4 h-4 text-success" />}
                    <button onClick={save} disabled={saving}
                        className="px-3 py-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg disabled:opacity-50 flex items-center gap-1.5">
                        {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save
                    </button>
                </div>
                {error && <p className="text-xs text-destructive">{error}</p>}
            </div>
        </div>
    );
}
