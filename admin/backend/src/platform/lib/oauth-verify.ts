import { config } from '../config/index.js';

// Identity comes from the provider, never from the client: the access token is
// checked to belong to *our* app, then the profile is fetched with it.
export interface ProviderIdentity {
    provider_id: string;
    email: string | null;
    email_verified: boolean;
    first_name: string;
    last_name: string;
    avatar_url: string | null;
    bio?: string | null;
    location?: string | null;
    company?: string | null;
    blog?: string | null;
}

async function getJson(url: string, init?: RequestInit): Promise<any> {
    const res = await fetch(url, { ...init, headers: { Accept: 'application/json', ...(init?.headers ?? {}) } });
    if (!res.ok) throw new Error(`Provider rejected the token (${res.status})`);
    return res.json();
}

async function google(token: string): Promise<ProviderIdentity> {
    const info = await getJson(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`);
    const clientId = config.oauth.google.clientId;
    if (!clientId || (info.aud !== clientId && info.azp !== clientId)) throw new Error('Google token was not issued to this app');
    const u = await getJson('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } });
    if (u.sub !== info.sub) throw new Error('Google token mismatch');
    return {
        provider_id: String(u.sub),
        email: u.email ?? null,
        email_verified: u.email_verified === true || u.email_verified === 'true',
        first_name: u.given_name ?? '',
        last_name: u.family_name ?? '',
        avatar_url: u.picture ?? null,
    };
}

async function github(token: string): Promise<ProviderIdentity> {
    const { clientId, clientSecret } = config.oauth.github;
    if (!clientId || !clientSecret) throw new Error('GitHub login is not configured');
    // 200 only if the token was issued to our OAuth app.
    await getJson(`https://api.github.com/applications/${clientId}/token`, {
        method: 'POST',
        headers: {
            Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ access_token: token }),
    });
    const auth = { headers: { Authorization: `Bearer ${token}` } };
    const [u, emails] = await Promise.all([
        getJson('https://api.github.com/user', auth),
        getJson('https://api.github.com/user/emails', auth).catch(() => []),
    ]);
    const primary = Array.isArray(emails) ? emails.find((e: any) => e.primary) : null;
    const [first, ...rest] = String(u.name || u.login || '').split(' ');
    return {
        provider_id: String(u.id),
        email: primary?.email ?? null,
        email_verified: primary?.verified === true,
        first_name: first ?? '',
        last_name: rest.join(' '),
        avatar_url: u.avatar_url ?? null,
        bio: u.bio ?? null,
        location: u.location ?? null,
        company: u.company ?? null,
        blog: u.blog ?? null,
    };
}

async function facebook(token: string): Promise<ProviderIdentity> {
    const { clientId, clientSecret } = config.oauth.facebook;
    if (!clientId || !clientSecret) throw new Error('Facebook login is not configured');
    const debug = await getJson(
        `https://graph.facebook.com/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(`${clientId}|${clientSecret}`)}`,
    );
    if (!debug.data?.is_valid || String(debug.data.app_id) !== String(clientId)) throw new Error('Facebook token was not issued to this app');
    const u = await getJson(
        `https://graph.facebook.com/me?fields=id,first_name,last_name,email,picture.type(large)&access_token=${encodeURIComponent(token)}`,
    );
    if (String(u.id) !== String(debug.data.user_id)) throw new Error('Facebook token mismatch');
    return {
        provider_id: String(u.id),
        email: u.email ?? null,
        email_verified: !!u.email, // Facebook only returns confirmed emails
        first_name: u.first_name ?? '',
        last_name: u.last_name ?? '',
        avatar_url: u.picture?.data?.url ?? null,
    };
}

const VERIFIERS: Record<string, (token: string) => Promise<ProviderIdentity>> = { google, github, facebook };

export async function verifyProviderToken(provider: string, accessToken: string): Promise<ProviderIdentity> {
    const verify = VERIFIERS[provider];
    if (!verify) throw new Error(`Login with ${provider} is not supported`);
    if (!accessToken) throw new Error('Missing provider access token');
    return verify(accessToken);
}
