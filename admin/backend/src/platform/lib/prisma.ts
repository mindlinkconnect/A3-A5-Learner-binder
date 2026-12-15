import 'dotenv/config'
import { PrismaClient } from '../generated/prisma/client.js'
import { PrismaMariaDb } from '@prisma/adapter-mariadb'

const WRITES = new Set(['create', 'createMany', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany'])
export type WriteWatcher = (model: string, operation: string, args: any, run: () => Promise<any>) => Promise<any>
let watcher: WriteWatcher | null = null
/** Sees every write through this client (core/replica announces changes to tables other apps copy). One at a time. */
export const watchWrites = (w: WriteWatcher | null) => { watcher = w }

const watched = (client: any) => client.$extends({
    query: {
        $allModels: {
            $allOperations({ model, operation, args, query }: any) {
                return watcher && WRITES.has(operation) ? watcher(model, operation, args, () => query(args)) : query(args)
            },
        },
    },
})

// The full schema's client on DATABASE_URL, until an app on its own database hands over its own (useAppClient).
let base: any = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL as string) } as any)
let current: any = watched(base)

/**
 * An app with its own database (docs/superpowers/specs/2026-12-12-database-per-app-design.md) passes its own client
 * at start: its schema holds the identity copy and the shared tables, shaped as the shared code expects.
 */
export function useAppClient(client: unknown) {
    base = client
    current = watched(client)
}

const IN_USE = Symbol.for('tracker.prisma.inUse')
/** Always the client in use now, so modules that imported it before useAppClient still reach the app's database. */
const forward = (target: () => any) => new Proxy({}, {
    get(_, key) {
        const client = target()
        // The client in use itself, for what is built on it once per client (erpDb)
        if (key === IN_USE) return client
        const value = Reflect.get(client, key)
        return typeof value === 'function' ? value.bind(client) : value
    },
})

// shortcut: typed as the full schema's client, though an app's own client has only its tables; a call to a table the
// app lacks fails at run time. Upgrade when the shared code no longer touches any app's own tables (design, step 9).
const prisma = forward(() => current) as unknown as PrismaClient
/** The same client without the write watcher: for reads the watcher itself makes. */
export const unwatched = forward(() => base) as unknown as PrismaClient
export default prisma
