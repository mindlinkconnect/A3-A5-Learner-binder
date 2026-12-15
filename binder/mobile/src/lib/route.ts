// A web link from a notification → the app screen showing the same thing, or null (no matching screen: stay put).
// Plain strings so the Node test can import it; callers cast to expo-router's Href.
export function appRoute(url: string | null, family: boolean): string | null {
    if (!url) return null;
    const path = url.split('?')[0];
    if (family) return ['/family/calendar', '/family/forms', '/family/privacy'].includes(path) ? path : path.startsWith('/family') ? '/family' : null;
    const learner = path.match(/^\/binder\/learners\/([0-9a-f-]{36})$/)?.[1];
    if (learner) return `/learner/${learner}`;
    if (path === '/binder/conferences') return '/conferences';
    if (path === '/binder/my-privacy') return '/my-privacy';
    return path.startsWith('/binder') ? '/' : null;
}
