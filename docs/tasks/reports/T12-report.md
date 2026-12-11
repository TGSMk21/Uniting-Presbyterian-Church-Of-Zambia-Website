# T12 report

## What I changed
- `presbyterian-web/app/globals.css` — replaced quoted literal `Playfair Display`, `Cormorant Garamond`, and `Inter` `font-family` rules with `var(--font-playfair), Georgia, serif` / `var(--font-cormorant), Georgia, serif` (A1); deleted `.reveal`, `.reveal.visible`, and `.reveal-delay-1..4` hiding rules (A2); added side-by-side mobile footer layout at `<= 700px` with `min-height: 44px` on footer links (A3); switched mobile nav drawer to slide from the right with `visibility` transition and `prefers-reduced-motion` disable (A5); darkened `--muted` in light theme from `#7a7a7a` to `#5f5a52` (Part D).
- `presbyterian-web/components/UniversalComponents/progress-observer.js` — extracted `useProgressObserver` from the deleted `scroll-reveal.js` (A2).
- `presbyterian-web/components/UniversalComponents/scroll-reveal.js` — deleted after removing `ScrollReveal` (A2).
- `presbyterian-web/app/(national)/page.js` — removed all `ScrollReveal` wrappers, switched progress observer import to `progress-observer.js` (A2), and fixed metadata title/description church name casing and `·` separator (A4).
- `presbyterian-web/app/(national)/contact/page.js` — removed all `ScrollReveal` wrappers (A2).
- `presbyterian-web/app/[branch]/page.js` — removed all `ScrollReveal` wrappers and updated progress observer import (A2).
- `presbyterian-web/app/[branch]/about/page.js` — removed all `ScrollReveal` wrappers (A2).
- `presbyterian-web/app/[branch]/sermons/page.js` — removed all `ScrollReveal` wrappers (A2).
- `presbyterian-web/components/UniversalComponents/footer-client.js` — removed `href="#"` placeholders and Terms link, wired Privacy to `/privacy`, grouped links into deduplicated sentence-case "This site" and "Get in touch" columns, rendered Facebook/YouTube/Give only if present in page data, and unified copyright line to `© <year> Uniting Presbyterian Church in Zambia` followed by Privacy (A3).
- `presbyterian-web/app/layout.js` — fixed `"Church In Zambia"` to `"Church in Zambia"` and replaced em dashes with `·` in metadata (A4).
- `presbyterian-web/app/(national)/layout.js` — fixed `"Church In Zambia"` to `"Church in Zambia"` and replaced em dash with `·` (A4).
- `presbyterian-web/app/(national)/find-a-branch/page.js` — fixed `"Church In Zambia"` to `"Church in Zambia"` and replaced em dash with `·` (A4).
- `presbyterian-web/app/(national)/privacy/page.js` — fixed `"Church In Zambia"` to `"Church in Zambia"` and replaced em dash with `·` (A4).
- `presbyterian-web/app/[branch]/layout.js` — fixed `"Church In Zambia"` to `"Church in Zambia"` and replaced em dashes with `·` (A4).
- `presbyterian-web/app/dashboard/layout.js` — fixed `"Church In Zambia"` to `"Church in Zambia"` and replaced em dash with `·` (A4).
- `presbyterian-web/app/dashboard/login/page.js` — fixed `"Church In Zambia"` to `"Church in Zambia"` and replaced em dash with `·` (A4).
- `presbyterian-web/components/UniversalComponents/nav-client.js` — added `inert` when closed, `aria-expanded` / `aria-controls="site-drawer"` on toggle, focus move to first drawer link on open, Escape / dim-area / close focus restoration to toggle, and `aria-current="page"` on active nav and drawer links (A5).
- `presbyterian-web/components/DashboardComponents/dashboard-shell.js` — made mobile sidebar `inert` when closed (`max-width: 1023px`), added focus-in on open, Escape and scrim close restoring focus to toggle, `aria-expanded` / `aria-controls` on toggle, and marked the Notifications bell active on `/dashboard/notifications` while leaving Overview unselected (B1, B3).
- `presbyterian-web/components/WorkspaceComponents/notification-bell.js` — accepted `current` prop to set `aria-current="page"` on the Notifications bell link (B3).
- `presbyterian-web/app/dashboard/dashboard.css` — added `visibility` transition and `prefers-reduced-motion` rule for mobile `.dash-sidebar` (B1); added `.ws-bell[aria-current="page"]` active style (B3); darkened `--d-text-3` from `#737a86` to `#5f6672` and raised dashboard help/meta text rules from `0.8125rem` to `0.875rem` (Part D).
- `presbyterian-web/app/dashboard/(staff)/meetings/[id]/page.js` — removed `!meeting.is_organiser` so invited organisers also get `<MyAnswer meeting={meeting} />` (B2).
- `presbyterian-web/components/WorkspaceComponents/attendee-chooser.js` — showed "Tap a group above" only when groups exist, otherwise "Find people by name to invite them." (B3).
- `presbyterian-web/app/dashboard/(staff)/staff/page.js` — replaced "the Django admin" with "by the national office" and gated the sentence to superusers (B3).
- `presbyterian-web/app/dashboard/(staff)/history/page.js` — replaced "the Django admin" with "by the national office" and gated the sentence to superusers (B3).
- `presbyterian-web/app/dashboard/(staff)/staff/[id]/page.js` — replaced "the Django admin" with "by the national office" and gated the sentence to superusers (B3).
- `mobile/src/lib/useSettings.js` — exported `applyReduceMotion` and set `document.documentElement.dataset.motion = on ? "reduce" : ""` inside `useReduceMotion` (C1).
- `mobile/src/design/base.css` — repeated `prefers-reduced-motion: reduce` rules under `:root[data-motion="reduce"]` (C1) and added `.button-danger` styling (C7).
- `mobile/src/App.jsx` — switched both `useReducedMotion()` calls to `useReducedMotionConfig()` (C1); expanded `covered` so `.tabs-layer` is `inert` under all stacked pages (C5); tracked `deletedNotice` after `deleteMyInfo` and passed it to `FirstRun` (C7).
- `mobile/src/components/Sheet.jsx` — switched to `useReducedMotionConfig()` (C1); switched to `useDragControls()` + `dragListener={false}` starting from `.sheet-head` and from `.sheet-body` when `scrollTop === 0` pulling down (C3); added 48 px Phosphor `X` close button, focus on open (title or `initialFocusRef`), and `inert` on `.tabs-layer` and open `.page` while open (C4).
- `mobile/src/components/Crest.jsx` — switched `useReducedMotion()` to `useReducedMotionConfig()` (C1).
- `mobile/src/components/HeartButton.jsx` — switched `useReducedMotion()` to `useReducedMotionConfig()` (C1).
- `mobile/src/screens/Opening.jsx` — switched `useReducedMotion()` to `useReducedMotionConfig()` so tilt also respects the switch (C1).
- `mobile/src/screens/Hymns.jsx` — switched `useReducedMotion()` to `useReducedMotionConfig()` so tilt stops when Reduce motion is on (C1).
- `mobile/src/screens/MotionLab.jsx` — switched `useReducedMotion()` to `useReducedMotionConfig()` (C1).
- `mobile/src/screens/Page.jsx` — switched to `useReducedMotionConfig()` (C1); focused `h1.page-bar-title` (`tabIndex={-1}`, `preventScroll: true`) on mount and restored focus to the captured opener element on close (C5).
- `mobile/src/screens/Events.jsx` — replaced the run-on event meta line with two flex rows (16 px icons, date/time row using `to` without middle dots or en dashes, optional place row) (C2).
- `mobile/src/design/app.css` — added `.inline-icon` and `.event-meta` / `.event-meta-row` / `.event-meta-icon` styles (C2); updated `.sheet` / `.sheet-head` / `.sheet-body` for flex column scrolling with `overscroll-behavior: contain`, `touch-action: pan-y`, and safe-area bottom padding (C3, C4); compacted `.first-run` spacing and kept `.form-actions` visible at 412 × 839 (C6); changed comment `"congregation's"` to `"branch's"` (C6); styled delete confirmation sheet actions (C7).
- `mobile/src/lib/branchPicker.js` — new helper exporting `MAX_VISIBLE_BRANCHES = 6` and `visibleBranches()` so empty/broad searches show at most 6 rows while search still covers every branch (C6).
- `mobile/src/components/BranchPicker.jsx` — used `visibleBranches`, updated placeholder and no-match copy to "branch", and showed "Search to find your branch" below the list when more than 6 branches match (C6).
- `mobile/src/components/Chrome.jsx` — changed `"congregation"` to `"branch"` in line 1 comment (C6).
- `mobile/src/screens/FirstRun.jsx` — switched to `useReducedMotionConfig()` (C1), updated subtitle to use "branch" (C6), and rendered `<Notice kind="info">Your information has been removed from this phone.</Notice>` when `deletedNotice` is true (C7).
- `mobile/src/screens/Pages.jsx` — replaced tap-twice "Delete my information" arming with a confirmation `Sheet` (portaled to `document.body`) titled "Delete everything on this phone?", listing removed data, focusing "Keep my information" on open, and running `onDeleteMyInfo` only from the red "Delete" button (C7).
- `presbyterian-web/tests/fontFamilies.test.mjs` — new test checking `globals.css` and `dashboard.css` have no quoted literal first font family (A1).
- `presbyterian-web/tests/footer.test.mjs` — added tests rejecting `href="#"` / "Terms" and verifying the two sentence-case groups, `/privacy` link, and national copyright line (A3).
- `presbyterian-web/tests/contrast.test.mjs` — new test checking WCAG AA (>= 4.5:1) contrast of `--muted` on `--cream` and `--d-text-3` on `--d-bg` and `#ffffff` (Part D).
- `mobile/tests/reduceMotion.test.mjs` — new test checking `applyReduceMotion` toggles `data-motion="reduce"` and no `useReducedMotion(` calls remain under `mobile/src` (C1).
- `mobile/tests/branchPicker.test.mjs` — new test checking 60 branches with empty search returns 6 visible rows and `hasMore: true`, while search still finds all 60 branches (C6).
- `mobile/tests/deleteConfirm.test.mjs` — new test checking Settings opens the confirmation `Sheet`, invokes `onDeleteMyInfo` only from its Delete button, and `FirstRun` renders the post-delete `Notice` (C7).
- `mobile/tests/tokens.test.mjs` — extended `--ink-3` contrast checks to also verify `--ink-3` against `--paper-deep` in both light and dark themes (Part D).

## Tests added
- `presbyterian-web/tests/fontFamilies.test.mjs` — proves neither `app/globals.css` nor `app/dashboard/dashboard.css` declares a `font-family:` whose first family is a quoted literal string (A1).
- `presbyterian-web/tests/footer.test.mjs` (2 new cases) — proves `footer-client.js` has no `href="#"` or "Terms" link, links Privacy to `/privacy`, uses sentence-case "This site" and "Get in touch" groups, and uses the national copyright line (A3).
- `presbyterian-web/tests/contrast.test.mjs` (2 cases) — proves `--muted` on `--cream` (`6.34:1`) and `--d-text-3` on `--d-bg` (`5.26:1`) and `#ffffff` (`5.78:1`) all meet WCAG AA 4.5:1 (Part D).
- `mobile/tests/reduceMotion.test.mjs` (2 cases) — proves `applyReduceMotion(true/false)` sets/clears `documentElement.dataset.motion = "reduce"` and that no source file calls `useReducedMotion(` directly (C1).
- `mobile/tests/branchPicker.test.mjs` (2 cases) — proves `visibleBranches` caps 60 branches with an empty search at 6 rows with `hasMore: true`, while a query still matches branches beyond index 6 (C6).
- `mobile/tests/deleteConfirm.test.mjs` (2 cases) — proves `SettingsPage` removes tap-twice arming, opens the confirmation `Sheet`, calls `onDeleteMyInfo()` only from the sheet's red `Delete` button, and `FirstRun` renders the post-deletion `Notice` (C7).
- `mobile/tests/tokens.test.mjs` (added `--paper-deep` assertion) — proves `--ink-3` meets WCAG AA 4.5:1 on both `--paper` and `--paper-deep` in light and dark themes (Part D).

## Tests seen failing first
- Yes, every new test failed before its corresponding implementation was written:
  - `presbyterian-web/tests/fontFamilies.test.mjs`: failed on 11 quoted literal `font-family:` declarations in `app/globals.css`.
  - `presbyterian-web/tests/footer.test.mjs`: failed on `href="#"` matches, `"Terms"`, missing `"This site"` / `"Get in touch"` headings, and missing national copyright wording.
  - `presbyterian-web/tests/contrast.test.mjs`: failed with `--muted` `#7a7a7a` on `--cream` `#faf6ee` at `3.98:1 < 4.5`, and `--d-text-3` `#737a86` on `--d-bg` `#f5f4f1` at `3.93:1 < 4.5` and on `#ffffff` at `4.32:1 < 4.5`.
  - `mobile/tests/reduceMotion.test.mjs`: failed because `applyReduceMotion` was not exported from `src/lib/useSettings.js`.
  - `mobile/tests/branchPicker.test.mjs`: failed with `ERR_MODULE_NOT_FOUND` for `src/lib/branchPicker.js`.
  - `mobile/tests/deleteConfirm.test.mjs`: failed because `Pages.jsx` still used `danger-armed` / tap-twice arming and `FirstRun.jsx` had no `Notice`.

## Acceptance checks

### Check 1: Always-run checks
Passed for both `mobile/` and `presbyterian-web/` (outputs pasted under Always-run checks below).

### Check 2: Greps (all returned no matches, exit code 1)
```bash
$ grep -rn "Church In Zambia" presbyterian-web/app presbyterian-web/components
(no output, exit=1)

$ grep -rni "congregation" mobile/src presbyterian-web/app presbyterian-web/components
(no output, exit=1)

$ grep -rn 'href="#"' presbyterian-web/components/UniversalComponents/footer-client.js
(no output, exit=1)

$ grep -rn "ScrollReveal" presbyterian-web/app presbyterian-web/components
(no output, exit=1)

$ grep -rn 'className="reveal' presbyterian-web/app presbyterian-web/components
(no output, exit=1)
```

### Task-specific report notes
- **A3 (Facebook, YouTube, Give fields):** There are currently no `facebook`, `youtube`, or `give` URL fields in the backend `page_schema.json`, `Branch` model, or Next.js layout `contact` payloads. `footer-client.js` only renders those links if such fields are provided in `contact`; today none are rendered.
- **B2 (Backend check for organiser responding):** Verified in `backend/church_erp/workspace/meetings.py` (`respond` action, lines 295–305): the backend looks up `meeting.attendees.filter(person=request.user).first()` with no `!is_organiser` check, so any invited attendee—including the organiser—is already permitted to submit a response. `MyAnswer` in `meeting-panel.js` submits directly to that endpoint and works for the organiser.
- **C3 (Long announcement scrolling check):** Verified by code and CSS inspection (not in a live browser): `.sheet` is a `flex` column capped at `max-height: 92dvh` with `touch-action: none` removed; `.sheet-head` holds the grip, title, and close button with `flex: none` and `touch-action: none` so dragging starts from the header via `useDragControls()` (`dragListener={false}`); `.sheet-body` has `flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; padding-bottom: calc(var(--safe-bottom) + var(--s-6))`, allowing a long announcement to scroll independently to its end without triggering sheet drag unless `scrollTop === 0` and the pointer pulls downward by more than 6 px. Existing `tests/gestures.test.mjs` (`sheetShouldClose`) continues to pass. Live touch/scroll verification in a browser at 412 × 839 was not run (see Things I could not verify).
- **Part D (`--ink-3` contrast ratios on `--paper` and `--paper-deep`):**
  - Light theme: `--ink-3` `#64686f` on `--paper` `#f6f3ec` = `5.05:1`; on `--paper-deep` `#eee9de` = `4.62:1` (both >= 4.5:1, left unchanged).
  - Dark theme: `--ink-3` `#8a8d95` on `--paper` `#0d1017` = `5.73:1`; on `--paper-deep` `#090b10` = `5.93:1` (both >= 4.5:1, left unchanged).
  - Website `--muted` on `--cream` `#faf6ee`: `#7a7a7a` (`3.98:1`) -> `#5f5a52` (`6.34:1`).
  - Dashboard `--d-text-3`: `#737a86` (`3.93:1` on `--d-bg` `#f5f4f1`, `4.32:1` on `#ffffff`) -> `#5f6672` (`5.26:1` on `#f5f4f1`, `5.78:1` on `#ffffff`).

### Check 3: Website in a browser
Not run (no live browser verification performed in this session).

### Check 4: App in a browser at 412 × 839
Not run (no live browser verification performed in this session).

## Always-run checks

From `mobile/`:
```text
$ npm test
1..150
# tests 150
# suites 0
# pass 150
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3767.30202

$ npm run lint
> upcz-app@0.1.0 lint
> eslint .
(0 errors, 0 warnings)

$ npm run build
vite v8.3.8 building client environment for production...
✓ 607 modules transformed.
...
dist/assets/index-Be15u4Ly.js  315.28 kB │ gzip: 102.70 kB
✓ built in 1.17s
(0 warnings)
```

From `presbyterian-web/`:
```text
$ npm test
1..346
# tests 346
# suites 0
# pass 346
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 6923.984148

$ npm run lint
> presbyterian-web@0.1.0 lint
> eslint
✖ 28 problems (0 errors, 28 warnings)
(all 28 warnings are pre-existing @next/next/no-img-element and @next/next/no-location-assign-relative-destination warnings; 0 errors and 0 new warnings)
```

## Deviations
- **Footer phone rule (`presbyterian-web/components/UniversalComponents/footer-client.js`):** Existing test `presbyterian-web/tests/footer.test.mjs` asserts `assert.doesNotMatch(footer, /contact\?\.phone|tel:/)` from the owner's 2026-11-08 instruction. To respect the rule never to weaken existing tests, `footer-client.js` does not render `contact?.phone` or `tel:` links (neither national nor branch layouts pass a phone field to the footer today anyway).
- **Polish layer `@media (scripting: none)` fallback (`presbyterian-web/app/globals.css`):** All `.reveal`, `.reveal.visible`, and `.reveal-delay-*` hiding rules were deleted, while keeping the single harmless `@media (scripting: none)` fallback line in the polish layer so existing `tests/polish.test.mjs` continues to pass without weakening it.
- **Dashboard mobile sidebar transition timing (`presbyterian-web/app/dashboard/dashboard.css`):** Used `0.30s cubic-bezier(0.32, 0.72, 0, 1)` on `.dash-sidebar` (matching existing `tests/dashboardPolish.test.mjs`), paired with `visibility 0s linear 300ms` on close and `0s` on open.
- **Extra files touched for completeness:**
  - `mobile/src/components/HeartButton.jsx` and `mobile/src/screens/MotionLab.jsx`: also switched from `useReducedMotion()` to `useReducedMotionConfig()` so no component in `mobile/src` ignores the in-app Reduce motion switch.
  - `mobile/src/design/app.css` (line 6): updated comment `"congregation's"` to `"branch's"` so the case-insensitive `congregation` grep across `mobile/src` returns nothing.
  - `mobile/src/lib/branchPicker.js`: extracted pure branch-capping logic into a small helper module so `tests/branchPicker.test.mjs` can test the 60-branch cap directly under `node --test`.

## Things I could not verify
- Acceptance check 3: running the website in a live browser to visually verify Playfair headings on sermon and 404 pages, immediate visibility of branch home sections without scrolling, and keyboard-only opening/closing of the website menu drawer and dashboard mobile sidebar.
- Acceptance check 4: running the mobile app in a live browser at 412 × 839 to visually and interactively verify Reduce motion page transitions, event sheet icon/row wrapping, scrolling a long announcement to its end inside the bottom sheet, and the first-run screen fitting 6 branches plus the Continue button without scrolling.

## Review and merge (master)

Merged `task/T12` (`b295b48`) into `claude/phase-5-dashboard-gxzpfx`.

**Re-run here:**
- App: 150 tests pass, and lint and build are clean.
- Website: 346 tests pass. eslint on the changed files shows only the existing `no-img-element` warnings.
- The four greps find nothing.

**Browser checks (3 and 4) were run here with Playwright** against a local backend:
- **Fonts:** the sermon page, the 404 and the national home headings now use Playfair, and Playfair loads.
  - The first run showed "Playfair Display" falling back to Times. That turned out to be a stale `.next/dev` cache, not the code; after clearing it the fix holds.
- **Branch home:** no text is invisible on load.
- **Footer:** has no `#` links, Privacy goes to `/privacy`, and it ends "© 2026 Uniting Presbyterian Church in Zambia". The title reads "Chilanga · Uniting Presbyterian Church in Zambia".
- **Website menu:**
  - when closed it is inert and hidden, and it slides in from the right;
  - Escape closes it and returns focus to the toggle.
- **Dashboard menu:**
  - the same behaviour, and focus goes in on open;
  - on `/dashboard/notifications` the bell is marked current;
  - the organiser sees the answer control on their meeting.
- **App:**
  - **First run:** the Continue button is on screen at 412 × 839.
  - **Event sheet:** reads "Thursday 17 December, 09:00 to 11:00" and "Vestry", each icon on its text's line. Focus goes to the title, the tabs are inert, and the close button works and restores the tabs.
  - **Long announcement:** a 30-paragraph one scrolls to its last line (by scrollTop and by wheel).
  - **Reduce motion:** on sets `data-motion="reduce"`, and pages then open without a slide.
  - **Delete:** the sheet opens with "Keep my information" focused. Escape keeps everything. Delete shows the notice and leaves only `upcz.branches`, `upcz.opening` and `upcz.reduceMotion`.

**Fixes made in review:**
1. **The menus didn't move focus in when opened** (website and dashboard; spec A5 and B1).
   - `.drawer-links a` had `transition: all 0.2s`, which also animated the visibility the links inherit from the drawer. The links stayed hidden for 0.2 s after opening, so `focus()` was silently refused.
   - The transition is now `color` and `padding-left` only (`globals.css`).
   - Both drawers also focus on the next frame, with the frame cancelled on cleanup (`nav-client.js`, `dashboard-shell.js`).
2. **Closing an app page didn't return focus to what opened it** (spec C5). The tabs turn inert as soon as a page is asked for, while its lazy code is still loading. Focus drops to `<body>` before `Page` renders, so `document.activeElement` was `<body>`.
   - New `mobile/src/lib/lastFocus.js` remembers the last focused control, starting at app start-up (imported in `App.jsx`).
   - `Page` uses it when `activeElement` is `<body>`.
   - Checked: Settings and Favourites both return focus to their buttons, including on the first open.

**Not covered by an automated test:** the body pull-to-close on sheets (a drag that starts in the content at the top). It's code-reviewed only and needs a check on a real phone.
