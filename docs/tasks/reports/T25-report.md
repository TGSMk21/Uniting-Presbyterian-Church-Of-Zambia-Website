# T25 report: the app, redesigned in React Native

## What changed

The Android app was rebuilt from scratch with React Native and Expo (SDK 58), replacing the
Capacitor web view. Every feature of the old app is kept; the Smoothness test is removed.

- **Native parts:** a stack with real Android transitions, a floating frosted tab bar, collapsing
  large-title headers, an event sheet with a grabber, native switches, the phone's own share
  sheet, calendar and notifications, and Android haptics.
- **The crest:** the website's crest with NEC TAMEN CONSUMEBATUR set in Cormorant Garamond under
  it, on the welcome screen, at the head of Today, on the gift receipt and in You. The app icon,
  splash and notification icon are drawn from the same crest.
- **Type:** Cormorant Garamond for display, Newsreader for reading, Hanken Grotesk for the
  interface. No system-default look.
- **Screens:** Welcome (crest, name, branch), Today (greeting, verse, today's event, daily
  message, notices, giving, a sermon shelf, coming up), Sermons and daily messages, a sermon,
  a message, Events (by month or calendar) with an event sheet, the three hymnbooks, a hymnbook,
  the hymn reader, Notices, You, Your details, Favourites, Give (form, waiting, receipt or a
  plain failure), and a not-found page.
- **Logic:** the tested modules from the old app (`src/lib`) were kept; storage, calendar,
  reminders, files and sharing were rewritten for native APIs behind small adapters, so the
  logic stays testable without a phone.
- **Builds:** `npx expo prebuild` writes the Android project in CI. The push build is now a
  release APK signed with the test key (fast and installable). The Play bundle still needs the
  upload key and refuses to build without it (`plugins/withReleaseSigning.js`).

## Checks

- `npm test`: 141 pass, 0 fail. New: `notes.test.mjs` (the T24 offline and server messages) and
  `wording.test.mjs` (no dashes, no "congregation", no vague or technical error wording, the
  church's name in full). The wording test found and fixed one dash.
- `npm run typecheck` (TypeScript 6, strict): clean.
- `npm run lint` (eslint-config-expo, React Compiler rules): clean.
- `npx expo prebuild --platform android --no-install`: succeeds; permissions are INTERNET,
  calendar and VIBRATE, with storage, overlay and microphone removed; the signing block and
  the bundle guard are in `app/build.gradle`.
- Screenshots of every screen, light and dark, at phone size, from the web build against a
  local API with seeded data, reviewed and fixed over three rounds (an amount field that
  overflowed, old-style numerals, a cut-off crest watermark, heading alignment, a crash on the
  You page in the web build, and a web-only paint fault from entrance animations).
- Giving end to end against the local API and the stand-in for Lipila: a received gift shows
  the receipt (K50.00, fee K1.25, total K51.25, reference and Airtel Money transaction); a
  failed one says "There isn't enough money in your wallet. No money was taken." with Try again.

## Not checked here

- No Android SDK in this environment, so the APK itself is built by GitHub Actions on push.
  Blur, haptics, the calendar, reminders and saving a receipt picture need a check on a phone.
- YouTube thumbnails are blocked here; the screenshots show the navy fallback panel instead.
