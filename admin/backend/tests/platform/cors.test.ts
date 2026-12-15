import { expect, it } from 'vitest';
import { isPrivateNetworkOrigin } from '../../src/platform/lib/cors.js';

it('accepts only private-network addresses for the shop network', () => {
    for (const o of ['http://192.168.1.20:4321', 'http://10.0.0.5:4321', 'http://172.16.4.2', 'https://172.31.255.1:443']) {
        expect(isPrivateNetworkOrigin(o), o).toBe(true);
    }
    for (const o of ['http://8.8.8.8:4321', 'http://172.32.0.1', 'http://192.169.1.1', 'http://192.168.1.300', 'http://evil.com', 'http://192.168.1.20.evil.com', 'http://192.168.1.20:4321/x']) {
        expect(isPrivateNetworkOrigin(o), o).toBe(false);
    }
});
