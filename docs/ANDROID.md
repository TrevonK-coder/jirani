# Jirani on Android (test app)

A real Android app made with [Capacitor](https://capacitorjs.com) that opens the **live site**.
Every fix pushed to `main` reaches it by itself the next time it opens, or when someone comes back
to it after a minute away (`src/lib/update.ts`; it never reloads while a form is on screen).

Only `app-shell/index.html` is packed inside. It fetches the live page and opens it at the app's own
address (`https://localhost`), so people stay signed in, and shows "No connection" with Try again
when the phone is offline. The live site must keep the `Access-Control-Allow-Origin` headers on `/`
and `/assets/` in `vercel.json`, or the app cannot open.

A new file is needed only for changes to the phone app itself: its icon or name, new permissions,
push notifications, or `app-shell/`. Build it, run **Android follows the live site** on GitHub, then
copy it to `downloads/Jirani-test.apk`.

## Getting the test app

1. Every push to `main` that changes the Android shell builds a new **Jirani-test.apk** on GitHub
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

The same as the website: real shops, orders paid on the shop's M-Pesa till or in cash, plus the demo behind the Demo button.
Files older than build 9 (Dec 30, 2026) have the screens packed inside and do not update themselves.

## Automatic test on a virtual Android phone

GitHub → Actions → **Android emulator test** → *Run workflow*. It builds the app, installs it on
an Android 14 emulator (Pixel 6), and runs `e2e/android.cjs`: customer order with M-Pesa,
"My location", shop accepts, Jirani pool rider, delivery, 7% fee. Screenshots of the phone and
the results go on the **emulator-test** pre-release (about 8 minutes).

Notes from getting it stable: use the plain Android image (Google Play Services froze on the
busy virtual machine and took the app down with it), and start the app fresh for each person.
After many map screens in one session the emulator's software graphics run out; a real phone
does not have that limit, but it is worth watching on cheap phones.

## Testing with Android Studio on your computer

1. Install [Android Studio](https://developer.android.com/studio), open it once and let it
   download the Android SDK.
2. Device Manager → *Create device* → Pixel 6 (or a small phone) → Android 14 → Finish → ▶ start it.
3. Drag `Jirani-test.apk` onto the emulator window. It installs and appears in the app list.
4. To set the phone's location to Eldoret: emulator ⋯ → *Location* → search "Elgon View, Eldoret" → *Set location*.
5. To see the app's console or inspect screens: open Chrome on the computer → `chrome://inspect` →
   the Jirani WebView shows under the emulator → *inspect*.

To run the automatic test against that emulator (or a real phone with USB debugging on):

```bash
adb install -r Jirani-test.apk
npm i --no-save playwright
node e2e/android.cjs        # screenshots in e2e/shots/
```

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

## Known: the phone's Back button (31 Dec 2026)

In the Android app, Back closes the keyboard, then leaves the app from any screen. In a browser, Back closes the
open sheet or screen, as it should. The web side is ready (`src/ui/nav.ts`); the app needs a few lines in
`MainActivity` that hand Back to the page first. That means a new app file, so it waits until one is needed anyway.
