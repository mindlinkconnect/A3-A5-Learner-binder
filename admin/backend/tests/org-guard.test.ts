import { expect, it } from 'vitest';
import { canTouchOwner, pageInGroup } from '../src/platform/core/org/context.js';
import { assertCanCreateCompany } from '../src/modules/org/service.js';

it('keeps a company private to its members, platform admins included', () => {
    expect(canTouchOwner(90, 'fnb', 'fnb')).toBe(true);
    expect(canTouchOwner(90, 'fnb', 'other')).toBe(false);
    expect(canTouchOwner(100, 'fnb', 'other')).toBe(false);
    expect(canTouchOwner(100, null, 'fnb')).toBe(false);
    expect(canTouchOwner(90, null, 'fnb')).toBe(false);
});

it('lets only platform admins touch platform-wide records', () => {
    expect(canTouchOwner(100, null, null)).toBe(true);
    expect(canTouchOwner(100, 'fnb', null)).toBe(true);
    expect(canTouchOwner(90, 'fnb', null)).toBe(false);
    expect(canTouchOwner(90, 'fnb', undefined)).toBe(true);
});

it('opens a page only on the subdomain its route belongs to', () => {
    const routes = [
        { route_path: '/security/users', group_id: 'admin' },
        { route_path: '/dashboard', group_id: 'app' },
        { route_path: '/proxy', group_id: 'app' },
        { route_path: '/proxy/combo', group_id: 'admin' },
        { route_path: null, group_id: 'app' },
    ];
    expect(pageInGroup('/security/users/edit/42', routes, 'app')).toBe(false);
    expect(pageInGroup('/security/users/edit/42', routes, 'admin')).toBe(true);
    expect(pageInGroup('/Security//Users/', routes, 'app')).toBe(false); // case, double and trailing slashes
    expect(pageInGroup('/security/%75sers', routes, 'app')).toBe(false); // percent-encoded
    expect(pageInGroup('/security/usersx', routes, 'app')).toBe(true); // not under /security/users
    expect(pageInGroup('/proxy/combo/7', routes, 'app')).toBe(false); // the longest route owns it
    expect(pageInGroup('/proxy/other', routes, 'app')).toBe(true);
    expect(pageInGroup('/profile', routes, 'app')).toBe(true); // no route owns it
    expect(pageInGroup('/security/users', routes, null)).toBe(true); // no subdomain scope
});

it('allows one company per account, more for platform admins', async () => {
    const tx = (companies: number) => {
        const calls: string[] = [];
        return {
            calls,
            $queryRaw: async (sql: TemplateStringsArray) => { calls.push(sql.join('?')); return []; },
            userCompanyRole: { count: async () => companies },
        } as any;
    };
    const owner = { id: 'u1', permission: { hierarchy_rank: 90 } };
    const fresh = tx(0);
    await expect(assertCanCreateCompany(fresh, owner)).resolves.toBeUndefined();
    expect(fresh.calls[0]).toContain('FOR UPDATE'); // two requests at once wait for each other
    await expect(assertCanCreateCompany(tx(1), owner)).rejects.toThrow('You already belong to a company.');
    await expect(assertCanCreateCompany(tx(1), { id: 'u2' })).rejects.toThrow();
    await expect(assertCanCreateCompany(tx(3), { id: 'u3', permission: { hierarchy_rank: 100 } })).resolves.toBeUndefined();
});
