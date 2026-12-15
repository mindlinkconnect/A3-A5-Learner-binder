// Kept free of React Native so it can be tested with plain Node (nav.test.ts).
export type Nav = { route_path: string | null; can_read: boolean; can_create?: boolean; can_update?: boolean; children?: Nav[] };
/** What a role may do on one route: open it, and save on it (add or edit: the server's "save" needs either). */
export type Rights = { read: boolean; save: boolean };

/** Each route's rights in a navigation tree (myNavigation), children included. */
export function rightsOf(tree: Nav[]): Record<string, Rights> {
    const out: Record<string, Rights> = {};
    const walk = (list: Nav[]) => {
        for (const r of list) {
            if (r.route_path) out[r.route_path] = { read: r.can_read, save: !!(r.can_create || r.can_update) };
            if (r.children?.length) walk(r.children);
        }
    };
    walk(tree);
    return out;
}

/** Like the server's page guard: an action listed under several pages is allowed when any one of them allows it. */
export const allows = (rights: Record<string, Rights> | null, paths: string[], need: keyof Rights) => !rights || paths.some((p) => rights[p]?.[need]);

// The pages the server checks for each kind of save (backend/src/core/org/page-guard.ts), so a button shows exactly
// when the save would be allowed.
export const SAVES = {
    observation: ['/binder/observations', '/binder/learners'],
    classNote: ['/binder/observations'],
    portfolio: ['/binder/portfolio', '/binder/learners'],
    share: ['/binder/learners', '/binder/portfolio'],
    concern: ['/binder/records', '/binder', '/binder/learners'],
    kid: ['/binder/kid'],
    talk: ['/binder'],
    conferences: ['/binder/conferences'],
    family: ['/family', '/family/calendar', '/family/forms', '/family/privacy'],
};
