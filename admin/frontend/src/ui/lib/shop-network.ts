// Shop-network mode (PUBLIC_SHOP_NETWORK=on): tablets, phones and the kitchen screen open the POS by the PC's
// address on the shop's Wi-Fi (http://192.168.1.20:4321). An address has no subdomains, so every app is served
// from that one address and the sign-in stays there.
export const SHOP_NETWORK = import.meta.env.PUBLIC_SHOP_NETWORK === 'on';

const CONFIGURED_API = import.meta.env.PUBLIC_API_URL || 'http://localhost:4000';
const isLocal = (host: string) => host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost');

// Where the browser reaches the API. On another device "localhost" would be that device itself, so when the API is
// configured on localhost but the page came from elsewhere, use the machine the page came from.
export function apiUrl(configured: string = CONFIGURED_API, pageHost: string | null = typeof window !== 'undefined' ? window.location.hostname : null): string {
    if (!pageHost || isLocal(pageHost)) return configured;
    const url = new URL(configured);
    if (!isLocal(url.hostname)) return configured;
    url.hostname = pageHost;
    return url.toString().replace(/\/$/, '');
}
