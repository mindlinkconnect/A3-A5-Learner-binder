// node src/lib/api.test.ts
import assert from 'node:assert/strict';
import { errorCode, graphqlPath, isNoAccess } from './api.ts';

assert.equal(errorCode("Can't reach the server. Check the connection."), 'E-NET');
assert.equal(errorCode('The server answered 503'), 'E-503');
// A refusal from the server is its own plain message: no code to report.
assert.equal(errorCode('That quarter is closed, so nothing can be added to it'), null);
assert.equal(errorCode('Learner answered 404 questions'), null);
// #90 Refusals that mean "not for your role", and plain errors that don't.
assert.equal(isNoAccess("Your role can't open /binder/ce. Ask an administrator to give it access in Roles."), true);
assert.equal(isNoAccess('That app is switched off for this company. An administrator can turn it on in Settings → Apps in use.'), true);
assert.equal(isNoAccess('Learner not found'), true);
assert.equal(isNoAccess('Not found'), true);
assert.equal(isNoAccess("Can't reach the server. Check the connection."), false);
assert.equal(isNoAccess('That quarter is closed, so nothing can be added to it'), false);
assert.equal(isNoAccess('The file was not found on the server, try again later'), false);
// One server (default): everything to /graphql.
assert.equal(graphqlPath('{ binderHome { id } }', false), '/graphql');
// Behind the gateway: Binder's operations to binder, sign-in and account to admin.
assert.equal(graphqlPath('{ binderHome { id } }', true), '/binder/graphql');
assert.equal(graphqlPath('query($c:String!){ familyCalendar(child:$c) { id } }', true), '/binder/graphql');
assert.equal(graphqlPath('mutation{ requestMyData }', true), '/binder/graphql');
assert.equal(graphqlPath('mutation($i:JSON!){ x: saveBinderPrefs(input:$i) }', true), '/binder/graphql');
assert.equal(graphqlPath('{ me { email } myAccountSecurity { two_fa_required } }', true), '/graphql');
assert.equal(graphqlPath('mutation($c:String!,$n:String!){ changePassword(current_password:$c, new_password:$n) }', true), '/graphql');
console.log('api: all passed');
