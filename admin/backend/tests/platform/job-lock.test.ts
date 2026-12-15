import 'dotenv/config';
import { describe, it, expect } from 'vitest';
import mariadb from 'mariadb';
import { onlyOne } from '../../src/platform/lib/jobLock.js';

// Needs a real MySQL (GET_LOCK); CI's test job has none, so it runs where DATABASE_URL is set.
(process.env.DATABASE_URL ? describe : describe.skip)('onlyOne (timed jobs on several servers)', () => {
    it('skips the job while another server holds it, runs it once released', async () => {
        const other = await mariadb.createConnection(String(process.env.DATABASE_URL).replace(/^mysql:/, 'mariadb:'));
        try {
            await other.query('SELECT GET_LOCK(?, 0)', ['tracker:job:test-job']);
            let runs = 0;
            expect(await onlyOne('test-job', async () => ++runs)).toBeUndefined();
            expect(runs).toBe(0);
            await other.query('SELECT RELEASE_LOCK(?)', ['tracker:job:test-job']);
            expect(await onlyOne('test-job', async () => ++runs)).toBe(1);
            // released after the run: the other server can take it now
            const [row] = await other.query('SELECT GET_LOCK(?, 0) AS got', ['tracker:job:test-job']);
            expect(Number(row.got)).toBe(1);
        } finally {
            await other.end();
        }
    });
});
