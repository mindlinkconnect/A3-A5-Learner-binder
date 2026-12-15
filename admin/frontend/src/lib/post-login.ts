import { api } from '@tracker/ui/lib/api.ts';
import { useAuthStore } from '@tracker/ui/store/useAuthStore.ts';
import { authHandoffUrl } from '@tracker/ui/lib/auth-handoff.ts';
import { SHOP_NETWORK } from '@tracker/ui/lib/shop-network.ts';
import { appHost } from '@tracker/ui/lib/app-hosts.ts';
import { readPickedApps } from './picked-apps';
const MY_GROUP_DOMAIN_QUERY = `query { myGroupDomain }`;
const APP_DOMAIN = import.meta.env.PUBLIC_APP_DOMAIN || 'workstation.test';
const JOIN_STATUS_QUERY = 'query($c: String) { myJoinStatus(site_code: $c) { status } }';
/** /join for someone who came through a school's link and isn't in yet, or has no app yet and is waiting on a school. */
async function joinPath(token: string, roleId: string | null | undefined): Promise<string | null> {
    const { site_code } = readPickedApps();
    if (!site_code && roleId) return null;
    try {
        const res = await api.post('/graphql', { query: JOIN_STATUS_QUERY, variables: { c: site_code } }, { headers: { Authorization: `Bearer ${token}` } });
        const status: string | undefined = res.data?.data?.myJoinStatus?.status;
        if (site_code) return status && status !== 'member' ? `/join?site=${encodeURIComponent(site_code)}` : null;
        return status === 'pending' ? '/join' : null;
    } catch { return null; }
}
export async function postLoginRedirect(
    token: string,
    roleId: string | null | undefined,
    user?: any
): Promise<void> {
    const { port, protocol } = window.location;
    const portSuffix = port ? `:${port}` : '';
    // On the shop network there are no subdomains: everything stays on the address this page came from
    const rootOrigin = SHOP_NETWORK ? window.location.origin : `${protocol}//${import.meta.env.PUBLIC_LOGIN_HOST || APP_DOMAIN}${portSuffix}`;
    const setRes = await fetch(`${rootOrigin}/api/set-auth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
    });
    if (!setRes.ok) {
        const body = await setRes.text();
    }
    const join = await joinPath(token, roleId);
    if (join) {
        if (user) useAuthStore.getState().setAuth(user, token);
        window.location.replace(await authHandoffUrl(rootOrigin, token, join));
        return;
    }
    if (!roleId || SHOP_NETWORK) {
        if (user) useAuthStore.getState().setAuth(user, token);
        window.location.replace(await authHandoffUrl(rootOrigin, token));
        return;
    }
    try {
        const res = await api.post(
            '/graphql',
            { query: MY_GROUP_DOMAIN_QUERY },
            { headers: { Authorization: `Bearer ${token}` } },
        );
        const domain: string | null = res.data?.data?.myGroupDomain ?? null;
        console.log(domain);
        if (domain) {
            const portSuffix = port ? `:${port}` : '';
            const target = await authHandoffUrl(`${protocol}//${appHost(domain, APP_DOMAIN)}${portSuffix}`, token);
            if (user) useAuthStore.getState().setAuth(user, token);
            window.location.replace(target);
        } else {
            if (user) useAuthStore.getState().setAuth(user, token);
            window.location.replace(await authHandoffUrl(rootOrigin, token));
        }
    } catch (err) {
        if (user) useAuthStore.getState().setAuth(user, token);
        window.location.replace(await authHandoffUrl(rootOrigin, token));
    }
}