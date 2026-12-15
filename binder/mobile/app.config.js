// The app's server is built in: EXPO_PUBLIC_API_URL, from .env when developing, and for builds and updates from the
// EAS environment that eas.json names (a git-ignored .env never reaches the build server, and `eas update` reads only
// the EAS environment). Plain http:// is allowed only when that address is http://, so a build for real use (https://)
// keeps Android's and iOS's protection.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const withPlainHttp = (config) => withAndroidManifest(config, (c) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults).$['android:usesCleartextTraffic'] = 'true';
    return c;
});

module.exports = ({ config }) => {
    const api = (process.env.EXPO_PUBLIC_API_URL ?? '').trim();
    // On the build server: without an address the app would look for its server on the phone itself.
    if (process.env.EAS_BUILD && !api) {
        throw new Error('EXPO_PUBLIC_API_URL is not set for this build. Set it in the EAS environment this profile uses (eas.json "environment"): npx eas-cli env:set preview --name EXPO_PUBLIC_API_URL --value https://your-server --visibility plaintext');
    }
    if (!/^http:\/\//i.test(api)) return config;
    return withPlainHttp({ ...config, ios: { ...config.ios, infoPlist: { ...config.ios?.infoPlist, NSAppTransportSecurity: { NSAllowsArbitraryLoads: true } } } });
};
