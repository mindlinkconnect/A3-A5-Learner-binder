// The per-IP limit (50 requests / 10 s) is for people; the apps' own calls to each other (copies, requests to an
// owner) all come from one address and carry the service key, so they are never limited.
import { describe, expect, it } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';

process.env.SERVICE_TOKEN = 'test-service-key';
const { ipBlockController } = await import('../../src/platform/lib/monitoring.js');

async function hits(headers: Record<string, string>, n: number) {
    const app = express();
    app.use(ipBlockController);
    app.get('/x', (_req, res) => res.json({ ok: true }));
    const server = app.listen(0);
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/x`;
    const codes: number[] = [];
    for (let i = 0; i < n; i++) codes.push((await fetch(url, { headers })).status);
    server.close();
    return codes;
}

describe('the per-IP rate limit', () => {
    it('lets the apps\' own calls through, with the service key', async () => {
        expect((await hits({ 'x-service-token': 'test-service-key' }, 60)).every((c) => c === 200)).toBe(true);
    });
    it('still limits everyone else, a wrong key included', async () => {
        expect(await hits({ 'x-service-token': 'guess' }, 60)).toContain(429);
    });
});
