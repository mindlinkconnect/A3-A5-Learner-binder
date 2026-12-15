import mariadb, { type Connection } from 'mariadb';

// One connection for every job lock: MySQL ties a GET_LOCK to the session that took it, and the lock goes away on its
// own if this process dies, so a crashed server never blocks the others.
let conn: Promise<Connection> | null = null;
const connect = () => (conn ??= mariadb
    .createConnection(String(process.env.DATABASE_URL).replace(/^mysql:/, 'mariadb:'))
    .then((c) => { c.on('error', () => { conn = null; }); return c; })
    .catch((e) => { conn = null; throw e; }));

/**
 * Runs a timed job only if no other server is running it now (MySQL GET_LOCK, no wait). Several backends can then
 * start the same timers without posting the ledger, sending reminders or escalating flags twice.
 * Returns undefined when another server has the job.
 */
export async function onlyOne<T>(job: string, fn: () => Promise<T>): Promise<T | undefined> {
    const key = `tracker:job:${job}`;
    let c: Connection;
    try {
        c = await connect();
        const [row] = await c.query('SELECT GET_LOCK(?, 0) AS got', [key]);
        if (Number(row?.got) !== 1) return undefined;
    } catch (e: any) {
        conn = null;
        // The driver's message can carry the connection URL (with its password): log the code only.
        console.error(`[job-lock] ${job}: could not take the lock (${e?.code ?? 'error'}), skipped this run`);
        return undefined;
    }
    try {
        return await fn();
    } finally {
        await c.query('SELECT RELEASE_LOCK(?)', [key]).catch(() => { conn = null; });
    }
}
