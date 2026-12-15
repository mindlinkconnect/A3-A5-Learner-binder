import type { APIRoute } from 'astro';
import { safeRedirectPath } from '@tracker/ui/lib/auth-handoff.ts';
// Entry point of a cross-subdomain login hand-off. The code is redeemed by
// /api/auth-hydrate, which then sets the auth cookie via /api/set-auth.
export const GET: APIRoute = async ({ request, url }) => {
    const code = url.searchParams.get('code');
    if (!code) {
        return Response.redirect(new URL('/login', request.url), 302);
    }
    const hydrateUrl = new URL('/api/auth-hydrate', request.url);
    hydrateUrl.searchParams.set('code', code);
    hydrateUrl.searchParams.set('to', safeRedirectPath(url.searchParams.get('to')));
    return new Response(null, {
        status: 302,
        headers: { Location: hydrateUrl.toString(), 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' },
    });
};
