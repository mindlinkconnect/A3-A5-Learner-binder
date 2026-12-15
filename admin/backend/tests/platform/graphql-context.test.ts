// The request context is built by every app, on its own database too (OWN_DATABASE=on), where the identity tables are
// copies (core/replica COPIES): it must ask only for what those copies have.
import { existsSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { memoryPrisma } from './helpers/memoryPrisma.js';

const OFFICE_SCHEMA = new URL('../../../../office/backend/prisma/schema', import.meta.url);
const db = memoryPrisma(existsSync(OFFICE_SCHEMA) ? OFFICE_SCHEMA.pathname.replace(/^\/(\w:)/, '$1') : undefined);
vi.mock('../../src/platform/lib/prisma.js', () => ({ default: db }));

await import('../../src/platform/config/index.js');
const { buildGraphQLContext } = await import('../../src/platform/lib/graphql-context.js');
const { runWithOrgContext } = await import('../../src/platform/core/org/context.js');
const { issueSession } = await import('../../src/platform/core/auth/security.js');

it('signs a user in on an app that keeps only the identity copies', async () => {
    await db.user.create({ data: { id: 'u1', email: 'u1@example.com', username: 'u1', first_name: 'U', last_name: 'One' } });
    const token = await issueSession('u1', { ip: '10.0.0.7', headers: {}, socket: {} } as any);
    const ctx = await runWithOrgContext({ companyId: null, branchId: null, userId: null }, () => buildGraphQLContext({ req: { headers: { authorization: `Bearer ${token}` }, cookies: {} } as any, res: {} as any }));
    expect(ctx.user?.id).toBe('u1');
});
