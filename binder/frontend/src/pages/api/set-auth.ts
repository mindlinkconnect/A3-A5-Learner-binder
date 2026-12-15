import type { APIRoute } from 'astro';
export const POST: APIRoute = async ({ request, cookies }) => {
    let token: string;
    try {
        const body = await request.json();
        token = body?.token;
        if (!token || typeof token !== 'string') throw new Error('missing token');
    } catch {
        return new Response(JSON.stringify({ error: 'Invalid request body' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }
    cookies.set('auth_token', token, {
        httpOnly: true,
        // Tablets on the shop network open the POS over plain http (http://192.168.1.20:4321), where a secure cookie is dropped
        secure: import.meta.env.PROD && import.meta.env.PUBLIC_SHOP_NETWORK !== 'on',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 7, 
        path: '/',
    });
    return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
    });
};