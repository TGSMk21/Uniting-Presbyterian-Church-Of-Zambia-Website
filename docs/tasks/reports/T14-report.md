# T14 report

## What I changed
- `mobile/src/lib/tilt.js` (deleted) — removed gyroscope tilt hook (U-50).
- `mobile/src/lib/motion.js` — set `SPRING_TAB` (`bounce: 0, duration: 0.28`) and `SPRING_SHEET` (`bounce: 0, duration: 0.36`), added `SPRING_SHEET_FLICK` (`bounce: 0.1, duration: 0.36`), and changed `TAB_ENTER` / `TAB_ENTER_TRANSITION` to opacity-only over 140 ms with no vertical shift (U-60).
- `mobile/src/lib/gate.js` — added `launchStages(state)` describing the stage progression from `"loading"` through `initialMode` to `"app"` (U-55).
- `mobile/src/lib/usePressedRow.js` (new) — small hook keeping a tapped row highlighted with `--brand-wash` for 400 ms while a sheet or page opens, then clearing it (U-52).
- `mobile/src/lib/greeting.js` — replaced `BLESSINGS`, `SUNDAY_BLESSINGS`, `SEASON_BLESSINGS` and `DAY_SALUTATIONS` blessings with the exact 72 KJV Scripture `{ text, ref }` entries (and `ref: null` for Pentecost's liturgical `"Come, Holy Spirit."`) from T14 Part E (U-48).
- `mobile/src/design/tokens.css` — set `--t-micro: 0.8125rem` (13px), light `--on-crest-2: #d8d3c8`, and dark mode `--brand: #ece8df`, `--brand-pressed: #d9d3c6`, `--on-brand: #121d4f`, `--brand-wash: rgba(236, 232, 223, 0.07)`, `--on-crest-2: #cfc9bd` (U-10, U-47).
- `mobile/DESIGN.md` — updated dark brand hex from `#b3c3f2` to `#ece8df` to stay in sync with `tokens.css` and `tokens.test.mjs`.
- `mobile/src/design/base.css` — changed `.t-overline` to sentence case (`font-weight: 600`, `letter-spacing: 0`, no `text-transform`) and added `.list-row[data-pressed]` highlight with `--brand-wash`.
- `mobile/src/design/app.css` — removed `.brand-name`; set `.tab-label` to `0.75rem` weight `600` in `--ink-2` (active `700` in `--brand`); removed all `text-transform: uppercase` and sub-`0.75rem` font sizes across `.home-date`, `.verse-rubric`, `.verse-ref`, `.teaser-ref`, `.date-stamp-month` (`0.75rem`, `600`), `.thumb-live` (`0.75rem`, `600`), `.hymnal-sub`, `.hymnal-count`, `.row-ref`, `.new-mark`, `.sermon-facts dt`, `.reading-verse figcaption`, `.welcome-church`; raised `.field-hint` to `--t-callout`; added `.home-blessing-ref`, `.message-teaser[data-pressed]`, and `content-visibility: auto; contain-intrinsic-size: auto 3.75rem;` on `.list > li` (U-11, U-47, U-52, U-56).
- `mobile/src/components/Chrome.jsx` — removed the `"UPCZ"` line above the branch name in `TopBar` (Part B6).
- `mobile/src/components/Sheet.jsx` — removed `titleLayoutId` prop (static `<h2>` title), used `SPRING_SHEET_FLICK` on upward drag release (`velocity < -300`) and `SPRING_SHEET` otherwise, and replaced the en dash in the header comment with `"to"` (U-12, U-52, U-60).
- `mobile/src/components/SavedNote.jsx` — raised full-sentence offline/waking-up notes from `t-caption` to `t-callout` (U-47).
- `mobile/src/App.jsx` — started in `initialMode({ seenOpening, firstRunDone })` so repeat launches skip `Opening`, hid native `SplashScreen` with `fadeOutDuration: 150` once the first tab/screen renders, faded the app shell over 150 ms ease-out, removed `mode="wait"` from stage `AnimatePresence` so stages cross-fade, and removed `titleLayoutId` props from `<Sheet>` (U-52, U-55).
- `mobile/src/screens/Opening.jsx` — removed `useDeviceTilt`, `isLowEnd` and `quick` mode; kept full crest draw-on and made a tap anywhere skip it (U-50, U-55).
- `mobile/src/screens/Home.jsx` — displayed `greeting.blessing.text` with its `ref` caption line when non-null, removed message title `layoutId`, and added pressed-row highlight on message teaser, sermon and event rows (U-48, U-52).
- `mobile/src/screens/Events.jsx` — removed `motion.li` and event title `layoutId`, added single 160 ms container fade on first data arrival, added pressed-row highlight, added `onError` photo hiding on `.event-photo`, raised full sentences inside the event sheet to `t-body` and empty-day note to `t-callout` (U-13, U-47, U-52, U-56).
- `mobile/src/screens/Announcements.jsx` — removed `motion.li` and title `layoutId`, added single 160 ms container fade, added pressed-row highlight, and raised offline sentence to `t-callout` (U-47, U-52, U-56).
- `mobile/src/screens/Sermons.jsx` — removed `motion.li` and sermon title `layoutId`, added single 160 ms container fade (never replaying on message search changes), and added pressed-row highlight (U-52, U-56).
- `mobile/src/screens/Hymns.jsx` — removed `useDeviceTilt`, `isLowEnd`, `motion.li` and both hymn title `layoutId`s; kept hymnal `whileTap` press state, added single 160 ms container fade (never replaying on hymn search changes), added pressed-row highlight, and raised `.shelf-note` to `t-callout` (U-47, U-50, U-52, U-56).
- `mobile/src/screens/MessagePage.jsx`, `mobile/src/screens/SermonPage.jsx` — removed title `layoutId`s and unused `motion` imports (U-52).
- `mobile/src/screens/Pages.jsx` — added pressed-row highlight on `FavouritesPage` rows, raised Settings full-sentence explanations to `t-callout`, and added `"Scripture quotations are from the King James Version."` under Settings > About (U-47, U-48, U-52).
- `mobile/src/screens/FirstRun.jsx`, `mobile/src/screens/MotionLab.jsx` — raised full-sentence helper notes to `t-callout` (U-47).
- `mobile/tests/noUppercase.test.mjs` (new), `mobile/tests/motion.test.mjs` (new), `mobile/tests/gate.test.mjs`, `mobile/tests/tokens.test.mjs`, `mobile/tests/greeting.test.mjs` — added/updated tests for uppercase/min font size, calm springs & tab fade, repeat launch skipping opening, dark-mode warm ivory/crest contrast pairs, and KJV `{ text, ref }` blessings.

## Tests added
- `mobile/tests/noUppercase.test.mjs` — proves no CSS file under `src/design/` uses `text-transform: uppercase` or sets a `font-size` / `--t-*` token below `0.75rem`.
- `mobile/tests/motion.test.mjs` — proves `SPRING_TAB` and `SPRING_SHEET` have `bounce: 0` with the specified durations, `SPRING_SHEET_FLICK` keeps `bounce: 0.1`, and `TAB_ENTER` / `TAB_ENTER_TRANSITION` fade opacity only over 140 ms with no `y`.
- `mobile/tests/gate.test.mjs` (extended) — proves repeat launches (`seenOpening: true`) never include `MODES.opening` in their stage sequence and that `App.jsx` starts with `initialMode({ seenOpening, firstRunDone })`.
- `mobile/tests/tokens.test.mjs` (extended) — proves `--on-brand` on `--brand` (dark) and `--on-crest-2` on `--crest` (light and dark) meet 4.5:1 WCAG AA, and that dark `--brand` is `#ece8df` on `#121d4f` (not `#b3c3f2`).
- `mobile/tests/greeting.test.mjs` (updated) — proves every blessing is `{ text, ref }` with valid Scripture reference (or `null` for liturgy), at least 8 unique blessings per part, max 80 characters, no em dashes or exclamation marks, and `.blessing.text` / `.blessing.ref` across pick tests.

## Tests seen failing first
- Yes:
  - `tests/noUppercase.test.mjs`: `AssertionError: app.css contains text-transform: uppercase` and `AssertionError: app.css has font-size: 0.625rem (< 0.75rem)`.
  - `tests/gate.test.mjs`: `SyntaxError: The requested module '../src/lib/gate.js' does not provide an export named 'launchStages'`.
  - `tests/motion.test.mjs`: `SyntaxError: The requested module '../src/lib/motion.js' does not provide an export named 'SPRING_SHEET_FLICK'`.
  - `tests/tokens.test.mjs`: `AssertionError: Expected values to be strictly equal: + '#b3c3f2' - '#ece8df'`.
  - `tests/greeting.test.mjs`: failed on `every blessing carries a valid Scripture reference or null for liturgy`, `every line is short...`, `each part of the day has at least 8 blessings...`, `special days have their own salutation`, and `the same blessing never shows twice in a row`.

## Acceptance checks

1. Always-run checks for `mobile/`: passed with 0 errors and 0 warnings (pasted below).

2. Greps:
```text
$ grep -rn "layoutId" mobile/src
mobile/src/components/Chrome.jsx:58:            {on && <motion.span layoutId="tab-ribbon" className="tab-ribbon" transition={SPRING_TAB} aria-hidden="true" />}
mobile/src/screens/Pages.jsx:198:              {on && <motion.span layoutId="segment-pill" className="segment-pill" transition={SPRING_SNAPPY} />}
mobile/src/screens/Events.jsx:33:            {on && <motion.span layoutId="view-pill" className="segment-pill" transition={SPRING_SNAPPY} />}
mobile/src/screens/Sermons.jsx:33:            {on && <motion.span layoutId="subtab-pill" className="segment-pill" transition={SPRING_SNAPPY} />}
(exit code 0 — zero title layoutIds remain; see Deviations below regarding the 4 tab-ribbon and segment-pill indicators)

$ grep -rn "useDeviceTilt\|lib/tilt" mobile/src
(no output, exit code 1)

$ grep -rn "text-transform: uppercase" mobile/src/design
(no output, exit code 1)

$ grep -rn "–" mobile/src
(no output, exit code 1)

$ grep -rn "motion.li" mobile/src
(no output, exit code 1)
```

3. Browser check at 412 × 839 (and visual check of tab labels at 360px wide): **NOT RUN** — no live browser session was executed in this environment. Left unverified for Claude / the owner to check. (By CSS width math, `.tab-bar` uses `grid-auto-columns: minmax(3.5rem, max-content)` with 4px left/right padding; at `0.75rem` (12px) bold, the five labels `Home`, `Events`, `Sermons`, `Hymns`, `Announcements` total ~322px inside the 352px inner width of a 360px viewport.)

## Always-run checks

From `mobile/`:
```text
$ npm test
1..157
# tests 157
# suites 0
# pass 157
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3997.016839

$ npm run lint
npm notice run upcz-app@0.1.0 lint
npm notice run eslint .
(no output, exit code 0)

$ npm run build
✓ 608 modules transformed.
...
dist/assets/index-Dkc7kzHn.js                                       333.52 kB │ gzip: 108.60 kB
✓ built in 1.13s
```

## Deviations
- `grep -rn "layoutId" mobile/src`: T14 Part A2 specifies deleting every `layoutId` on titles (`Events.jsx`, `Announcements.jsx`, `Sermons.jsx`, `Hymns.jsx`, `Home.jsx`, `MessagePage.jsx`, `SermonPage.jsx`) and `titleLayoutId` in `Sheet.jsx`, all of which were removed. The four remaining `layoutId` matches are the sliding bottom-tab ribbon (`Chrome.jsx:58`, which is the sole consumer of `SPRING_TAB` required by Part A4) and the three segmented-control pill/underline indicators (`Pages.jsx:198`, `Events.jsx:33`, `Sermons.jsx:33`). I kept those four non-title indicators so `SPRING_TAB` and the red tab ribbon continue to work as specified in Part A4 and Part C3.
- Updated `mobile/DESIGN.md` line 26 and `mobile/tests/tokens.test.mjs` (`#b3c3f2` → `#ece8df`) because `tokens.test.mjs` asserts that `tokens.css` and `DESIGN.md` share the approved dark brand hex, which T14 Part C1 replaced with `#ece8df`.
- Added `mobile/src/lib/usePressedRow.js` to share the `--brand-wash` tapped-row highlight timer across `Home.jsx`, `Events.jsx`, `Announcements.jsx`, `Sermons.jsx`, `Hymns.jsx` and `Pages.jsx` (Part A2).

## Things I could not verify
- Acceptance check 3 in a live browser at 412 × 839 (second launch going straight to Home, tab switching with no bounce and no rise, Home showing the Scripture line with its reference, and dark-mode Continue / Add to calendar as ivory buttons with navy text).
- Live visual check of the five tab labels fitting at 360px wide (verified by CSS layout calculation only).

## Review and merge (master)

Merged `task/T14` into `claude/phase-5-dashboard-gxzpfx` after review. App: 157 tests pass, lint clean, build OK. The greps are clean except four `layoutId`s, which are the tab ribbon and the three segment pills. That deviation is accepted: the spec's Part A2 is about titles, and the grep in the acceptance list was stricter than intended.

**Browser check 3, run by master** (Playwright, 412 × 839, light and dark, local backend):
- First launch shows the opening; tapping it skips straight to first run (about 0.9 s). A second launch never shows the opening or first run; the tab bar appears after about 0.3 s.
- Home shows the blessing with its reference, for example "The Lord is thy shade upon thy right hand." / "Psalm 121:5", and "Prepare ye the way of the Lord." / "Isaiah 40:3" in Advent.
- Tab change: the screen has no vertical movement and the ribbon does not overshoot.
- Dark mode: Continue and Add to calendar are ivory `#ece8df` with navy `#121d4f` text. Light mode is unchanged (navy with white text).
- No element renders uppercase, and no text is smaller than 12px. At 360px wide, all five tab labels fit with no overflow.
- "No hymns match" shows only when a search finds nothing in a book that has hymns.

**Fixes by master:**
1. **The tapped-row highlight never cleared.** Opening a sheet loads its code lazily, so React suspends the tab tree for a moment and runs the effect cleanups. That cleanup cancelled the 400 ms timer kept in a ref, but the highlight stayed on, so the row stayed highlighted even after the sheet closed. `usePressedRow` now keeps the timer in an effect keyed on the press, so it re-arms when the tree comes back. Checked on Events, Announcements and Sermons: the highlight is on at 300 ms and off by 700 ms.
2. **The Settings note claimed too much.** "Scripture quotations are from the King James Version" was wrong, because Today's verse is written by each branch and isn't necessarily KJV. It now reads "The Bible verses under the greeting are from the King James Version."

**Still needs a real phone:** the native splash hand-off (`SplashScreen.hide` once the first screen renders) and the sheet's upward-flick spring.
