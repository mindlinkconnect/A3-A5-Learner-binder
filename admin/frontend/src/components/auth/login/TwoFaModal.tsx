import React, { useEffect, useState } from 'react';
import { ShieldCheck, Loader2, AlertCircle, Smartphone, Mail, KeyRound } from 'lucide-react';
import { motion } from 'framer-motion';
import { Button, Input } from '@headlessui/react';
import { btnPrimary, inputCls } from '@tracker/ui/lib/ui.ts';
import { cn } from '@tracker/ui/lib/utils.ts';
import { api } from '@tracker/ui/lib/api.ts';
import { postLoginRedirect } from '../../../lib/post-login';
import { useAuthStore } from '@tracker/ui/store/useAuthStore.ts';
const VERIFY_MUTATION = `
  mutation VerifyTwoFaChallenge($challengeToken: String!, $code: String!, $trustDevice: Boolean) {
    verifyTwoFaChallenge(challengeToken: $challengeToken, code: $code, trustDevice: $trustDevice) {
      token
      user {
        id email firstName lastName username role_id permission_id
        two_fa_enabled two_fa_method totp_verified language
      }
      requires2fa
    }
  }
`;
interface Props {
    challengeToken: string;
    method: 'totp' | 'email';
    onCancel: () => void;
}
export function TwoFaModal({ challengeToken, method, onCancel }: Props) {
    const [code, setCode] = useState('');
    const [useBackup, setUseBackup] = useState(false);
    const [trust, setTrust] = useState(false);
    /** A backup code is 12 letters and digits (xxxx-xxxx-xxxx); the dashes are optional. */
    const ready = (v: string) => (useBackup ? v.replace(/[^a-z0-9]/gi, '').length === 12 : v.length === 6);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // "Can't use your app? Send a code by email": the server emails a code for this sign-in (once a minute).
    const [emailed, setEmailed] = useState(false);
    // Settings > Auth Policy can turn the fallback off; until the answer comes, it isn't offered.
    const [fallback, setFallback] = useState(false);
    useEffect(() => { api.post('/graphql', { query: '{ twoFaOptions }' }).then((r) => setFallback(r.data?.data?.twoFaOptions?.allow_email_fallback === true)).catch(() => {}); }, []);
    const sendEmail = async () => {
        setError(null);
        try {
            const res = await api.post('/graphql', { query: 'mutation($c:String!){ sendTwoFaEmailCode(challengeToken:$c) }', variables: { c: challengeToken } });
            if (res.data.errors) throw new Error(res.data.errors[0]?.message);
            setEmailed(true); setUseBackup(false); setCode('');
        } catch (err: any) { setError(err?.response?.data?.errors?.[0]?.message ?? err.message); }
    };
    const { setAuth } = useAuthStore();
    // Called with the fresh value when the 6th digit is typed, before state has caught up.
    const handleVerify = async (value = code) => {
        if (!ready(value)) return;
        setLoading(true);
        setError(null);
        try {
            const res = await api.post('/graphql', {
                query: VERIFY_MUTATION,
                variables: { challengeToken, code: value, trustDevice: trust },
            });
            if (res.data.errors) throw new Error(res.data.errors[0]?.message || 'Verification failed');
            const { token, user } = res.data.data.verifyTwoFaChallenge;
            await postLoginRedirect(token, user.role_id, user);
            setAuth(user, token);
        } catch (err: any) {
            setError(err?.response?.data?.errors?.[0]?.message ?? err.message ?? 'Verification failed');
            setCode('');
        } finally {
            setLoading(false);
        }
    };
    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="w-full max-w-md p-8 bg-card backdrop-blur-xl border border-border shadow-2xl rounded-3xl"
        >
            <div className="flex flex-col items-center text-center mb-8">
                <div className="p-3 mb-4 text-primary bg-primary/10 border border-primary/30 rounded-2xl shadow-sm">
                    <ShieldCheck className="w-8 h-8" />
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Two-Factor Verification</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                    {useBackup
                        ? 'Enter one of the backup codes you saved. Each code works once.'
                        : method === 'totp' && !emailed
                        ? 'Enter the 6-digit code from your authenticator app.'
                        : 'Enter the 6-digit code sent to your email.'}
                </p>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-primary font-medium">
                    {method === 'totp'
                        ? <><Smartphone className="w-3.5 h-3.5" /> Authenticator App</>
                        : <><Mail className="w-3.5 h-3.5" /> Email Code</>}
                </div>
            </div>
            {error && (
                <div className="flex items-center gap-2 p-3 mb-6 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-xl">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {error}
                </div>
            )}
            <div className="flex justify-center mb-6">
                {useBackup ? (
                <Input
                    aria-label="Backup code"
                    autoComplete="off"
                    autoFocus
                    maxLength={14}
                    placeholder="xxxx-xxxx-xxxx"
                    value={code}
                    onChange={e => setCode(e.target.value.trim())}
                    onKeyDown={e => { if (e.key === 'Enter') handleVerify(); }}
                    className={cn(inputCls, 'h-14 w-72 text-center font-mono text-xl tracking-wider')}
                />
                ) : (
                <Input
                    aria-label="6-digit code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={6}
                    placeholder="••••••"
                    value={code}
                    onChange={e => {
                        const v = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setCode(v);
                        if (v.length === 6) handleVerify(v);
                    }}
                    className={cn(inputCls, 'h-14 w-60 text-center font-mono text-2xl tracking-[0.5em] indent-[0.5em]')}
                />
                )}
            </div>
            <label className="flex items-center gap-2 mb-6 cursor-pointer select-none">
                <input
                    type="checkbox"
                    checked={trust}
                    onChange={e => setTrust(e.target.checked)}
                    className="w-4 h-4 accent-primary rounded-md"
                />
                <span className="text-sm text-muted-foreground">Trust this device for 30 days</span>
            </label>
            <Button
                onClick={() => handleVerify()}
                disabled={loading || !ready(code)}
                className={cn(btnPrimary, 'w-full h-12 text-base shadow-lg shadow-primary/20')}
            >
                {loading ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <ShieldCheck className="w-5 h-5 mr-2" />}
                {loading ? 'Verifying…' : 'Verify'}
            </Button>
            <button
                onClick={() => { setUseBackup(v => !v); setCode(''); setError(null); }}
                className="mt-4 w-full inline-flex items-center justify-center gap-1.5 text-sm text-primary hover:text-primary/80 transition-colors"
            >
                <KeyRound className="w-4 h-4" /> {useBackup ? 'Use my verification code instead' : 'Lost your phone? Use a backup code'}
            </button>
            {method === 'totp' && fallback && !emailed && (
                <button onClick={sendEmail} className="mt-3 w-full inline-flex items-center justify-center gap-1.5 text-sm text-primary hover:text-primary/80 transition-colors">
                    <Mail className="w-4 h-4" /> Can't use your app? Send a code by email
                </button>
            )}
            {emailed && <p className="mt-3 text-center text-sm text-success">We emailed a code to your address. It works for 10 minutes.</p>}
            <button
                onClick={onCancel}
                className="mt-4 w-full text-sm text-muted-foreground hover:text-muted-foreground/75 transition-colors"
            >
                ← Back to login
            </button>
        </motion.div>
    );
}
