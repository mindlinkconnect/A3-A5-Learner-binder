// node src/lib/young.test.ts
import assert from 'node:assert/strict';
import { ageOn, locksFor } from './young.ts';

const now = new Date('2026-11-22T08:00:00Z');
// Age counts the birthday itself.
assert.equal(ageOn('2020-11-22', now), 6);
assert.equal(ageOn('2020-11-23', now), 5);
assert.equal(ageOn(null, now), null);

// Nina: 5, enrolled in August: not screened until 6, profile locked until a year after enrolling.
const nina = locksFor({ date_of_birth: '2021-03-14', enrolled_on: '2026-08-10T00:00:00Z', created_at: '2026-08-01T00:00:00Z' }, now);
assert.equal(nina.screen?.age, 5);
assert.equal(nina.screen?.eligible_from?.toISOString().slice(0, 10), '2027-03-14');
assert.equal(nina.profile?.unlock_on.toISOString().slice(0, 10), '2027-08-10');
assert.equal(nina.profile?.months, 3);

// Lia: 8, in her second year: nothing locked.
assert.deepEqual(locksFor({ date_of_birth: '2018-05-02', enrolled_on: '2025-06-01T00:00:00Z', created_at: '2025-06-01T00:00:00Z' }, now), { screen: null, profile: null });

// No birth date: not screened (the server can't tell the age), with no date to promise; no enrolled_on: created_at counts.
const unknown = locksFor({ date_of_birth: null, enrolled_on: null, created_at: '2026-11-01T00:00:00Z' }, now);
assert.deepEqual(unknown.screen, { age: null, eligible_from: null });
assert.equal(unknown.profile?.months, 0);
console.log('young: all passed');
