import { afterAll, expect, it } from 'vitest';
import { config } from '../../src/platform/config/index.js';
import { runWithOrgContext } from '../../src/platform/core/org/context.js';
import { ensureIndex, indexRows, matchPages, searchModelOf, searchRecords } from '../../src/platform/lib/search.js';
it('maps route codes and paths to searchable models', () => {
    expect(searchModelOf(null, '/admin/users')).toBe('user');
    expect(searchModelOf('Branches', null)).toBe('branch');
    expect(searchModelOf('constructor', 'dashboard')).toBeNull();
});
it('finds the caller\'s pages by name or path, closest names first', () => {
    const page = (name: string | null, route_path: string | null) => ({ route: { name, route_path } });
    const access = [page('API Instance', '/instance/api'), page('Instance', null), page('Database', '/instance/database'), page('Big Database', '/instance/big')];
    const names = (term: string) => matchPages(term, access).map((a) => a.route.name);
    expect(names('database')).toEqual(['Database', 'Big Database']);
    expect(names('DATA')).toEqual(['Database', 'Big Database']);
    expect(names('/instance/api')).toEqual(['API Instance']); // by path
    expect(names('instance')).toEqual(['API Instance', 'Database', 'Big Database']); // modules without a page are left out
    expect(matchPages('a', access, 2)).toHaveLength(2);
});
const withEs = it.skipIf(!config.elasticsearch.url);
const index = config.elasticsearch.index;
afterAll(async () => {
    if (!config.elasticsearch.url) return;
    await fetch(`${config.elasticsearch.url}/${config.elasticsearch.index}`, { method: 'DELETE' });
    config.elasticsearch.index = index;
});
withEs('finds records by prefix and typo, only in the caller\'s company', async () => {
    config.elasticsearch.index = 'global_search_test';
    await ensureIndex();
    await indexRows('branch', [
        { id: 'b1', company_id: 'c1', name: 'Acme Makati', code: 'MKT' },
        { id: 'b2', company_id: 'c2', name: 'Acme Cebu', code: 'CEB' },
        { id: 'b3', company_id: null, name: 'Acme Shared' },
    ]);
    const member = (...companies: string[]) => companies.map((company_id) => ({ company_id }));
    await indexRows('user', [
        { id: 'u1', first_name: 'Juan', last_name: 'Acmeson', email: 'juan@acme.test', username: 'juan', company_roles: member('c1') },
        { id: 'u2', first_name: 'Ana', last_name: 'Acmeroy', email: 'ana@acme.test', username: 'ana', company_roles: member('c2') },
        { id: 'u3', first_name: 'Solo', last_name: 'Acmelone', email: 'solo@acme.test', username: 'solo', company_roles: [] },
    ]);
    await indexRows('payment', [
        { id: 'p1', reference: 'ACME-001', currency: 'USD', user_id: 'u1', user: { company_roles: member('c1') } },
        { id: 'p2', reference: 'ACME-002', currency: 'USD', user_id: 'u2', user: { company_roles: member('c2') } },
    ]);
    await fetch(`${config.elasticsearch.url}/${config.elasticsearch.index}/_refresh`, { method: 'POST' });
    const ids = async (term: string, models: string[], companyId: string | null, userId: string | null = null) =>
        (await runWithOrgContext({ companyId, branchId: null, userId }, () => searchRecords(term, models))).map((h) => h.row.id).sort();
    expect(await ids('acm', ['branch'], 'c1')).toEqual(['b1', 'b3']);
    expect(await ids('acm', ['branch'], null)).toEqual(['b3']);
    expect(await ids('makatti', ['branch'], 'c1')).toEqual(['b1']); // typo
    expect(await ids('acm', ['branch'], 'c2')).toEqual(['b2', 'b3']);
    // Users and their payments: the active company's members only; without a company, the caller's own.
    expect(await ids('acm', ['user'], 'c1')).toEqual(['u1']);
    expect(await ids('acm', ['user'], 'c2')).toEqual(['u2']);
    expect(await ids('acm', ['user'], null, 'u3')).toEqual(['u3']);
    expect(await ids('acm', ['user'], null)).toEqual([]);
    expect(await ids('acme', ['payment'], 'c1')).toEqual(['p1']);
    expect(await ids('acme', ['payment'], null, 'u2')).toEqual(['p2']);
    const [hit] = await runWithOrgContext({ companyId: 'c1', branchId: null, userId: null }, () => searchRecords('acme.te', ['user']));
    expect(hit.key).toBe('email');
});
