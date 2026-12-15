import prisma from '../../lib/prisma.js';
const TTL_MS = 60_000;
const cache = new Map<string, { at: number; industries: string[] }>();
type Reader = { company: { findUnique: (args: any) => Promise<{ settings: unknown } | null> } };
async function loadIndustries(tenantId: string, db: Reader): Promise<string[]> {
    const hit = cache.get(tenantId);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.industries;
    // The company is the tenant: industry flags live in its settings.
    const tenant = await db.company.findUnique({ where: { id: tenantId }, select: { settings: true } });
    const industries: string[] = ((tenant?.settings as any)?.industries ?? []) as string[];
    cache.set(tenantId, { at: Date.now(), industries });
    return industries;
}
/** Inside a transaction pass it (`tx`): the read then uses its connection, not a second one from the pool. */
export async function isIndustryEnabled(tenantId: string, key: string, db: Reader = prisma as unknown as Reader): Promise<boolean> {
    return (await loadIndustries(tenantId, db)).includes(key);
}
export function invalidateIndustryFlags(tenantId: string): void {
    cache.delete(tenantId);
}