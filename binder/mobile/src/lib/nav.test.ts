// node src/lib/nav.test.ts
import assert from 'node:assert/strict';
import { allows, rightsOf, SAVES } from './nav.ts';

const tree = [
    { route_path: '/binder', can_read: true, can_create: false, can_update: false },
    { route_path: '/binder/learners', can_read: true, can_create: false, can_update: true },
    { route_path: '/binder/observations', can_read: true, can_create: true, can_update: false },
    { route_path: '/binder/pacing', can_read: false },
    { route_path: null, can_read: true, children: [{ route_path: '/binder/portfolio', can_read: true, can_create: false, can_update: false }, { route_path: '/binder/kid', can_read: true }] },
];
const r = rightsOf(tree);
assert.deepEqual(r['/binder/observations'], { read: true, save: true }, 'create alone allows saving');
assert.deepEqual(r['/binder/learners'], { read: true, save: true }, 'update alone allows saving');
assert.deepEqual(r['/binder/portfolio'], { read: true, save: false }, 'a child route is read');
assert.equal(allows(r, ['/binder/pacing'], 'read'), false);
assert.equal(allows(r, ['/binder/unknown'], 'read'), false, 'a route the role has no row for is closed');
// Like the page guard: any one of the listed pages is enough.
assert.equal(allows(r, SAVES.portfolio, 'save'), true, 'portfolio saves pass through Learners');
assert.equal(allows(r, SAVES.kid, 'save'), false, 'read-only Kid mode: no starting it');
assert.equal(allows(r, SAVES.classNote, 'save'), true);
// Before the first answer, everything shows (the server still decides).
assert.equal(allows(null, SAVES.kid, 'save'), true);
console.log('nav: all passed');
