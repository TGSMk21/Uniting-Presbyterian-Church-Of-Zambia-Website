# T26: the app on a real phone

## Why

The owner installed the T25 build (upcz-app-47) on their phone and recorded it:

- The app closed every time a tab was tapped, so only Today and Give could be reached.
- The motto under the crest was set far too large on the welcome page.
- The words under the greeting ("Rest from your work. God rested too.", "Do not let the sun go
  down on your anger.") read oddly.
- The launch showed a static crest that faded over the page, and the drawn opening of the
  first app only ever played once.
- The owner wanted it to feel as clean and quiet as the Claude mobile app.

T25 had been checked in a web build and by CI's build step, never on Android itself. That is
how a crash that happens on every tab change got through.

## What changed

1. **Testing on Android.** CI now runs every APK on an Android 14 emulator the size of a
   Pixel 6 (`scripts/android_smoke.py`, job `device-test` in `.github/workflows/android-app.yml`).
   It goes through first run, every tab several times, the calendar, a hymnbook and a hymn,
   Give, You, scrolling, and a reopen, checking after every step that the app is still running.
   On a crash it prints Android's crash log. Screenshots and two films of the launch are kept
   with the run and printed into the job log.
2. **The crash.** Reproduced on the emulator with the T25 APK: a native stack overflow in
   `RenderNode::prepareTreeImpl`. The frosted blur (expo-blur's `BlurView` reading a
   `BlurTargetView`) drew the page, the page held another blur target and a header blur, and
   the renderer recursed until the app died. All blur is removed and expo-blur is uninstalled;
   `tests/native-safety.test.mjs` keeps it out.
3. **The opening, every launch.** The splash is plain paper; the opening (`src/ui/Opening.tsx`)
   draws the crest in from traced shapes (`src/ui/crestPaths.ts`), as the first app did: a pen
   traces the cross, the navy flames rise, the red flames sweep up, the cross fills and the motto
   appears beneath. About two seconds, over the app as it loads.
4. **The crest and motto** follow the website's top bar: the motto in Cormorant capitals on two
   short lines, 8 to 12 points, never large.
5. **A quieter look.** Warm charcoal dark theme instead of blue-black; Newsreader for headings
   instead of Cormorant; flat cards with a hairline and no shadows; labels in sentence case
   instead of spaced capitals; a plain tab bar on the page's paper; and Today's head reduced to
   the crest, a plain greeting and the date with the branch.
6. **After the owner tried it** (upcz-app-51, "much better"): the tab bar copies the Claude
   app's (filled icons, no labels on screen, a soft pill behind the current tab); first run asks
   "What is your first name?"; Sermons and Hymns are one tab ("Sermons and hymns", with
   Sermons, Messages and Hymns to choose between); and Give is the fourth tab, so its card is
   gone from Today. The owner then asked for the words back on the bar, so each icon has its
   name underneath (upcz-app-54 had icons only), and Sermons and hymns uses the owner's icon
   (an open book with a music note).

## Checks

- `npm test`, `npm run typecheck`, `npm run lint`.
- `device-test` in CI on the branch: the walk-through passes with no crash.
- Web screenshots of every page, light and dark.
