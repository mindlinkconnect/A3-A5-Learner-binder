// MCP: an API collection.
import { call, section, isEntry, runApps, type Session } from './lib.js';
export async function mcp(s: Session) {
    await section('API collection', async () => (await call(s, '{ apiCollections { id } }')).apiCollections.length > 0, async () => {
        await call(s, 'mutation { createApiCollection(name: "Sample requests") { id } }');
    });
}
// Run on its own: npx tsx prisma/sample/mcp.ts  (npm run prisma:seed::mcp)
if (isEntry(import.meta.url)) runApps([['mcp', mcp]]).catch((e) => { console.error(e.message ?? e); process.exit(1); });
