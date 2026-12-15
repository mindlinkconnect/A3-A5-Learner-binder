// The integration providers (email, SMS) are admin's table (database per app): apps on their own database ask admin
// for the default one, admin reads it. Its credentials stay sealed on the way; the asking app opens them.
import { afterEach, expect, it, vi } from 'vitest';

const askOwner = vi.fn();
vi.mock('../../src/platform/core/requests/index.js', async (real) => ({ ...(await real<any>()), askOwner }));
const findFirst = vi.fn();
vi.mock('../../src/platform/lib/prisma.js', () => ({ default: { integrationProvider: { findFirst } } }));
const { thisApp } = await import('../../src/platform/core/requests/index.js');
const { defaultProvider, resolveDriver, encryptCredentials } = await import('../../src/platform/core/providers/registry.js');
const { SemaphoreSmsDriver, TwilioSmsDriver } = await import('../../src/platform/core/providers/sms-drivers.js');

const own = process.env.OWN_DATABASE;
afterEach(() => { process.env.OWN_DATABASE = own; thisApp.name = ''; askOwner.mockReset(); findFirst.mockReset(); });

it('an app on its own database asks admin for the default provider of a kind', async () => {
    process.env.OWN_DATABASE = 'on'; thisApp.name = 'pos';
    const sealed = encryptCredentials({ account_sid: 'AC1', auth_token: 't', from: '+1' });
    askOwner.mockResolvedValueOnce({ provider: 'twilio', credentials: sealed, config: null });
    expect(await resolveDriver('sms')).toBeInstanceOf(TwilioSmsDriver);
    expect(askOwner).toHaveBeenLastCalledWith('admin', 'integration.default', { kind: 'sms' });
    expect(findFirst).not.toHaveBeenCalled();
});

it('none set up: the built-in default, and no provider to report', async () => {
    process.env.OWN_DATABASE = 'on'; thisApp.name = 'pos';
    askOwner.mockResolvedValue(null);
    expect(await resolveDriver('sms')).toBeInstanceOf(SemaphoreSmsDriver);
    expect(await defaultProvider('sms')).toBeNull();
});

it('admin reads its own table', async () => {
    process.env.OWN_DATABASE = 'on'; thisApp.name = 'admin';
    findFirst.mockResolvedValueOnce({ provider: 'semaphore', credentials: null, config: null });
    expect(await defaultProvider('sms')).toMatchObject({ provider: 'semaphore' });
    expect(findFirst).toHaveBeenCalledWith({ where: { kind: 'sms', is_active: true, is_default: true } });
    expect(askOwner).not.toHaveBeenCalled();
});
