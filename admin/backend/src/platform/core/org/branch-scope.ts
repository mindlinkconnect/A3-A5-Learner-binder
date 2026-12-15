/** Mutations that act inside one team (branch). Each server lists its own at start (modules/index.ts), so this shared
 *  code never imports the apps. */
let scoped: ReadonlySet<string> = new Set();
export const setBranchScopedMutations = (names: ReadonlySet<string>) => { scoped = names; };
export const isBranchScoped = (name: string) => scoped.has(name);
/** A server's team-scoped mutations: every mutation of its resolvers, less those of `exempt` (no team pick needed) and `deviceSigned` (no user). */
export const branchScopedOf = (resolvers: Record<string, any>[], exempt: Record<string, any>[] = [], deviceSigned: Iterable<string> = []): ReadonlySet<string> => {
    const skip = new Set(deviceSigned);
    return new Set(resolvers.filter((r) => !exempt.includes(r)).flatMap((r) => Object.keys(r.Mutation ?? {})).filter((n) => !skip.has(n)));
};
