// Apps in use: a company that runs only some apps loses the others' pages in the page guard, while a query shared with
// one of its own apps keeps working
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
let company: string | null = 'c1';
vi.mock('../src/platform/lib/prisma.js', () => ({ default: db }));
vi.mock('../src/platform/core/org/context.js', () => ({ getCompanyId: () => company }));
const apps = await import('../src/platform/core/org/apps.js');
const { assertPageAccess } = await import('../src/platform/core/org/page-guard.js');
const user = { permission_id: 'perm' };

beforeEach(async () => {
    db._reset();
    company = 'c1';
    await db.company.create({ data: { id: 'c1', name: 'Kain Co' } });
    for (const [id, name, domain, selectable] of [['g-hr', 'HR', 'hr', true], ['g-fin', 'Finance', 'finance', true], ['g-pos', 'POS', 'pos', true], ['g-admin', 'Admin', 'admin', false]] as const) {
        await db.securityGroup.create({ data: { id, name, domain, is_selectable: selectable, is_active: true } });
    }
    await db.securityPermission.create({ data: { id: 'perm', name: 'Manager', is_active: true } });
    for (const [id, group, path] of [['r-pay', 'g-hr', '/human_resources/payroll'], ['r-set', 'g-hr', '/human_resources/settings'], ['r-tb', 'g-fin', '/finance/financial-reports/trial-balance'], ['r-coa', 'g-fin', '/accounting/chart-of-accounts']]) {
        await db.securityRoute.create({ data: { id, group_id: group, route_path: path, name: path, is_active: true } });
        await db.securityAccessPermission.create({ data: { permission_id: 'perm', route_id: id, can_read: true, can_create: true, can_update: true } });
    }
    apps.forgetApps('c1');
});

describe('apps in use', () => {
    it('lists the selectable apps, all on until the company chooses, and never offers Admin', async () => {
        expect((await apps.companyApps('c1')).map((a) => [a.domain, a.on])).toEqual([['finance', true], ['hr', true], ['pos', true]]);
        expect(apps.offDomains({ apps_off: ['pos', 'admin', 'pos', 7] })).toEqual(['pos']);
    });
    it('switches apps off, keeps one on, and the page guard refuses the switched-off app', async () => {
        await expect(apps.setCompanyApps('c1', [])).rejects.toThrow(/at least one/);
        expect((await apps.setCompanyApps('c1', ['hr'])).map((a) => [a.domain, a.on])).toEqual([['finance', false], ['hr', true], ['pos', false]]);
        expect((db._rows('company')[0] as any).settings).toMatchObject({ apps_off: ['finance', 'pos'] });
        // A Finance-only query: refused, saying why
        await expect(assertPageAccess(user, 'query', ['trialBalance'])).rejects.toThrow(/switched off for this company/);
        // accounts is also allowed from HR settings, so HR keeps it
        await expect(assertPageAccess(user, 'query', ['accounts'])).resolves.toBeUndefined();
        await expect(assertPageAccess(user, 'query', ['payrollRuns'])).resolves.toBeUndefined();
        // Back on
        await apps.setCompanyApps('c1', ['hr', 'finance']);
        await expect(assertPageAccess(user, 'query', ['trialBalance'])).resolves.toBeUndefined();
    });
    it('changes nothing for a request with no company', async () => {
        await apps.setCompanyApps('c1', ['hr']);
        company = null;
        await expect(assertPageAccess(user, 'query', ['trialBalance'])).resolves.toBeUndefined();
    });
});
