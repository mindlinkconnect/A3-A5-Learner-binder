// Step-up re-check (SECURITY-PHASES S1.4). Sensitive actions (sharing a record, emergency access, school roles) answer
// STEP_UP_REQUIRED unless this session re-entered its password in the last five minutes. run() catches that, asks for
// the password (and authenticator code), re-checks, and runs the action again.
import { useRef, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { gql, inputCls, btnPrimary, btnGhost } from '../erp/_shared';

export function useStepUp() {
    const [open, setOpen] = useState(false);
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const pending = useRef<{ fn: () => Promise<unknown>; resolve: (v: unknown) => void; reject: (e: unknown) => void } | null>(null);

    /** Runs a sensitive action; if the server asks, confirms identity first and runs it again. */
    const run = <T,>(fn: () => Promise<T>): Promise<T> => fn().catch((e: any) => {
        if (!String(e?.message ?? '').startsWith('STEP_UP_REQUIRED')) throw e;
        return new Promise<T>((resolve, reject) => { pending.current = { fn, resolve: resolve as any, reject }; setPassword(''); setCode(''); setError(null); setOpen(true); });
    });
    const confirm = async () => {
        setBusy(true); setError(null);
        try {
            await gql(`mutation($p:String!,$c:String){ stepUp(password:$p, code:$c) }`, { p: password, c: code.trim() || null });
            setOpen(false);
            const p = pending.current!; pending.current = null;
            p.fn().then(p.resolve, p.reject);
        } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };
    const cancel = () => { setOpen(false); pending.current?.reject(new Error('Cancelled')); pending.current = null; };
    const dialog = open ? (
        <div role="dialog" aria-modal="true" aria-label="Confirm it's you" className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4">
            <div className="rounded-xl bg-card border border-border p-5 w-full max-w-sm space-y-3">
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-primary" /> Confirm it's you</h2>
                <p className="text-xs text-muted-foreground">This is a sensitive action. Enter your password, and your authenticator code if you use one. It counts for five minutes.</p>
                <label className="block space-y-1"><span className="text-xs text-muted-foreground">Password</span><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} autoFocus /></label>
                <label className="block space-y-1"><span className="text-xs text-muted-foreground">Authenticator or backup code (if you use one)</span><input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} className={inputCls} /></label>
                {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
                <div className="flex gap-2">
                    <button onClick={confirm} disabled={busy || !password} className={btnPrimary}>{busy && <Loader2 className="w-3 h-3 animate-spin" />} Confirm</button>
                    <button onClick={cancel} className={btnGhost}>Cancel</button>
                </div>
            </div>
        </div>
    ) : null;
    return { run, dialog };
}
