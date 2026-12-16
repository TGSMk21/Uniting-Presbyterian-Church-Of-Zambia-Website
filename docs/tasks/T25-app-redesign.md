# T25: The app, rebuilt

**Why:** The owner tried the Android app and found it plain and generic: every tab looked the same, empty states filled the screen, the onboarding was a long form, a test page shipped in Settings, and the depth effects glitched and stuttered in the WebView. The owner asked for an app that feels premium, that people enjoy using, and that carries the site's crest with its motto, NEC TAMEN CONSUMEBATUR.

## The decision: React Native, with Expo

The app moves from a web page inside Capacitor to React Native, built with Expo (prebuild, no paid services). Why:

- **Real native views.** Lists scroll, sheets slide and screens push on the phone's own UI thread. The stutter and the GPU marks we saw in the WebView go away.
- **Native effects.** Real background blur (`expo-blur`), haptics on touch (`expo-haptics`), springs that run on the UI thread (Reanimated 4), native sheets with detents (react-native-screens `formSheet`), and system bars that follow the theme.
- **Same logic.** The plain JavaScript in `src/lib` (the cache-first store, giving, greeting, church year, events, favourites, reminders) carries over with its tests. Only the screens and the phone-specific parts are new.
- **Same build path.** GitHub Actions runs `expo prebuild` and Gradle, then uploads the APK, as before. The app id stays `org.upcz.app`, so it installs over the old app.

## The design

**One idea:** a well-made order of service. Quiet paper, deep navy, one red accent, and type set like a printed book. The crest with its motto opens the app and heads the Today page. Nothing moves without a reason.

### Type

| Role | Face | Size / line | Tracking |
|---|---|---|---|
| Large title, greeting | Cormorant Garamond 600 | 40 / 44 | -0.6 |
| Title | Cormorant Garamond 600 | 28 / 32 | -0.3 |
| Small title | Cormorant Garamond 600 | 22 / 26 | -0.1 |
| Reading (messages, hymns, scripture) | Newsreader 400 | 19 / 30 | 0 |
| Verse on the Today card | Cormorant Garamond 500 italic | 25 / 33 | -0.2 |
| Interface | Hanken Grotesk 400 to 600 | 13 to 17 | 0 to +0.1 |
| Label | Hanken Grotesk 600, capitals | 11 / 14 | +1.6 |
| Motto | Cormorant Garamond 700, capitals | 0.17 × crest height | 0.09 em |

Cormorant is the site's motto face, so the app and the site read as one church. Text grows with the phone's text size, up to 1.6 times.

### Colour

| Token | Light | Dark |
|---|---|---|
| Paper (background) | `#F6F3ED` | `#08090F` |
| Surface (cards, rows) | `#FFFFFF` | `#13151D` |
| Ink | `#14161F` | `#F2EEE7` |
| Secondary ink | `#5E5F6B` | `#A3A1AA` |
| Faint ink | `#9A9AA4` | `#6C6B75` |
| Hairline | ink at 9% | ink at 10% |
| Navy (the crest) | `#182868` | `#182868` |
| Deep navy (the Today card) | `#0F1A44` | `#111A40` |
| Red (the crest), small things only | `#C62828` | `#E5574C` |

No gradients for decoration and no glows. Red marks "today", "live", "new" and nothing larger than a dot or a word.

### Material and shape
- One material: the blurred bar. The tab bar floats as a pill of frosted paper; page headers turn to the same material once you scroll.
- Cards are 20 point rounded rectangles on Surface with a soft shadow in light mode and a hairline in dark mode. Grouped lists (Settings, You) are inset groups with hairlines, as on a phone's own settings.
- Buttons are pills. The primary button is navy in light mode and ink-on-paper in dark mode.

### Motion
- Springs only, critically damped (response 0.35 s). Buttons shrink to 0.97 on touch-down. Sheets and pushed pages are native.
- The tab bar's selection slides between tabs on a spring, with a selection tick of haptics.
- Today's sections rise into place once, 60 ms apart, the first time the page opens.
- Reduce motion (the phone's setting or the app's) turns movement into short fades.

## Navigation

Four tabs, named for what is in them: **Today**, **Sermons**, **Events**, **Hymns**. Notices from the branch move onto Today (with a full list one tap away), so the old fifth tab goes. The person's initial at the top of Today opens **You**: profile, favourites, giving, settings.

## The screens

- **Welcome** (first run): the crest draws in with the motto under it, then three short steps on their own pages. Your name; your branch (a full-page searchable list); then you're in. Email moves to You, where it was always optional.
- **Today:** date and church season, then the greeting set large, the blessing under it. The Today card: today's verse on deep navy with the crest pressed into it. Then, only when there is something to show: live now, today at your branch, the daily message, notices, the latest sermons, what's coming up, and the Give card. With nothing from the branch yet, one calm line says so, instead of a page of empty boxes.
- **Sermons:** Sermons and Daily messages under one segmented control. Sermons show their video pictures large; a sermon opens its own page with "Watch on YouTube".
- **Events:** Upcoming and Calendar. Events carry a date stamp; an event opens in a native sheet with "Add to calendar" and reminders.
- **Hymns:** the three hymnbooks as cards, a search field, and a reader set like a printed hymn with verse numbers.
- **You:** profile, favourites, Give, appearance (light, dark, follow the phone), reduce motion, reminders, privacy, delete everything on this phone, about.
- **Give:** the same flow as T22 (form, waiting, received, receipt), restyled. The amount is set large; the waiting screen shows the steps.
- **Empty and error states:** a small crest mark, one sentence and, where it helps, one action. The T24 messages carry over unchanged.

## Removed
- The "Smoothness test" page and the Testing section in Settings.
- "Congregation" anywhere in the app ("branch" is the word).

## Checks
- The logic tests (`node --test`), carried over and extended, plus a scan of the screens' wording.
- `tsc --noEmit` and lint.
- A web build of the same screens (react-native-web), photographed with Playwright at phone size in light and dark, with live-shaped data from a local server: every screen, empty and full.
- The APK builds in GitHub Actions.

## Done when

Every feature of the old app works in the new one, the checks pass, the APK builds, and the branch is merged into `claude/phase-5-dashboard-gxzpfx`.
