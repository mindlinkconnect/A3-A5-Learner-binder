import { useEffect, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { api } from '@tracker/ui/lib/api.ts';
type Preview = { company_name: string; email: string; has_account: boolean };
const gql = async (query: string, variables: Record<string, unknown>) => {
  const r = await api.post('/graphql', { query, variables });
  if (r.data.errors) throw new Error(r.data.errors[0]?.message);
  return r.data.data;
};
const field = 'w-full px-3 py-2 text-sm text-foreground bg-background border border-border rounded-lg';
// Opened from the invite email. A button, not auto-accept on load, so mail scanners that prefetch links can't use it up.
// An invitee without an account sets their name and password here; the emailed link proves the address is theirs.
export function AcceptInvite() {
  const code = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('code')?.trim() ?? '' : '';
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [account, setAccount] = useState({ first_name: '', last_name: '', password: '' });
  const [joined, setJoined] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(code ? null : 'No invite code in this link.');
  useEffect(() => {
    if (!code) return;
    gql('query($c:String!){ memberInvitePreview(code:$c){ company_name email has_account } }', { c: code })
      .then((d) => setPreview(d.memberInvitePreview))
      .catch((e) => setError(e.message));
  }, [code]);
  const accept = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const d = await gql(
        'mutation($c:String!,$f:String,$l:String,$p:String){ acceptMemberInvite(code:$c, first_name:$f, last_name:$l, password:$p) }',
        { c: code, f: account.first_name, l: account.last_name, p: account.password },
      );
      setJoined(d.acceptMemberInvite);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const set = (k: keyof typeof account) => (e: React.ChangeEvent<HTMLInputElement>) => setAccount({ ...account, [k]: e.target.value });
  return (
    <div className="w-full max-w-md p-8 bg-card backdrop-blur-xl border border-border shadow-2xl rounded-3xl text-center">
      <div className="flex flex-col items-center gap-4">
        <div className="p-3 text-primary bg-primary/10 border border-primary/20 rounded-2xl shadow-sm">
          <ShieldCheck className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {joined ? `You joined ${joined}` : preview ? `You've been invited to ${preview.company_name}` : "You've been invited"}
        </h1>
        {preview && !joined && <p className="text-sm text-muted-foreground">{preview.email}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {joined ? (
          <a href="/login" className="px-4 py-2 text-sm font-medium text-primary-foreground bg-primary rounded-lg">Log in</a>
        ) : preview && (
          <form onSubmit={accept} className="flex flex-col items-stretch w-full gap-3 text-left">
            {!preview.has_account && (
              <>
                <p className="text-sm text-muted-foreground text-center">Create your account to join.</p>
                <input aria-label="First name" placeholder="First name" required maxLength={100} autoComplete="given-name" value={account.first_name} onChange={set('first_name')} className={field} />
                <input aria-label="Last name" placeholder="Last name" required maxLength={100} autoComplete="family-name" value={account.last_name} onChange={set('last_name')} className={field} />
                <input aria-label="Password" placeholder="Password (6+ characters)" type="password" required minLength={6} autoComplete="new-password" value={account.password} onChange={set('password')} className={field} />
              </>
            )}
            <button type="submit" disabled={busy} className="flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-primary-foreground bg-primary rounded-lg disabled:opacity-50">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Accept invitation
          </button>
          </form>
        )}
      </div>
    </div>
  );
}
