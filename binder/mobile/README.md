# Education Binder: mobile app

Expo SDK 58 (React Native, TypeScript, Expo Router) for teachers' tablets and phones, on the same GraphQL API as the
web app. Waves and scope: [`docs/MOBILE-PLAN.md`](../../docs/MOBILE-PLAN.md).

```
npm install
npx expo start        # Expo Go on a device on the same network, or press w for the browser
npm test              # offline queue rules (plain Node)
npm run typecheck
```

Over-the-air updates (`expo-updates`): an installed app checks for an update each time it starts, downloads it in the
background and runs it on the next launch. Builds with different native code get a different `runtimeVersion`
(fingerprint policy), so an update only reaches the builds it can run on.

```
npx eas-cli@latest login
npx eas-cli@latest update:configure       # once: writes updates.url + the EAS projectId (push needs it too)
npx eas-cli@latest build --profile production --platform all     # store build on the "production" channel
npx eas-cli@latest update --channel production --environment production --message "what changed"   # JS/screen changes
```

A new native library, permission or Expo SDK still needs a new store build; `BINDER_APP_MIN_VERSION` then makes old
installs update.

**Building an APK for Android or an app for iPhone:** step by step in [`BUILDING.md`](BUILDING.md).

The server address (the API, e.g. `http://192.168.1.20:4000`) is `EXPO_PUBLIC_API_URL`: in `.env` while developing
(restart `npx expo start -c` after changing it; without it the app uses `http://localhost:4000`), and in the project's
EAS environment for builds and updates (`.env` is never uploaded; see [`BUILDING.md`](BUILDING.md) section 3). Plain
`http://` is allowed in a build only when that address is `http://` (`app.config.js`). A phone on the school network
reaches a dev API only with `CORS_ALLOW_LAN` on, or from the native app (which sends no Origin).

What the tablet keeps: the sign-in token (OS keystore), per user: drafts, entries waiting to send, class lists and
scoring rules. Never a learner's scores, attention reasons, check-ins or any restricted record. Signing out wipes that
user's data; a session that ends on its own keeps it, so nothing logged is lost.
