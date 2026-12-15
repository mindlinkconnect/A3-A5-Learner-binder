import { api } from './api';
let csrfToken: string | null = null;
let fetchPromise: Promise<string> | null = null;
export async function getCsrfToken(): Promise<string> {
    if (csrfToken) return csrfToken;
    if (fetchPromise) return fetchPromise;
    fetchPromise = api.get('/csrf-token').then(res => {
        csrfToken = res.data.token as string;
        fetchPromise = null;
        return csrfToken;
    });
    return fetchPromise;
}
export function invalidateCsrfToken() {
    csrfToken = null;
    fetchPromise = null;
}