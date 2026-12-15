// The Binder's own client, on its own database (tracker_binder): its tables, the copies of admin's and the shared tables.
import 'dotenv/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import shared from '@tracker/platform/lib/prisma.js';
import { PrismaClient } from './generated/prisma/client.js';

export const db = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL as string) });
/** What the Binder's code uses: the shared client (writes watched, as in every app), which startService points at db, typed as the Binder's. */
export default shared as unknown as PrismaClient;
