/** Record search an app runs its own way (the Binder: only the caller's classes and care team), registered by that app
 *  at start, so global search never imports the apps. */
export type AppHit = { kind: string; id: string; title: string; detail: string; link: string };
const searchers = new Map<string, (user: any, term: string) => Promise<AppHit[]>>();
export const registerAppSearch = (domain: string, fn: (user: any, term: string) => Promise<AppHit[]>) => { searchers.set(domain, fn); };
export const appSearch = (domain: string) => searchers.get(domain);
