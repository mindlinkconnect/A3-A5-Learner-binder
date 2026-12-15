// The apps picked on the login/signup page. OAuth sign-ins leave the page, so they ride along in sessionStorage,
// with whether it was the signup page (an existing account then signs up for them instead of being refused) and the
// school's site code (?site=) the page was opened with, if any.
const KEY = 'auth_apps';
export function savePickedApps(ids: string[], signup = false, site_code: string | null = null) {
    try { sessionStorage.setItem(KEY, JSON.stringify({ ids, signup, site_code })); } catch {}
}
export function readPickedApps(): { group_ids: string[]; signup: boolean; site_code: string | null } {
    try {
        const { ids, signup, site_code } = JSON.parse(sessionStorage.getItem(KEY) || '{}');
        return { group_ids: Array.isArray(ids) ? ids : [], signup: signup === true, site_code: typeof site_code === 'string' && site_code ? site_code : null };
    } catch { return { group_ids: [], signup: false, site_code: null }; }
}
