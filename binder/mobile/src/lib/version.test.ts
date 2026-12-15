// node src/lib/version.test.ts
import assert from 'node:assert/strict';
import { older, updateState } from './version.ts';

assert.equal(older('1.2.9', '1.2.10'), true);
assert.equal(older('1.10.0', '1.9.9'), false);
assert.equal(older('1.2', '1.2.0'), false);
assert.equal(older('1.2.0', '1.2.0'), false);
assert.equal(older('0.9.0-beta', '1.0.0'), true);

const info = (min: string | null, update_by: string | null = null) => ({ min, update_by, store: { ios: null, android: null } });
const now = new Date('2026-11-16T10:00:00Z');
assert.deepEqual(updateState(null, '1.0.0', now), { kind: 'ok' }, 'server unreachable or older: never block');
assert.deepEqual(updateState(info(null), '1.0.0', now), { kind: 'ok' });
assert.deepEqual(updateState(info('1.0.0'), '1.0.0', now), { kind: 'ok' });
assert.equal(updateState(info('1.1.0'), '1.0.0', now).kind, 'soon', 'no deadline: banner only');
assert.equal(updateState(info('1.1.0', '2026-11-20'), '1.0.0', now).kind, 'soon');
assert.equal(updateState(info('1.1.0', '2026-11-15'), '1.0.0', now).kind, 'required');
assert.equal(updateState(info('1.1.0', 'not a date'), '1.0.0', now).kind, 'soon', 'a bad date never locks anyone out');
console.log('version ok');
