import { SHOP_NETWORK } from './shop-network';
export async function setAuthCookie(token: string): Promise<void> {
    await fetch('/api/set-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
    });
}
export async function clearAuthCookie(): Promise<void> {
    await fetch('/api/logout', { method: 'POST' });
}
// OAuth providers only trust the root domain, so login always happens there.
export function goToRootLogin(): void {
    if (SHOP_NETWORK) { window.location.href = '/api/logout'; return; }
    const { protocol, port } = window.location;
    const root = import.meta.env.PUBLIC_LOGIN_HOST || import.meta.env.PUBLIC_APP_DOMAIN || 'localhost';
    window.location.href = `${protocol}//${root}${port ? `:${port}` : ''}/api/logout`;
}