export type Ctx = { user: any; req: any; res: any };
export function requireUser(ctx: Ctx) {
    if (!ctx.user) throw new Error('Not authenticated');
    return ctx.user;
}
export function requireRank(ctx: Ctx, minRank: number) {
    const user = requireUser(ctx);
    const rank = Number(user?.permission?.hierarchy_rank ?? 0);
    if (rank < minRank) throw new Error(`Permission denied: requires rank ${minRank}+`);
    return user;
}
export const jsonify = <T>(x: T): T => JSON.parse(JSON.stringify(x));
export const j = async <T>(p: Promise<T>): Promise<T> => jsonify(await p);