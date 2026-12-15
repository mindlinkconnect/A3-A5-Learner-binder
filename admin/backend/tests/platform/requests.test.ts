// Writes to another app's data are requests to that app (docs/superpowers/specs/2026-12-12-database-per-app-design.md):
// askOwner posts to the owner's /internal/ask/<operation> with the service key, and the caller's company, team and
// user are set on the owner while it handles the request.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { askOwner, answerRequests, thisApp } from '../../src/platform/core/requests/index.js';
import { getOrgContext, runWithOrgContext } from '../../src/platform/core/org/context.js';

let server: Server;
let url: string;

beforeAll(async () => {
    process.env.SERVICE_TOKEN = 'test-service-key';
    const app = express();
    app.use(answerRequests('office', {
        echo: async (input) => ({ input, context: getOrgContext() }),
        refuse: async () => { throw new Error('A workflow needs at least one step'); },
    }));
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    process.env.OFFICE_INTERNAL_URL = url;
});
afterAll(() => { server.close(); });

it('refuses a request without the service key', async () => {
    const res = await fetch(`${url}/internal/ask/echo`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    expect(res.status).toBe(401);
});

it("carries the caller's company, team and user to the owner", async () => {
    const answer = await runWithOrgContext({ companyId: 'c1', branchId: 'b1', userId: 'u1' }, () => askOwner('office', 'echo', { a: 1 }));
    expect(answer).toEqual({ input: { a: 1 }, context: { companyId: 'c1', branchId: 'b1', userId: 'u1' } });
});

it('names the operation the owner does not answer', async () => {
    await expect(askOwner('office', 'nothing', {})).rejects.toThrow(/office doesn't answer nothing/);
});

it("passes the owner's error back to the caller", async () => {
    await expect(askOwner('office', 'refuse', {})).rejects.toThrow('A workflow needs at least one step');
});

it('answers its own requests in-process, without its address', async () => {
    const saved = process.env.OFFICE_INTERNAL_URL;
    delete process.env.OFFICE_INTERNAL_URL;
    thisApp.name = 'office';
    try {
        const answer = await runWithOrgContext({ companyId: 'c1', branchId: null, userId: 'u1' }, () => askOwner('office', 'echo', { a: 1 }));
        expect(answer).toEqual({ input: { a: 1 }, context: { companyId: 'c1', branchId: null, userId: 'u1' } });
        await expect(askOwner('office', 'nothing', {})).rejects.toThrow(/office doesn't answer nothing/);
        await expect(askOwner('office', 'refuse', {})).rejects.toThrow('A workflow needs at least one step');
    } finally {
        thisApp.name = '';
        process.env.OFFICE_INTERNAL_URL = saved;
    }
});
