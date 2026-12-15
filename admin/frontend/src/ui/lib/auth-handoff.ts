import { apiUrl } from './shop-network';

// Login hand-off to another subdomain: the link carries a 60s single-use code,
// never the JWT (URLs end up in history, logs and Referer headers).
export async function authHandoffUrl(origin: string, token: string, to = '/'): Promise<string> {
    const res = await fetch(`${apiUrl()}/graphql`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ query: 'mutation { createAuthHandoff }' }),
    });
    const code = (await res.json())?.data?.createAuthHandoff;
    if (!code) throw new Error('Could not carry your sign-in over. Please sign in again.');
    return `${origin}/api/set-auth-redirect?code=${encodeURIComponent(code)}&to=${encodeURIComponent(to)}`;
}

// Only same-site paths: "/x" but not "//evil.com" or "https://…".
export function safeRedirectPath(to: string | null): string {
    return to && to.startsWith('/') && !to.startsWith('//') && !to.startsWith('/\\') ? to : '/';
}
