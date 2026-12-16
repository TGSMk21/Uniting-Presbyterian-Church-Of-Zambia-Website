# T26 report: the app on a real phone

## What went wrong in T25

T25 was checked in a web build of the app and by CI's build, never on Android. On the owner's
phone the app closed on every tab change.

## Finding the crash

A new CI job (`device-test`) installs the built APK on an Android 14 emulator and walks through
it. With the T25 code it reproduced the owner's recording exactly: welcome, name, branch and
Today worked, and the first tap on Sermons closed the app. Android's crash log showed a native
stack overflow, hundreds of frames of `android::uirenderer::RenderNode::prepareTreeImpl` calling
itself.

The cause was the frosted glass. The tab bar's `BlurView` drew the page from a `BlurTargetView`;
each page also wrapped its content in a second `BlurTargetView` and had its own header
`BlurView`. Once a second tab was on screen, the drawing tree contained itself and the renderer
recursed until the app died.

## The fix and the rest

- All blur removed, expo-blur uninstalled, and `tests/native-safety.test.mjs` fails if it returns.
- The opening plays on every launch, drawing the crest in as the first app did, over plain paper.
- The motto is small and on two lines, as in the website's top bar.
- A quieter look: warm dark theme, Newsreader headings, flat cards, plain tab bar, sentence-case
  labels, and Today's head reduced to the crest, the greeting and the date with the branch.

## Evidence

| Run | Code | Result |
| --- | --- | --- |
| 49873727352 | T25 app with the new device test | Crash on first tab change, stack overflow in the renderer |
| 49879573968 | T26 fix | Seven tab changes, calendar, hymnbook, Give, You, scrolling and a reopen, no crash |
| 49885403402 | Longer launch films | Passed; the film showed a long blank splash and the crest fading over the page |
| 49890480417 | Opening starts at once, crest fades before the page shows | Passed; opening drawn on Android, no crest over the page |
| 49908675148 | Claude-style bar, Sermons and hymns in one tab, Give as the fourth tab | Every tab and page passed; the app closed 4 s after the reopen. Cause: Android 14's GWP-ASan memory sampler crashing while tracing a Hermes fiber stack, at random, not our screens |
| 49913256783 | GWP-ASan switched off for the app (`plugins/withNoGwpAsan.js`) | Passed: name step, every tab, the three Sermons and hymns views, Give tab, You, scrolling and the reopen, no crash. APK upcz-app-54 |
| 49919364652 | Names under the tab icons | No crash, but failed: the emulator's Pixel Launcher stalled and its "isn't responding" box covered the app for the whole walk-through |
| 49930077282 | Names under the icons, the owner's Sermons and hymns icon, test presses Wait on system boxes | Passed: all 30 steps and the reopen, no crash. APK upcz-app-57 |

Local checks: 144 tests pass, typecheck and lint clean, `expo prebuild` writes the Android
project. Web screenshots of every page in light and dark were reviewed.

## Still to know

- The emulator is not the owner's phone. The owner installs the new APK and checks it on theirs.
- On the emulator the app takes about 2.5 s to start its code (software graphics), shown as
  plain paper before the crest is drawn. A phone should be much quicker; if it is not, the
  splash can show the finished crest instead.
- On the live server the chosen test branch has no sermons, events or hymns yet, so the device
  test sees the empty states there; the full pages were checked with seeded data in the web build.
