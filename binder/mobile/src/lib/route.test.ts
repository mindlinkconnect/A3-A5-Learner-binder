// node src/lib/route.test.ts
import assert from 'node:assert/strict';
import { appRoute } from './route.ts';

const id = '0879c9d6-dc4b-470a-90ee-e1b1dbbbde36';
assert.equal(appRoute(`/binder/learners/${id}?tab=wellbeing`, false), `/learner/${id}`);
assert.equal(appRoute('/binder/conferences', false), '/conferences');
assert.equal(appRoute('/binder/observations', false), '/');
assert.equal(appRoute('/admin/users', false), null);
assert.equal(appRoute(null, false), null);
assert.equal(appRoute('/family/calendar', true), '/family/calendar');
assert.equal(appRoute(`/family?child=${id}`, true), '/family');
assert.equal(appRoute('/binder/learners', true), null, "a guardian never lands on a staff screen");
assert.equal(appRoute('/binder/my-privacy', false), '/my-privacy', 'a staff privacy update opens their requests');
console.log('route ok');
