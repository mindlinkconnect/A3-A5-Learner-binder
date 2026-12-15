// Creates the events database's tables (prisma/events.sql) in EVENTS_DATABASE_URL: npm run events:setup
// Safe to run again. The database itself, and a user that can reach it, are made beforehand (docs/DATABASE-SPLIT-PLAN.md).
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mariadb from 'mariadb';

const url = process.env.EVENTS_DATABASE_URL?.trim();
if (!url) { console.error('EVENTS_DATABASE_URL is not set: nothing to set up (events stay in this app\'s own database).'); process.exit(1); }
const sql = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'prisma', 'events.sql'), 'utf8');
const uri = new URL(url.replace(/^mysql:/, 'mariadb:'));
uri.searchParams.set('multipleStatements', 'true');
const conn = await mariadb.createConnection(uri.toString());
try {
    await conn.query(sql);
    console.log(`events database ready: ${new URL(url).pathname.slice(1)}`);
} finally {
    await conn.end();
}
