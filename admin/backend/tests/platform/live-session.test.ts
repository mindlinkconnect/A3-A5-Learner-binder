// An app on its own database learns of a new sign-in by event, a moment after it happens: a request in that moment
// must not be refused, so the app fetches the session (and the user) from their owner there and then.
import { afterEach, expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const db = memoryPrisma();
vi.mock('../../src/platform/lib/prisma.js', () => ({ default: db }));
const refreshCopy = vi.fn();
vi.mock('../../src/platform/core/replica/index.js', async (real) => ({ ...(await real<any>()), refreshCopy }));

await import('../../src/platform/config/index.js');
const { liveSession } = await import('../../src/platform/core/auth/security.js');
const { thisApp } = await import('../../src/platform/core/requests/index.js');

const claims = { id: 'u1', sid: 's1' };
const ownerRow = { id: 's1', user_id: 'u1', expires_at: new Date(Date.now() + 3_600_000), last_seen_at: new Date() };
refreshCopy.mockImplementation(async (model: string) => { if (model === 'SecurityLogin') await db.securityLogin.create({ data: ownerRow }); });

afterEach(async () => { refreshCopy.mockClear(); await db.securityLogin.deleteMany({}); vi.unstubAllEnvs(); thisApp.name = ''; });

it('fetches a session its copy does not have yet from the owner', async () => {
    vi.stubEnv('OWN_DATABASE', 'on');
    thisApp.name = 'office';
    expect((await liveSession(claims))?.id).toBe('s1');
    expect(refreshCopy).toHaveBeenCalledWith('SecurityLogin', [{ id: 's1' }]);
    expect(refreshCopy).toHaveBeenCalledWith('User', [{ id: 'u1' }]);
});

it('never asks when it owns the sessions itself', async () => {
    vi.stubEnv('OWN_DATABASE', 'on');
    thisApp.name = 'admin';
    expect(await liveSession(claims)).toBeNull();
    expect(refreshCopy).not.toHaveBeenCalled();
});

// A password re-check is written by admin and reaches the copy by event: the app asks the owner before refusing.
it("fetches a fresh password re-check its copy hasn't seen yet", async () => {
    const { requireStepUp, STEP_UP_REQUIRED } = await import('../../src/platform/core/auth/security.js');
    await db.securityLogin.create({ data: { ...ownerRow, stepped_up_at: null } });
    refreshCopy.mockImplementationOnce(async () => { await db.securityLogin.update({ where: { id: 's1' }, data: { stepped_up_at: new Date() } }); });
    vi.stubEnv('OWN_DATABASE', 'on');
    thisApp.name = 'binder';
    await expect(requireStepUp('s1')).resolves.toBeUndefined();
    expect(refreshCopy).toHaveBeenCalledWith('SecurityLogin', [{ id: 's1' }]);
    // Still stale at the owner: refused
    await db.securityLogin.update({ where: { id: 's1' }, data: { stepped_up_at: null } });
    refreshCopy.mockImplementationOnce(async () => {});
    await expect(requireStepUp('s1')).rejects.toThrow(STEP_UP_REQUIRED);
});
