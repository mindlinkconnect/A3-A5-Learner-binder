import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/client.js';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import prisma from './prisma.js';

// The events database (docs/DATABASE-SPLIT-PLAN.md): the channel between apps once each has its own database. Each app
// still writes its events to its own domain_events, in the same transaction as the change; the relay forwards them
// here (core/events/bus.ts). Unset, or the same as DATABASE_URL: this app's own database, as before.
const url = process.env.EVENTS_DATABASE_URL?.trim();
export const eventsDbSeparate = !!url && url !== process.env.DATABASE_URL?.trim();
export const eventsDb: typeof prisma = eventsDbSeparate ? new PrismaClient({ adapter: new PrismaMariaDb(url!) } as any) : prisma;
