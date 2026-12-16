# Jirani on Android (test app)

The same web app, wrapped as a real Android app with [Capacitor](https://capacitorjs.com).
It installs from a file, has its own icon, opens full screen and works like any other app.

## Getting the test app

1. Every push to `main` that changes the app builds a new **Jirani-test.apk** on GitHub
   (workflow: `.github/workflows/android.yml`, about 5–10 minutes).
2. The file is on the **android-test** pre-release of the repo:
   GitHub → TrevonK-coder/jirani → Releases → *Jirani Android test build* → `Jirani-test.apk`.
   (The repo is private, so testers need access, or someone sends them the file on WhatsApp.)
3. On the Android phone: open the file → allow "Install unknown apps" for the browser or
   WhatsApp when asked → Install.
4. New builds install **over** the old one (same app, data kept), because every test build is
   signed with the same test key (`android/app/jirani-test.keystore`).

Test builds are not for the public. Google Play Protect may warn that the app is from an
unknown developer; that is normal for a test file.

## What works today

Right now the app is the **demo** (data on the phone, simulated M-Pesa), in an app shell.
As the real backend lands (sign-in, shared orders, M-Pesa), the same app picks it up:
no new install method needed.

## Building it yourself (optional)

Needs Node 24, Java 21 and the Android SDK (Android Studio installs it):

```bash
npm ci && npm run build
npx cap sync android
cd android && ./gradlew assembleDebug    # → app/build/outputs/apk/debug/app-debug.apk
# or: npx cap open android   (opens Android Studio)
```

## Before the Play Store

- **Google Play developer account** in the company's name (US$25 once).
- A **release signing key**, created once and kept safe outside the repo (password manager +
  a backup). Losing it means you can never update the app. Use Play App Signing.
- **Internal testing** track first (up to 100 testers by email, nothing public), then closed
  testing, then production. The Play Store needs a privacy policy URL and a data-safety form.
- Later: separate store apps for shops (Jirani Duka) and riders (Jirani Rider) from the same
  code, and the rider app's background GPS.
- **iPhone:** TestFlight (Apple developer account, US$99/year), built on a Mac or a macOS
  GitHub runner.
