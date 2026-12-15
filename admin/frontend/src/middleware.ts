import { defineMiddleware } from 'astro:middleware';
import { jwtVerify } from 'jose';
import { appHost, appOfHost } from '@tracker/ui/lib/app-hosts.ts';
const BASE_HOST = import.meta.env.PUBLIC_APP_DOMAIN || 'localhost';
// Where sign-in lives: the main domain unless PUBLIC_LOGIN_HOST names another host (e.g. admin.example.com).
const LOGIN_HOST = import.meta.env.PUBLIC_LOGIN_HOST || BASE_HOST;
// Tablets reach the PC by its address on the shop's Wi-Fi, which has no subdomains: every app is served on whatever
// address the request came to, showing the signed-in user's own app (lib/shop-network.ts).
const SHOP_NETWORK = import.meta.env.PUBLIC_SHOP_NETWORK === 'on';
// In Docker this server can't reach the backend at the browser's URL (docker-compose.yml sets API_INTERNAL_URL).
const API_URL   = process.env.API_INTERNAL_URL || import.meta.env.PUBLIC_API_URL || 'http://localhost:4000';
let subdomainCache: Set<string> = new Set();
let cacheExpiry = 0;
async function getSubdomains(): Promise<Set<string>> {
  if (Date.now() < cacheExpiry) return subdomainCache;
  try {
    const res = await fetch(`${API_URL}/graphql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'query { groupDomains }' }),
    });
    const json = await res.json();
    const domains: string[] = json?.data?.groupDomains ?? [];
    subdomainCache = new Set(domains.filter(Boolean));
    cacheExpiry    = Date.now() + 60_000;
  } catch {
  }
  return subdomainCache;
}
const PUBLIC_PATHS = new Set([
  '/login',
  '/signup',
  '/invite',
  '/family-invite',
  '/staff-invite',
  // A person's standing with a school (components/auth/JoinStatus.tsx): its data needs their sign-in, but the page must
  // open for people with no app yet or another app's home, who'd otherwise be sent elsewhere.
  '/join',
  '/reset-password',
  '/api/set-auth',
  '/api/set-auth-redirect',
  '/api/auth-hydrate',
  '/api/logout',
]);
function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith('/auth/')) return true;
  if (pathname.startsWith('/api/')) return true;
  // Menu photos, passed through from the API (pages/media/products/[...file].ts): public like the menu
  if (pathname.startsWith('/media/')) return true;
  // Guests ordering from a table's QR code (pages/order/[token].astro); the token is the key
  if (pathname.startsWith('/order/')) return true;
  // The online shop's public storefront (pages/shop/[slug].astro)
  if (pathname.startsWith('/shop/')) return true;
  // A supplier's purchase order (pages/supplier/po/[token].astro); the token is the key
  if (pathname.startsWith('/supplier/po/')) return true;
  // A delivery guest's tracking link (pages/track/[token].astro); the token is the key
  if (pathname.startsWith('/track/')) return true;
  // The attendance kiosk (pages/kiosk.astro): the clock device's key is the credential, and the face models it loads
  // /kid: Binder Kid mode on a class tablet; its own token is the credential, no staff sign-in on the device
  if (pathname === '/kiosk' || pathname === '/kid' || pathname.startsWith('/vendor/')) return true;
  return false;
}
// Must match the backend's JWT_SECRET. process.env is checked first so the
// deployed server can inject it at runtime; import.meta.env is baked in at build.
const rawJwtSecret = (process.env.JWT_SECRET || import.meta.env.JWT_SECRET || '').trim();
if (!rawJwtSecret && import.meta.env.PROD) {
  throw new Error(
    'JWT_SECRET is not set. Refusing to start in production with the built-in development secret — set JWT_SECRET to match the backend.'
  );
}
const JWT_SECRET = new TextEncoder().encode(
  rawJwtSecret || 'your-secret-key-change-in-production'
);
async function isValidToken(token: string): Promise<boolean> {
  try {
    await jwtVerify(token, JWT_SECRET);
    return true;
  } catch {
    return false;
  }
}
export const onRequest = defineMiddleware(async (context, next) => {
  const host = context.request.headers.get('host') || '';
  const url  = new URL(context.request.url);
  const hostWithoutPort   = host.split(':')[0];
  const parts             = hostWithoutPort.split('.');
  const possibleSubdomain = appOfHost(hostWithoutPort) ?? (parts.length > 1 ? parts[0].toLowerCase() : null);
  const knownSubdomains = await getSubdomains();
  let subdomain         = !SHOP_NETWORK && possibleSubdomain && knownSubdomains.has(possibleSubdomain)
    ? possibleSubdomain
    : null;
  context.locals.subdomain = subdomain ?? '';
  const cookieHeader = context.request.headers.get('cookie') || '';
  const authToken    = parseCookie(cookieHeader, 'auth_token');
  const portSuffix   = url.port ? `:${url.port}` : '';
  // OAuth providers only trust the root origin, so login/signup always live there.
  const rootOrigin   = `${url.protocol}//${SHOP_NETWORK ? hostWithoutPort : LOGIN_HOST}${portSuffix}`;
  const onSubdomain  = !SHOP_NETWORK && hostWithoutPort !== LOGIN_HOST;
  // Login/signup preselect this subdomain's app (and offer it even when it isn't selectable, e.g. admin).
  const appQuery     = subdomain ? `?app=${subdomain}` : '';
  if (isPublicPath(url.pathname)) {
    if (url.pathname === '/login' || url.pathname === '/signup') {
      if (authToken && await isValidToken(authToken)) {
        return Response.redirect(`${url.protocol}//${hostWithoutPort}${portSuffix}/`);
      }
      if (onSubdomain) return Response.redirect(`${rootOrigin}${url.pathname}${appQuery}`);
    }
    return next();
  }
  if (!authToken || !(await isValidToken(authToken))) {
    return Response.redirect(`${rootOrigin}/login${appQuery}`);
  }
  // Not cached: switching apps keeps the token but moves its home, so a cached home would bounce them back.
  const data = await gql(
    'query($path: String!, $domain: String) { mySubdomainAccess { home } pageInSubdomain(path: $path, domain: $domain) }',
    authToken, { path: url.pathname, domain: subdomain },
  ).catch(() => null);
  const access: { home: string | null } | null = data?.mySubdomainAccess ?? null;
  if (access) {
    // Everyone, platform admins included, is kept on their own group's subdomain;
    // users without a role (or whose group has no subdomain) stay on the root domain.
    const home = access.home && knownSubdomains.has(access.home) ? access.home : null;
    if (SHOP_NETWORK) {
      subdomain = home;
      context.locals.subdomain = home ?? '';
    } else if (subdomain !== home) {
      const host = home ? appHost(home, BASE_HOST) : LOGIN_HOST;
      // Apps sharing a host (PUBLIC_APP_HOSTS): already where they belong, so stay.
      if (host !== hostWithoutPort) return redirectWithLogin(`${url.protocol}//${host}${portSuffix}`, authToken);
      subdomain = home;
      context.locals.subdomain = home ?? '';
    }
  }
  // A page of another subdomain's routes (a typed or shared URL) doesn't open here.
  if (data?.pageInSubdomain === false) {
    return Response.redirect(`${url.protocol}//${hostWithoutPort}${portSuffix}/error?status=403`, 302);
  }
  return next();
});
async function gql(query: string, token: string, variables?: Record<string, unknown>): Promise<any> {
  const res = await fetch(`${API_URL}/graphql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  });
  return (await res.json())?.data;
}
// Cookies don't cross subdomains, so carry the login over with a single-use code.
async function redirectWithLogin(origin: string, token: string): Promise<Response> {
  try {
    const code = (await gql('mutation { createAuthHandoff }', token))?.createAuthHandoff;
    if (code) return Response.redirect(`${origin}/api/set-auth-redirect?code=${encodeURIComponent(code)}&to=/`, 302);
  } catch {
  }
  return Response.redirect(`${origin}/login`, 302);
}
function parseCookie(cookieHeader: string, name: string): string | null {
  const match = cookieHeader
    .split(';')
    .map(c => c.trim())
    .find(c => c.startsWith(name + '='));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}
