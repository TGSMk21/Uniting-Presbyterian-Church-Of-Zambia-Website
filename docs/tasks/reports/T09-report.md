# T09 report

## What I changed
- `mobile/package.json` & `mobile/package-lock.json` — Installed `@capacitor/share@8.0.3` with `--save-exact`.
- `mobile/src/lib/share.js` — Added native sharing via `@capacitor/share` (`plugin.share({ title, text, dialogTitle: "Share" })`), returning `"shared"`, `"cancelled"`, or `"failed"`, while keeping the existing Web Share → clipboard fallback on web.
- `mobile/src/screens/SermonPage.jsx` — Stored the share result label (`"Shared"` vs `"Copied"`) instead of a boolean so the button matches `shareText`'s result.
- `mobile/src/screens/MessagePage.jsx` — Stored the share result label (`"Shared"` vs `"Copied"`) instead of a boolean, keeping the T07 `ready` guard that hides the Share button until text is loaded.
- `mobile/src/lib/store.js` — Added `reset()` to `createStore` (clears `entries` and `inflight`, then notifies all subscribers) and guarded `latest?.data` in the error catch path.
- `mobile/src/lib/appStore.js` — Exported `appBlobs = defaultBlobs()` and passed it into `createStore` so `App.jsx` wipes the exact same blob store instance.
- `mobile/src/lib/reminders.js` — Added `cancelAllReminders()` (native only; `getPending()` → cancels all pending notifications inside `try/catch`).
- `mobile/src/lib/wipe.js` — New module exporting `KEEP_KEYS`, `keysToRemove(allKeys)`, `defaultListKeys()`, and `wipeLocalData({ prefs, listKeys, blobs, store, cancelAllReminders, localStorage })`. Removes personal `upcz.*` keys (including `upcz.greeting` from `localStorage` on both web and native WebView), keeps `KEEP_KEYS`, skips `upcz.c.*` (cleared via `blobs.clear()`), calls `store.reset()`, and calls `cancelAllReminders()`.
- `mobile/src/App.jsx` — Updated `deleteMyInfo` to call `wipeLocalData({ prefs, listKeys: defaultListKeys, blobs: appBlobs, store: appStore, cancelAllReminders })` and reset `profile`, `favs`, `readMarks`, `added`, `nav`, and `firstRunDone`, then return to first-run. Removed unused `removeKey` import.
- `mobile/src/screens/Pages.jsx` — Gated the Settings "Testing / Smoothness test" section on `import.meta.env?.DEV || import.meta.env?.VITE_SHOW_TEST_TOOLS === "1"`. Updated the ProfilePage notice line, FavouritesPage lede (removed em dash), and SettingsPage delete-my-information caption.
- `mobile/src/screens/Events.jsx` — Replaced `"Added — tap to remove"` with `"Added. Tap to remove"`.
- `mobile/RELEASE.md` — Updated the Data deletion bullet to match Decision 2.
- `mobile/tests/share.test.mjs`, `mobile/tests/wipe.test.mjs`, `mobile/tests/wording.test.mjs` — New test files for share, wipe + `store.reset`, and no em dashes in user-facing app wording.
- `presbyterian-web/app/(national)/privacy/page.js` — Removed all em dashes from visible text, updated `"Last updated"` to `10 December 2026`, added the server IP address notice and YouTube sermon-picture notice under "What the app reads from the internet", updated "Notifications", updated `"Added. Tap to remove"`, and added the "Deleting your information" section.
- `presbyterian-web/tests/noEmDashes.test.mjs` — Added `"app/(national)/privacy/page.js"` to the checked file list.

Already done in the redesign (skipped as instructed): `FirstRun.jsx` email hint and `"You're offline. ..."` lines.

## Em dashes replaced

| File | Old text | New text |
|---|---|---|
| `mobile/src/screens/Events.jsx` | `Added — tap to remove` | `Added. Tap to remove` |
| `mobile/src/screens/Pages.jsx` | `What you've kept. Favourites are saved on this phone only — they work offline.` | `What you've kept. Favourites are saved on this phone only, so they work offline.` |
| `mobile/src/screens/Pages.jsx` | `Name, branch, email and saved lists — gone, and the app asks again` | `Your name, branch, email, favourites, added events, reminders and saved content. Events you put in your phone's calendar stay there.` |
| `presbyterian-web/app/(national)/privacy/page.js` | `<strong>Your name</strong> — used only to greet you on the home screen.` | `<strong>Your name:</strong> used only to greet you on the home screen.` |
| `presbyterian-web/app/(national)/privacy/page.js` | `<strong>Your branch</strong> — used to show your branch’s sermons, events and announcements.` | `<strong>Your branch:</strong> used to show your branch’s sermons, events and announcements.` |
| `presbyterian-web/app/(national)/privacy/page.js` | `<strong>Your email address (optional)</strong> — you can skip it.` | `<strong>Your email address (optional):</strong> you can skip it.` |
| `presbyterian-web/app/(national)/privacy/page.js` | `The app reads only public church content — your branch’s sermons, daily messages, events, announcements and the hymn collections — from the church’s public website address.` | `The app reads only public church content (your branch’s sermons, daily messages, events, announcements and the hymn collections) from the church’s public website address.` |
| `presbyterian-web/app/(national)/privacy/page.js` | `“Added — tap to remove”` | `“Added. Tap to remove”` |

*(Comment-only em dash in `mobile/src/lib/store.js:1` left as-is; `metadata.title` in `privacy/page.js` kept as-is per spec.)*

## Tests added
- `mobile/tests/share.test.mjs` (4 tests): native success → `"shared"`, native cancel → `"cancelled"`, native other error → `"failed"`, non-native with no `navigator` → `"failed"`.
- `mobile/tests/wipe.test.mjs` (3 tests): `keysToRemove` filtering (removes all personal `upcz.*` keys incl. `upcz.greeting`, keeps `KEEP_KEYS`, ignores `upcz.c.*` and foreign keys), `wipeLocalData` clearing prefs + `localStorage` greeting + calling `blobs.clear`, `store.reset`, `cancelAllReminders` once each, and `store.reset()` clearing entries and notifying subscribers.
- `mobile/tests/wording.test.mjs` (1 test): strips comments from all `.jsx` files in `src/screens` and `src/components` plus `src/lib/greeting.js`, `src/lib/phoneMake.js`, and `src/lib/reminders.js` and asserts no `—`.
- `presbyterian-web/tests/noEmDashes.test.mjs`: added `app/(national)/privacy/page.js` to the no-em-dash file sweep.

## Tests seen failing first
Yes, for every test file:
- `mobile/tests/share.test.mjs`: `Expected 'shared', actual 'failed'` and `Expected 'cancelled', actual 'failed'` (`# fail 2`).
- `mobile/tests/wipe.test.mjs`: `Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../mobile/src/lib/wipe.js'`.
- `mobile/tests/wording.test.mjs`: `not ok 1 - no em dashes in user-facing app wording` (`screens/Events.jsx contains an em dash`).
- `presbyterian-web/tests/noEmDashes.test.mjs`: `not ok 2 - the written wording has none, and typed wording is cleaned as it shows` (`app/(national)/privacy/page.js`).

## Acceptance checks
1. Tests, lint, build, and em-dash grep:

```
# mobile/
$ npm test
# tests 141 / # pass 141 / # fail 0
$ npm run lint
> eslint .   (clean, 0 errors/warnings)
$ npm run build
✓ built in 1.48s   (0 warnings)
$ grep -rn "—" src/screens src/components
(no output; exit 1 = nothing found)

# presbyterian-web/
$ npm test
# tests 336 / # pass 336 / # fail 0
$ npm run lint
0 errors (0 warnings on T09 files; 28 pre-existing warnings in untouched files)
```

2 & 3. Browser checks (`npm run build` + `npm run preview` vs `npm run dev` for Smoothness test visibility; full browser walk of Settings → Delete my information + inspecting `localStorage` keys): **not run** — did not run a live browser session against Vite preview/dev in this VM.

## Always-run checks
- `mobile/`: `# tests 141 / # pass 141 / # fail 0`; `npm run lint` clean; `npm run build` `✓ built in 1.48s` (0 warnings).
- `presbyterian-web/`: `# tests 336 / # pass 336 / # fail 0`; `npm run lint` 0 errors (0 warnings on T09 files).
- `backend/`: untouched.

## Deviations
- Exported `appBlobs` from `mobile/src/lib/appStore.js` so `App.jsx` passes the exact `defaultBlobs()` instance backing `appStore` to `wipeLocalData`.
- In `wipeLocalData`, added a second pass over `localStorage` using `keysToRemove` so `upcz.greeting` (stored in WebView `localStorage` by `greeting.js` rather than Capacitor `Preferences`) is removed on native phones as well as on web.

## Things I could not verify / uncertainties
- Acceptance checks 2 and 3 (live browser checks for Smoothness test toggle in `preview` vs `dev`, and live `Delete my information` + `localStorage` key inspection) were not run.
- Real-phone behaviour of `@capacitor/share` and `LocalNotifications.getPending()`/`cancel()` in `cancelAllReminders` was unit-tested via fakes/code review only (no Android device/emulator in this VM; `cap sync android` happens in T10 / CI).

## Review and merge (master)

Approved with no fix round. App 141 tests, website 336, lint and build clean; no em dashes left in on-screen text.

Browser checks run by the reviewer with Playwright against a local backend:
- Dev server: Settings shows the Smoothness test. Production build served with `vite preview` (no VITE_SHOW_TEST_TOOLS): it doesn't.
- Delete my information, after hearting a sermon, adding an event and opening every tab. Keys before: `upcz.addedEvents, upcz.branches, upcz.c.announcements.chilanga, upcz.c.events.chilanga, upcz.c.home.chilanga, upcz.c.hymn-collections, upcz.c.messages.chilanga, upcz.c.sermons.chilanga, upcz.cacheV2, upcz.favs, upcz.firstrun, upcz.greeting, upcz.opening, upcz.profile`. After tapping twice the app is on first-run and the keys are `upcz.branches, upcz.opening`. `upcz.branches` is removed and then saved again straight away, because the first-run screen downloads the public branch list; it holds nothing personal.
