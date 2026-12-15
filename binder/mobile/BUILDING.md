# Building the Binder app for Android and iPhone

How to turn this project into an app people install: an **APK** for Android phones and tablets, and an **IPA** for
iPhones and iPads. Builds run on Expo's servers (EAS Build), so a Windows computer is enough, even for iPhone.

> iPhone apps are not `.dmg` files. A `.dmg` is a Mac desktop installer. An iPhone app is an `.ipa`, installed from a
> link or through TestFlight.

Commands run in `mobile/binder`.

## 1. What you need

| | Android | iPhone / iPad |
|---|---|---|
| Account | A free Expo account (expo.dev) | The Expo account, and an Apple Developer Program membership (US$99 a year, developer.apple.com) |
| Result | `.apk`: download it on the phone and open it | `.ipa`: installed from a link on registered devices, or through TestFlight |
| Time | About 10 to 30 minutes per build, in Expo's queue | The same |

## 2. One-time setup

1. **Sign in to Expo**
   ```
   npx eas-cli@latest login
   ```
2. **The project is linked to Expo** (the project id is in `app.json`; push notifications and updates need it). On a
   new copy of the project, `npx eas-cli@latest update:configure` links it again.
3. **The app's id is `com.mlc.binder`** on Android (`android.package`) and iPhone (`ios.bundleIdentifier`) in
   `app.json`. Keep it: once the app is in a store it can't change.
4. **The test build is an APK** (`"buildType": "apk"` in the `preview` profile of `eas.json`). Without it Android
   builds an `.aab`, which only the Play Store takes.

## 3. The server address

The app talks to one server, built in as `EXPO_PUBLIC_API_URL`. Where it comes from:

| When | Where the address comes from |
|---|---|
| Developing (`npx expo start`) | `mobile/binder/.env` |
| Builds and updates | The project's environment on Expo: `preview` for the `preview` profile, `production` for `production` (eas.json `"environment"`). `.env` is never uploaded |

Set or change it (the `preview` one is set to `http://192.168.1.20:4000` for Wi-Fi testing):
```
npx eas-cli@latest env:set preview --name EXPO_PUBLIC_API_URL --value http://192.168.1.20:4000 --visibility plaintext
npx eas-cli@latest env:set production --name EXPO_PUBLIC_API_URL --value https://binder.yourschool.ph --visibility plaintext
npx eas-cli@latest env:list preview
```

- **For real use:** give the backend a public **HTTPS** address (for example `https://binder.yourschool.ph`). HTTPS is
  also what Google Calendar links and push notifications need. A build without an address stops with
  "EXPO_PUBLIC_API_URL is not set", so no app ships looking for a server on the phone itself.
- **For testing on your own Wi-Fi** with the backend on your computer (`http://192.168.x.x:4000`): installed apps
  refuse plain `http://` unless the app allows it. `app.config.js` allows it **only when the address starts with
  `http://`**, so a build with an `https://` address keeps that protection. Nothing to change by hand.

## 4. Android APK

```
npx eas-cli@latest build -p android --profile preview
```

1. Wait for the build to finish. The terminal and expo.dev show a link and a QR code.
2. On the Android phone or tablet, open the link (or scan the QR code) and download the `.apk`.
3. Open the file. The first time, Android asks to allow installing apps from the browser or Files app: allow it.
4. Open **Education Binder** and sign in.

To share it, send the same link to other testers.

## 5. iPhone and iPad

### Option A: install link (a few test devices)

1. Register each test iPhone or iPad (once per device). Open the link this prints on the device and follow the steps:
   ```
   npx eas-cli@latest device:create
   ```
2. Build:
   ```
   npx eas-cli@latest build -p ios --profile preview
   ```
   The first time, EAS asks to sign in to your Apple account and creates the certificates for you: say yes.
3. On a registered device, open the build link and tap **Install**.
4. If it asks, turn on **Settings > Privacy & Security > Developer Mode** and restart the device.

A device added later needs a new build.

### Option B: TestFlight (more testers, no device list)

```
npx eas-cli@latest build -p ios --profile production
npx eas-cli@latest submit -p ios --latest
```

The app is uploaded to App Store Connect. After Apple's check (usually within a day), add testers in **TestFlight**;
they install the TestFlight app and accept the invite.

## 6. Both at once

```
npx eas-cli@latest build --platform all --profile preview
```

## 7. Updating apps people already have

- **Screens and app logic only** (no new library): send an update, no new build. Installed apps get it the next time
  they start:
  ```
  npx eas-cli@latest update --channel preview --environment preview --message "what changed"
  ```
  Use `--channel production --environment production` for store builds. `--environment` is required: the update gets
  its server address from there (section 3), never from `.env`.
- **Changing the server address** is an update too: set the new address (section 3), then send an update.
- **A new native library, permission or Expo version** (for example `expo-audio`, added for voice notes): make a new
  build. An update can't reach builds with different native code, so those keep running the older version until they
  install the new build.

## 8. Store releases (later)

- **Google Play:** `npx eas-cli@latest build -p android --profile production` makes an `.aab`; upload it in the Play
  Console, or run `npx eas-cli@latest submit -p android --latest`. Needs a Google Play developer account (one-time
  US$25).
- **App Store:** Option B above, then submit the TestFlight build for review in App Store Connect.

## 9. When something goes wrong

| What you see | What to do |
|---|---|
| "Can't reach the server" on a test build | Check the address with `npx eas-cli@latest env:list preview` (section 3), that the backend is running, and that the phone is on the same Wi-Fi as the computer. A build made before this guide's `app.config.js` blocks plain `http://`: build again. |
| The build stops with "EXPO_PUBLIC_API_URL is not set" | Set the address for that profile's environment (section 3), then build again. |
| Android won't open the `.apk` | Allow installing from the app you downloaded it with (Android asks the first time). |
| The build fails at "bundleIdentifier" or "package" | Section 2, step 3. |
| An iPhone can't install the preview build | It isn't registered: `eas device:create`, then build again. |
| An update doesn't arrive | It reaches only builds with the same native code. Make a new build (section 7). |
| Voice notes don't record | Allow the microphone for the app in the phone's settings. Recording also needs Whisper on the server (`WHISPER_URL`). |
