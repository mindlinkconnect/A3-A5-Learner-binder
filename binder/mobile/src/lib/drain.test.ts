// node src/lib/drain.test.ts  (Node 22.18+ runs TypeScript directly)
import assert from 'node:assert/strict';
import { drain, type Queued } from './drain.ts';

class Refused extends Error {}
const q = (id: string, error?: string): Queued => ({ client_id: id, input: {}, name: id, at: '', error });
const run = (items: Queued[], fail: Record<string, 'net' | 'refused'>) => {
    const sent: string[] = [];
    return drain(items, async (x) => {
        if (fail[x.client_id] === 'net') throw new Error('offline');
        if (fail[x.client_id] === 'refused') throw new Refused('closed');
        sent.push(x.client_id);
    }, (e) => e instanceof Refused).then((left) => ({ sent, left: left.map((x) => x.client_id + (x.error ? `!${x.error}` : '')) }));
};

assert.deepEqual(await run([q('a'), q('b')], {}), { sent: ['a', 'b'], left: [] });
// Offline at b: b and everything after it wait, in order.
assert.deepEqual(await run([q('a'), q('b'), q('c')], { b: 'net' }), { sent: ['a'], left: ['b', 'c'] });
// Refused: marked and kept, the rest still go.
assert.deepEqual(await run([q('a'), q('b')], { a: 'refused' }), { sent: ['b'], left: ['a!closed'] });
// An entry already refused is not resent.
assert.deepEqual(await run([q('a', 'closed'), q('b')], {}), { sent: ['b'], left: ['a!closed'] });
console.log('drain: ok');
