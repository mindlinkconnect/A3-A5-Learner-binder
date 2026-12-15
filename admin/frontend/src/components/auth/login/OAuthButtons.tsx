import { useState, useEffect } from 'react';
import { GoogleOAuthProvider, useGoogleLogin } from '@react-oauth/google';
import { Loader2 } from 'lucide-react';
import { useAuthStore } from '@tracker/ui/store/useAuthStore.ts';
import { api } from '@tracker/ui/lib/api.ts';
import { postLoginRedirect } from '../../../lib/post-login';
import { readPickedApps } from '../../../lib/picked-apps';
const LOGIN_WITH_PROVIDER = `
  mutation LoginWithProvider($provider: OAuthProviderType!, $provider_id: String!, $email: String!, $first_name: String!, $last_name: String!, $access_token: String!, $avatar_url: String, $group_ids: [String!], $signup: Boolean, $site_code: String) {
    loginWithProvider(provider: $provider, provider_id: $provider_id, email: $email, first_name: $first_name, last_name: $last_name, access_token: $access_token, avatar_url: $avatar_url, group_ids: $group_ids, signup: $signup, site_code: $site_code) {
      token
      user { id email firstName lastName role_id permission_id language }
    }
  }
`;
async function callLoginWithProvider(variables: object) {
    const response = await api.post('/graphql', { query: LOGIN_WITH_PROVIDER, variables: { ...variables, ...readPickedApps() } });
    if (response.data.errors) throw new Error(response.data.errors[0]?.message);
    return response.data.data.loginWithProvider;
}
interface Props { onError: (msg: string) => void; }
const btnClass = "flex items-center justify-center w-12 h-12 bg-card border border-border rounded-2xl hover:bg-muted hover:border-border transition-all disabled:opacity-50 shadow-sm";
function GoogleButtonInner({ onError, loading, setLoading }: Props & { loading: string | null; setLoading: (v: string | null) => void }) {
    const { setAuth } = useAuthStore();
    const login = useGoogleLogin({
        onSuccess: async (tr) => {
            setLoading('google');
            try {
                const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                    headers: { Authorization: `Bearer ${tr.access_token}` },
                });
                if (!userInfoRes.ok) throw new Error('Failed to fetch Google user info');
                const info = await userInfoRes.json();
                const { token, user } = await callLoginWithProvider({
                    provider: 'google', provider_id: info.sub, email: info.email,
                    first_name: info.given_name || '', last_name: info.family_name || '',
                    access_token: tr.access_token, avatar_url: info.picture || null,
                });
                await postLoginRedirect(token, user.role_id, user);
                setAuth(user, token);
            } catch (err: any) {
                onError(err.message || 'Google login failed');
            } finally {
                setLoading(null);
            }
        },
        onError: () => onError('Google login failed'),
    });
    return (
        <button type="button" onClick={() => login()} disabled={!!loading} className={btnClass} title="Continue with Google">
            {loading === 'google' ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /> : (
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
            )}
        </button>
    );
}
function GoogleButton({ clientId, onError, loading, setLoading }: Props & { clientId: string; loading: string | null; setLoading: (v: string | null) => void }) {
    return (
        <GoogleOAuthProvider clientId={clientId}>
            <GoogleButtonInner onError={onError} loading={loading} setLoading={setLoading} />
        </GoogleOAuthProvider>
    );
}
interface OAuthProviderConfig {
    provider: string;
    clientId: string;
}
export function OAuthButtons({ onError, top }: Props & { top?: boolean }) {
    const [loading, setLoading] = useState<string | null>(null);
    const [providers, setProviders] = useState<OAuthProviderConfig[]>([]);
    const [ready, setReady] = useState(false);
    useEffect(() => {
        api.get('/auth/config')
            .then(res => setProviders(res.data || []))
            .catch(() => setProviders([]))
            .finally(() => setReady(true));
    }, []);
    if (!ready) return null;
    if (providers.length === 0) return null;
    const getClientId = (provider: string) =>
        providers.find(p => p.provider === provider)?.clientId ?? '';
    const isEnabled = (provider: string) => !!getClientId(provider);
    const loginWithGitHub = () => {
        const clientId = getClientId('github');
        if (!clientId) { onError('GitHub client ID is not configured'); return; }
        const { protocol, hostname, port } = window.location;
        const portSuffix = port ? `:${port}` : '';
        const params = new URLSearchParams({
            client_id: clientId,
            scope: 'user:email',
            redirect_uri: `${protocol}//${hostname}${portSuffix}/auth/github/callback`,
        });
        window.location.href = `https://github.com/login/oauth/authorize?${params}`;
    };
    const loginWithFacebook = () => {
        const clientId = getClientId('facebook');
        if (!clientId) { onError('Facebook client ID is not configured'); return; }
        const { protocol, hostname, port } = window.location;
        const portSuffix = port ? `:${port}` : '';
        const params = new URLSearchParams({
            client_id: clientId,
            redirect_uri: `${protocol}//${hostname}${portSuffix}/auth/facebook/callback`,
            scope: 'email,public_profile',
            response_type: 'code',
        });
        window.location.href = `https://www.facebook.com/v19.0/dialog/oauth?${params}`;
    };
    const divider = (
        <div className="relative flex items-center">
            <div className="flex-grow border-t border-border" />
            <span className="mx-3 text-xs text-muted-foreground shrink-0">{top ? 'or sign up with email' : 'or continue with'}</span>
            <div className="flex-grow border-t border-border" />
        </div>
    );
    return (
        <div className="space-y-4">
            {!top && divider}
            <div className="flex items-center justify-center gap-3">
                {isEnabled('google') && (
                    <GoogleButton
                        clientId={getClientId('google')}
                        onError={onError}
                        loading={loading}
                        setLoading={setLoading}
                    />
                )}
                {isEnabled('facebook') && (
                    <button type="button" disabled={!!loading} className={btnClass} title="Continue with Facebook"
                        onClick={loginWithFacebook}>
                        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="#1877F2">
                            <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.513c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"/>
                        </svg>
                    </button>
                )}
                {isEnabled('github') && (
                    <button type="button" onClick={loginWithGitHub} disabled={!!loading} className={btnClass} title="Continue with GitHub">
                        {loading === 'github' ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /> : (
                            <svg className="w-5 h-5 text-foreground" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
                            </svg>
                        )}
                    </button>
                )}
                {isEnabled('apple') && (
                    <button type="button" disabled={!!loading} className={btnClass} title="Continue with Apple"
                        onClick={() => onError('Apple login coming soon')}>
                        <svg className="w-5 h-5 text-foreground" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/>
                        </svg>
                    </button>
                )}
            </div>
            {top && divider}
        </div>
    );
}
