// node src/lib/appconfig.test.ts — app.config.js: plain http:// only for an http:// server, and no build without one.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const appConfig = createRequire(import.meta.url)('../../app.config.js');
const base = { name: 'Education Binder', slug: 'binder', ios: { supportsTablet: true, infoPlist: { UIBackgroundModes: ['audio'] } } };
const make = (url: string | undefined, onBuildServer = false) => {
    if (url === undefined) delete process.env.EXPO_PUBLIC_API_URL; else process.env.EXPO_PUBLIC_API_URL = url;
    if (onBuildServer) process.env.EAS_BUILD = 'true'; else delete process.env.EAS_BUILD;
    return appConfig({ config: structuredClone(base) });
};

const lan = make(' http://192.168.1.20:4000 ');
assert.equal(lan.ios.infoPlist.NSAppTransportSecurity.NSAllowsArbitraryLoads, true, 'iOS allows plain http');
assert.deepEqual(lan.ios.infoPlist.UIBackgroundModes, ['audio'], 'other iOS settings kept');
assert.equal(lan.ios.supportsTablet, true);
assert.equal(typeof lan.mods?.android?.manifest, 'function', 'Android manifest gets usesCleartextTraffic');

assert.deepEqual(make('https://binder.school.ph'), base, 'https: nothing loosened');
assert.deepEqual(make('HTTPS://binder.school.ph', true), base);
assert.throws(() => make(undefined, true), /EXPO_PUBLIC_API_URL is not set/, 'no build without an address');
assert.throws(() => make('  ', true), /EXPO_PUBLIC_API_URL is not set/);
assert.deepEqual(make(undefined), base, 'developing without .env: the app falls back to localhost');
console.log('app config ok');
