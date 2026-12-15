// Where an app's web app lives: <app>.<PUBLIC_APP_DOMAIN>, unless PUBLIC_APP_HOSTS names its host, for hosts that
// aren't subdomains of one domain (e.g. Railway's): "admin=admin-web.up.railway.app,binder=binder-web.up.railway.app".
// Several apps may share a host (binder, family and therapy are one web app).
const HOSTS: Record<string, string> = Object.fromEntries(
    String(import.meta.env.PUBLIC_APP_HOSTS || '')
        .split(',')
        .map((pair) => pair.split('=').map((s) => s.trim()))
        .filter(([app, host]) => app && host),
);

export function appHost(app: string, base: string): string {
    return HOSTS[app] ?? `${app}.${base}`;
}

/** The first app PUBLIC_APP_HOSTS puts on this host, or null. */
export function appOfHost(host: string): string | null {
    return Object.keys(HOSTS).find((app) => HOSTS[app] === host) ?? null;
}
