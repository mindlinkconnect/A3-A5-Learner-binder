import axios from 'axios';
import { useAuthStore } from '../store/useAuthStore';
import { clearAuthCookie, goToRootLogin } from './auth-cookie';
import { apiUrl } from './shop-network';
import { SERVICES, servicesAdapter } from './api-routing';
export const api = axios.create({
    baseURL: apiUrl(),
    headers: {
        'Content-Type': 'application/json',
    },
    withCredentials: true,
});
// Each app as its own server: GraphQL goes to the app that owns the fields asked for (lib/api-routing.ts).
if (SERVICES) api.defaults.adapter = servicesAdapter();
api.interceptors.request.use(async (config) => {
    const token = useAuthStore.getState().token;
    if (token) {
        config.headers['Authorization'] = `Bearer ${token}`;
    }
    const { useOrgStore } = await import('../store/useOrgStore');
    const { company } = useOrgStore.getState();
    if (company) config.headers['x-company-id'] = company.id;
    const { useBranchStore } = await import('../store/useBranchStore');
    const branch = useBranchStore.getState().selected;
    if (branch) config.headers['x-branch-id'] = branch.id;
    if (config.method === 'post' && config.data) {
        const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
        const isMutation = typeof body?.query === 'string' && /^\s*mutation\b/i.test(body.query);
        if (isMutation) {
            const { getCsrfToken } = await import('./csrf');
            const csrfToken = await getCsrfToken();
            config.headers['x-csrf-token'] = csrfToken;
        }
    }
    return config;
});
let isLoggingOut = false;
async function handleSessionExpired() {
    if (isLoggingOut) return;
    isLoggingOut = true;
    try {
        useAuthStore.getState().logout();
        await clearAuthCookie();
    } finally {
        goToRootLogin();
    }
}
api.interceptors.response.use(
    async (res) => {
        const errors: Array<{ extensions?: { code?: string } }> = res.data?.errors ?? [];
        const isUnauthenticated = errors.some(
            (e) => e?.extensions?.code === 'UNAUTHENTICATED'
        );
        if (isUnauthenticated) {
            await handleSessionExpired();
        }
        // The company requires 2FA for this role and it's off: send them to set it up.
        if (errors.some((e) => e?.extensions?.code === 'TWO_FA_REQUIRED') && !window.location.pathname.startsWith('/profile')) {
            window.location.href = '/profile?tab=2fa';
        }
        return res;
    },
    async (error) => {
        // A query the schema rejects comes back as HTTP 400: show its message, not axios's "status code 400".
        const gqlMessage = error.response?.data?.errors?.[0]?.message;
        if (gqlMessage) error.message = gqlMessage;
        if (error.response?.status === 401) {
            await handleSessionExpired();
        }
        if (error.response?.status === 403) {
            const { invalidateCsrfToken } = await import('./csrf');
            invalidateCsrfToken();
        }
        return Promise.reject(error);
    }
);
