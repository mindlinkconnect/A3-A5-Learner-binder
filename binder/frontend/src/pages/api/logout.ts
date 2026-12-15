import type { APIRoute } from 'astro';
export const POST: APIRoute = async ({ cookies }) => {
    cookies.delete('auth_token', { path: '/' });
    return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
    });
};
// Navigated to on the root domain after a subdomain logout: its cookie is host-only, so clear it here too.
export const GET: APIRoute = async ({ cookies, redirect }) => {
    cookies.delete('auth_token', { path: '/' });
    return redirect('/login', 302);
};