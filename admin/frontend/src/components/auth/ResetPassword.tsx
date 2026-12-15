// /reset-password (mockup #35): ask for a link by email, or, opened from the emailed link, choose a new password.
// The request always answers the same way, so nobody can find out whether an email has an account.
import { useState } from 'react';
import { Loader2, KeyRound, MailCheck } from 'lucide-react';
import { api } from '@tracker/ui/lib/api.ts';

async function call(query: string, variables: Record<string, unknown>) {
    const r = await api.post('/graphql', { query, variables });
    if (r.data.errors) throw new Error(r.data.errors[0]?.message);
    return r.data.data;
}
const input = 'w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground';
const primary = 'w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-primary-foreground bg-primary rounded-lg disabled:opacity-50';

export function ResetPassword() {
    const token = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('token')?.trim() ?? '' : '';
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [again, setAgain] = useState('');
    const [busy, setBusy] = useState(false);
    const [sentAt, setSentAt] = useState<number | null>(null);
    const [done, setDone] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const request = async () => { setBusy(true); setError(null); try { await call('mutation($e:String!){ requestPasswordReset(email:$e) }', { e: email }); setSentAt(Date.now()); } catch (e: any) { setError(e.message); } finally { setBusy(false); } };
    const reset = async () => {
        if (password !== again) return setError("The two passwords don't match");
        setBusy(true); setError(null);
        try { await call('mutation($t:String!,$p:String!){ resetPassword(token:$t, password:$p) }', { t: token, p: password }); setDone(true); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    return (
        <div className="w-full max-w-md p-8 bg-card border border-border shadow-2xl rounded-3xl space-y-4">
            <a href="/login" className="text-xs text-muted-foreground hover:text-foreground">‹ Sign in</a>
            {token ? (done ? <>
                <h1 className="text-2xl font-bold text-foreground">Password changed</h1>
                <p className="text-sm text-muted-foreground">You're signed out on every device. Sign in with your new password; 2-step verification is asked again.</p>
                <a href="/login" className={primary}>Sign in</a>
            </> : <>
                <h1 className="text-2xl font-bold text-foreground flex items-center gap-2"><KeyRound className="w-6 h-6 text-primary" /> Choose a new password</h1>
                <label className="block text-sm text-foreground">New password<input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} /></label>
                <label className="block text-sm text-foreground">Type it again<input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className={input} /></label>
                <p className="text-xs text-muted-foreground">At least 10 characters, not one you used recently.</p>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <button onClick={reset} disabled={busy || !password || !again} className={primary}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Save new password</button>
            </>) : sentAt ? <>
                <h1 className="text-2xl font-bold text-foreground flex items-center gap-2"><MailCheck className="w-6 h-6 text-primary" /> Check your email</h1>
                <p className="text-sm text-muted-foreground">If that address has an account, a link is on its way. It works for 30 minutes. Didn't get it? Check spam, or try again in a minute.</p>
                <button onClick={() => setSentAt(null)} disabled={Date.now() - sentAt < 60_000} className="text-sm text-primary hover:underline disabled:opacity-50">Try again</button>
            </> : <>
                <h1 className="text-2xl font-bold text-foreground">Reset password</h1>
                <p className="text-sm text-muted-foreground">We'll email you a link that works for 30 minutes.</p>
                <label className="block text-sm text-foreground">Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} /></label>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <button onClick={request} disabled={busy || !email.trim()} className={primary}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Send reset link</button>
                <p className="text-xs text-muted-foreground">After a reset, you're signed out on other devices and 2-step verification is asked again.</p>
            </>}
        </div>
    );
}
