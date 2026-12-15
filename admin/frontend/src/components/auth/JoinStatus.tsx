import { useEffect, useState } from 'react';
import { Clock, Loader2, School } from 'lucide-react';
import { api } from '@tracker/ui/lib/api.ts';
type App = { id: string; name: string };
type Status = { school: string; status: 'member' | 'pending' | 'rejected' | 'none'; app_name: string | null; apps: App[] };
const gql = async (query: string, variables: Record<string, unknown>) => {
  const r = await api.post('/graphql', { query, variables });
  if (r.data.errors) throw new Error(r.data.errors[0]?.message);
  return r.data.data;
};
const FIELDS = 'school status app_name apps { id name }';
const btn = 'flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-primary-foreground bg-primary rounded-lg disabled:opacity-50';
// After signing in through a school's link (?site=code), or while a request is still waiting: where the person stands
// with that school. Signing in alone never adds anyone; they ask here and the school's admin approves.
export function JoinStatus() {
  const code = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('site')?.trim() || null : null;
  const [state, setState] = useState<Status | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [app, setApp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    gql(`query($c: String) { myJoinStatus(site_code: $c) { ${FIELDS} } }`, { c: code })
      .then((d) => { setState(d.myJoinStatus); setApp(d.myJoinStatus?.apps?.[0]?.id ?? ''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoaded(true));
  }, [code]);
  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || !app) return;
    setBusy(true); setError(null);
    try { setState((await gql(`mutation($c: String!, $g: String!) { requestToJoin(site_code: $c, group_id: $g) { ${FIELDS} } }`, { c: code, g: app })).requestToJoin); }
    catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const s = state?.status;
  const title = !state ? (loaded ? "You're not waiting on a school" : 'Loading…')
    : s === 'pending' ? `Waiting for approval from ${state.school}`
    : s === 'member' ? `You're in ${state.school}`
    : `Ask to join ${state.school}`;
  return (
    <div className="w-full max-w-md p-8 bg-card backdrop-blur-xl border border-border shadow-2xl rounded-3xl text-center">
      <div className="flex flex-col items-center gap-4">
        <div className="p-3 text-primary bg-primary/10 border border-primary/20 rounded-2xl shadow-sm">
          {s === 'pending' ? <Clock className="w-8 h-8" /> : <School className="w-8 h-8" />}
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {!loaded && <Loader2 className="w-5 h-5 animate-spin text-primary" aria-label="Loading" />}
        {s === 'pending' && (
          <p className="text-sm text-muted-foreground">
            You asked to join{state!.app_name ? ` ${state!.app_name}` : ''}. The school's administrator will approve you, and we'll email you when they do.
          </p>
        )}
        {s === 'rejected' && <p className="text-sm text-muted-foreground">Your last request wasn't approved. You can ask again, or contact the school office.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {(s === 'none' || s === 'rejected') && code && (
          <form onSubmit={ask} className="flex flex-col items-stretch w-full gap-3 text-left">
            {state!.apps.length > 1 && (
              <label className="text-sm text-foreground">App
                <select value={app} onChange={(e) => setApp(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm bg-background border border-border rounded-lg">
                  {state!.apps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
            )}
            {state!.apps.length === 1 && <p className="text-sm text-muted-foreground text-center">for {state!.apps[0].name}</p>}
            <button type="submit" disabled={busy || !app} className={btn}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Ask to join</button>
          </form>
        )}
        {s === 'member' && <a href="/" className={btn}>Continue</a>}
        {loaded && !state && !error && <a href="/login" className={btn}>Back to sign in</a>}
        {error && !state && <a href={`/login${code ? `?site=${encodeURIComponent(code)}` : ''}`} className={btn}>Sign in</a>}
      </div>
    </div>
  );
}
