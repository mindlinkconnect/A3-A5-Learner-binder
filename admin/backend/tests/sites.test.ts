// Sites: the Super Administrator registers each school's site (its code, school and apps); the sign-in page asks
// siteInfo for the school's name and apps
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
vi.mock('../src/platform/lib/prisma.js', () => ({ default: db }));
vi.mock('../src/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn(async () => {}) }));
const { sitesResolvers } = await import('../src/modules/sites/index.js');
const Q = sitesResolvers.Query, M = sitesResolvers.Mutation;

const as = (rank: number) => ({ user: { id: 'u-admin', permission: { hierarchy_rank: rank } }, req: {}, res: {} });
const superAdmin = as(100);
const input = (over: Record<string, unknown> = {}) => ({ code: 'stmarys', name: "St. Mary's", company_id: 'c1', group_ids: ['g-binder'], ...over });

beforeEach(async () => {
    db._reset();
    await db.company.create({ data: { id: 'c1', name: "St. Mary's School" } });
    await db.company.create({ data: { id: 'c-gone', name: 'Closed', deleted_at: new Date() } });
    for (const [id, name, domain, active] of [['g-binder', 'Binder', 'binder', true], ['g-hr', 'HR', 'hr', true], ['g-admin', 'Admin', 'admin', true], ['g-family', 'Family', 'family', true], ['g-off', 'Old', 'old', false]] as const) {
        await db.securityGroup.create({ data: { id, name, domain, is_active: active, is_selectable: domain === 'hr' } });
    }
});

describe('saveSite', () => {
    it('creates and edits a site with its apps', async () => {
        const site = await M.saveSite(null, { input: input({ code: ' StMarys ', website: 'https://stmarys.edu' }) }, superAdmin);
        expect(site).toMatchObject({ code: 'stmarys', name: "St. Mary's", company_id: 'c1', website: 'https://stmarys.edu', is_active: true });
        expect((await Q.sites(null, {}, superAdmin)).map((s: any) => [s.code, s.company_name, s.apps.map((a: any) => a.name)])).toEqual([['stmarys', "St. Mary's School", ['Binder']]]);
        const edited = await M.saveSite(null, { input: input({ id: site.id, name: 'St Marys', group_ids: ['g-binder', 'g-hr'] }) }, superAdmin);
        expect(edited.name).toBe('St Marys');
        expect(db._rows('siteApp').map((a: any) => a.group_id).sort()).toEqual(['g-binder', 'g-hr']);
    });

    it.each([['St Marys'], ['ab'], ['a'.repeat(41)], ['st_marys']])('refuses the code %j', async (code) => {
        await expect(M.saveSite(null, { input: input({ code }) }, superAdmin)).rejects.toThrow(/lowercase letters, digits and -, 3 to 40/);
    });

    it('refuses a code another site uses', async () => {
        await M.saveSite(null, { input: input() }, superAdmin);
        await expect(M.saveSite(null, { input: input({ name: 'Other' }) }, superAdmin)).rejects.toThrow(/already used by another site/);
    });

    it('refuses the admin and family apps, inactive apps, and no apps', async () => {
        for (const g of ['g-admin', 'g-family', 'g-off', 'missing']) {
            await expect(M.saveSite(null, { input: input({ group_ids: [g] }) }, superAdmin)).rejects.toThrow(/can't be offered by a site/);
        }
        await expect(M.saveSite(null, { input: input({ group_ids: [] }) }, superAdmin)).rejects.toThrow(/at least one app/);
    });

    it('refuses a missing or deleted company', async () => {
        await expect(M.saveSite(null, { input: input({ company_id: 'c-gone' }) }, superAdmin)).rejects.toThrow(/Pick the school's company/);
    });

    it('only rank 100 may list or save sites', async () => {
        await expect(Q.sites(null, {}, as(90))).rejects.toThrow('Permission denied: requires rank 100+');
        await expect(M.saveSite(null, { input: input() }, as(90))).rejects.toThrow('Permission denied: requires rank 100+');
        await expect(Q.siteFormOptions(null, {}, as(90))).rejects.toThrow('Permission denied: requires rank 100+');
    });
});

describe('siteFormOptions', () => {
    it('offers live companies and the active apps a site may offer', async () => {
        const o = await Q.siteFormOptions(null, {}, superAdmin);
        expect(o.companies.map((c: any) => c.id)).toEqual(['c1']);
        expect(o.apps.map((a: any) => a.domain).sort()).toEqual(['binder', 'hr']);
    });
});

describe('siteInfo', () => {
    it('returns the school and apps, and null for an unknown or inactive code', async () => {
        const site = await M.saveSite(null, { input: input() }, superAdmin);
        expect(await Q.siteInfo(null, { code: 'STMARYS' }, {})).toEqual({
            code: 'stmarys', name: "St. Mary's", school: "St. Mary's School",
            apps: [{ id: 'g-binder', name: 'Binder', domain: 'binder', is_selectable: false }],
        });
        expect(await Q.siteInfo(null, { code: 'nope' }, {})).toBeNull();
        await M.setSiteActive(null, { id: site.id, active: false }, superAdmin);
        expect(await Q.siteInfo(null, { code: 'stmarys' }, {})).toBeNull();
    });

    it("doesn't offer an app switched off since the site was saved", async () => {
        await M.saveSite(null, { input: input({ group_ids: ['g-binder', 'g-hr'] }) }, superAdmin);
        await db.securityGroup.update({ where: { id: 'g-hr' }, data: { is_active: false } });
        expect((await Q.siteInfo(null, { code: 'stmarys' }, {}))!.apps.map((a: any) => a.domain)).toEqual(['binder']);
    });
});

describe('team pick', () => {
    it("site mutations don't need a team picked (they are company-wide; a requester has no team yet)", async () => {
        const { branchScopedMutations } = await import('../src/modules/index.js');
        for (const m of ['saveSite', 'setSiteActive', 'requestToJoin']) expect(branchScopedMutations.has(m)).toBe(false);
    });
});
