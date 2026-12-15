// node src/lib/invite.test.ts
import assert from 'node:assert/strict';
import { parseInvite } from './invite.ts';

assert.deepEqual(parseInvite(' https://school.example/family-invite?code=abc123 '), { code: 'abc123', kind: 'family' });
assert.deepEqual(parseInvite('https://school.example/staff-invite?code=Zq9-_&utm=mail#top'), { code: 'Zq9-_', kind: 'staff' });
assert.deepEqual(parseInvite('abc123'), { code: 'abc123', kind: null });
assert.deepEqual(parseInvite('https://x/family-invite?code=a%2Bb'), { code: 'a+b', kind: 'family' });
console.log('invite: all passed');
