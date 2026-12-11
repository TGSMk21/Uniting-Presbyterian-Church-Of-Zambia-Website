# T12: UI review, Tier 1 (things that are broken, misleading or inaccessible)

**Requested by:** the owner, 2026-12-11 · **Area:** website + dashboard + app (no backend) · **Branch:** `task/T12` · **Depends on:** T11 (merged)

## Background (read first)

Three reviewers checked every screen of the website, dashboard and app. Each change below was kept by at least 2 of 3 votes. The full write-up is in `docs/ui-review/`:
- `README.md` has the votes and the ranking;
- `proposals-A.md`, `proposals-B.md` and `proposals-C.md` hold the original proposals, with file and line references.

**This task is Tier 1 only.** Where this file and a proposal differ, **this file wins**. Don't do Tier 2 to 4 items, even when they're in the same file:
- no typeface change;
- no new headline copy;
- no removal of the tracked capitals, except in the footer as described below;
- no motion redesign beyond what's listed here.

The ballot items covered: U-1, U-2, U-7, U-14, U-15, U-21, U-26, U-33, U-43, U-46, U-51, U-53, U-57, U-58 and U-64.

## Decisions (don't change them)

1. **The word is "branch"** on all three surfaces, never "congregation" (U-15; all three reviewers agreed).
2. **The church's name** is "Uniting Presbyterian Church in Zambia", with a lowercase "in".
3. **Page titles use a middle dot** as the separator, never an em dash. Example: `Chilanga · Uniting Presbyterian Church in Zambia`.
4. **Website content is visible without waiting for scrolling.** The scroll reveal is removed, not tuned.
5. **The meeting organiser answers like everyone else.** This is a front-end change only. No backend change in this task.
6. **No new dependencies** and no new colours, except the three token values given in Part D.

## Part A: website (`presbyterian-web/`)

### A1. Serif headings fall back to Times (U-2)

`app/globals.css` asks for the literal families `'Playfair Display'`, `'Cormorant Garamond'` and `'Inter'`. There are about nine rules, near lines 100, 174 and 2087 to 2532. The fonts are loaded with `next/font/local` (`app/fonts.js`), which registers generated names, so the browser can't match them and falls back to Times.

- Replace each one with the font's CSS variable and a fallback:
  - `var(--font-playfair), Georgia, serif`
  - `var(--font-cormorant), Georgia, serif`
  - for Inter, delete the rule (the body already gets `inter.className`) or use its variable if `fonts.js` defines one.
- Make sure the variables are actually applied on `<html>` or `<body>` in `app/layout.js` and in `app/dashboard/layout.js`.
- Test: `tests/fontFamilies.test.mjs` reads `app/globals.css` and `app/dashboard/dashboard.css`, and fails on any `font-family:` value whose first family is a quoted literal name.

### A2. Remove the scroll reveal (U-1)

- Remove every `ScrollReveal` wrapper from `app/(national)/*` and `app/[branch]/*`. Render the children directly and keep their own class names.
- Delete the `.reveal`, `.reveal.visible` and `.reveal-delay-*` rules from `globals.css`, near lines 1911 to 1922.
- Delete `ScrollReveal` from `components/UniversalComponents/scroll-reveal.js`.
  - Keep `useProgressObserver` (project bars), unchanged.
  - If nothing else is left in the file, move `useProgressObserver` to `components/UniversalComponents/progress-observer.js` and update its imports.
- Test: `grep -rn "ScrollReveal\|className=\"reveal" app components` finds nothing. Paste the output into the report.

### A3. Footer (U-7)

File: `components/UniversalComponents/footer-client.js`.

- **Links:** a link is rendered only when it has a real target.
  - Facebook, YouTube and Give: only when the page data has a URL for them. If there's no field for them today, don't render them, and say so in the report.
  - Privacy goes to `/privacy`.
  - Remove "Terms" (there's no page).
  - No `href="#"` anywhere in the footer.
- **Groups:** two groups with sentence-case headings, with no duplicate links:
  - "This site": each nav link once;
  - "Get in touch": email, phone, and social links when present.
- **Legal row:** `© <year> Uniting Presbyterian Church in Zambia` on every footer, national and branch, followed by the Privacy link.
- **Phones (≤ 700 px):** the two groups sit side by side. Each link is at least 44 px tall.
- Test: a render or unit test fails if the footer contains `href="#"`.

### A4. Church name and title separators (U-14)

Change every "Church In Zambia" to "Church in Zambia", and every em dash in a `title` or `description` to a middle dot, in:
- `app/layout.js`
- `app/(national)/layout.js`
- `app/(national)/page.js`
- `app/(national)/find-a-branch/page.js`
- `app/(national)/privacy/page.js`
- `app/[branch]/layout.js`
- `app/dashboard/layout.js`
- `app/dashboard/login/page.js`

`grep -rn "Church In Zambia" app components` must find nothing.

### A5. Menu drawer safe for keyboard and screen readers (U-26, website part)

File: `components/UniversalComponents/nav-client.js` and its CSS in `globals.css`.

- **When closed:** the drawer has `inert` and `visibility: hidden`. Transition `visibility 0s linear 300ms` on close and `0s` on open, so the slide-out still shows.
- **Toggle button:** gets `aria-expanded` and `aria-controls`.
- **Opening:** focus moves to the first link.
- **Closing:** Escape or a tap on the dim area closes it and returns focus to the toggle.
- **Current page:** the link has `aria-current="page"`.
- **Direction:** the drawer slides in from the **right**, matching its button. Open over 300 ms with `cubic-bezier(0.32, 0.72, 0, 1)`; close over 220 ms. Under `prefers-reduced-motion`, no slide: show and hide only.

## Part B: dashboard (`presbyterian-web/app/dashboard`, `components/DashboardComponents`, `components/WorkspaceComponents`)

### B1. Mobile sidebar drawer (U-26, dashboard part)

File: `components/DashboardComponents/dashboard-shell.js` and `dashboard.css`. Apply the same rules as A5: inert when closed, focus in on open, Escape closes it and returns focus, and `aria-expanded` on the toggle. Its slide direction stays as it is.

### B2. The organiser can answer their own invitation (U-33)

- In `app/dashboard/(staff)/meetings/[id]/page.js`, about line 61, show the answer control to the organiser as well: remove the `!meeting.is_organiser` condition.
- Check that `MyAnswer` in `meeting-panel.js` works for them. The backend already lets any invited person answer; say in the report if it doesn't.

### B3. Copy that points at things that aren't there (U-43)

- **`attendee-chooser.js`, about line 64:** "Tap a group above" appears only when there are groups. With none, the text is "Find people by name to invite them."
- **"Django admin" wording:** the Staff and History pages (`staff/page.js` about line 32, `history/page.js` about line 41, `staff/[id]/page.js` about line 72) say things are managed in "the Django admin". Change it to "by the national office", and show that sentence only to superusers.
- **Notifications page:** the sidebar marks the bell item as current (`aria-current="page"` plus its selected style), and Overview is not selected.

## Part C: app (`mobile/src/`)

### C1. Make the "Reduce motion" switch work (U-53)

- **Hooks:** replace every `useReducedMotion()` from motion/react with `useReducedMotionConfig()`, which honours `<MotionConfig>`. The calls are in:
  - `Sheet.jsx`, `Page.jsx`, `FirstRun.jsx`, `Crest.jsx`, `Opening.jsx`, `Hymns.jsx`
  - `App.jsx` (two calls)
- **Page flag:** in `useReduceMotion` (`lib/useSettings.js`), also set `document.documentElement.dataset.motion = on ? "reduce" : ""`.
- **CSS:** in `design/base.css`, repeat the existing `prefers-reduced-motion: reduce` rules under `:root[data-motion="reduce"]`.
- **Tilt:** pass the combined flag to `useDeviceTilt`, so the tilt stops when the switch is on.
- Test: a unit test that switching the setting on sets `data-motion="reduce"`.

### C2. The event sheet's date and place line (U-46)

File: `screens/Events.jsx`, about lines 75 to 82, and `design/app.css`, about line 637.

- **Layout:** replace the run-on paragraph with two rows, each a flex line: the icon (16 px, `flex: none`, `margin-top: 2px`) then the text, with a gap of `var(--s-2)`.
- **Text:**
  - Row 1: `Thursday 17 December, 09:00 to 11:00`, or just the time if there's no end time.
  - Row 2: the place. Leave the row out when there's no place.
- **Separators:** no middle dots and no en dashes.
- **Icons:** add `.inline-icon { display: inline-block; }`, so other inline icons aren't broken by the base `svg { display: block }`.

### C3. Bottom sheets scroll, and drag from the handle (U-51)

Files: `components/Sheet.jsx` and `design/app.css` (`.sheet`, `.sheet-body`).

- **`.sheet`:** `display: flex; flex-direction: column`, and remove its `touch-action: none`.
- **`.sheet-body`:** `flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y`, plus bottom padding `calc(var(--safe-bottom) + var(--s-6))`.
- **Drag:** wrap the grip and title in a header block with `touch-action: none`. Drag with `useDragControls()` and `dragListener={false}`, starting from the header's `onPointerDown`.
  - Also start the drag from the body when it's scrolled to the top (`scrollTop === 0`) and the finger moves down.
  - Keep the existing `sheetShouldClose` rule.
- Test: keep the existing sheet tests passing. In the report, describe a check that a long announcement can be scrolled to its end.

### C4. Sheet close button and focus (U-57)

File: `components/Sheet.jsx`.

- Add a 48 px close button: Phosphor `X`, `aria-label="Close"`, top right of the sheet header.
- On open, focus the title (`tabIndex={-1}`).
- While the sheet is open, set `inert` on `.tabs-layer` and on any open `.page`, and remove it on close.
- Escape and the Android back button keep working.

### C5. Focus moves into pages and back (U-58)

Files: `screens/Page.jsx` and `App.jsx`.

- On mount, focus the page's `h1.page-bar-title` (`tabIndex={-1}`, `preventScroll: true`).
- Before opening, remember `document.activeElement`. On close, restore focus to it if it's still in the document. Follow the same pattern as `Sheet.jsx`.

### C6. "Branch" everywhere, and a first-run list that fits (U-15)

- **`components/BranchPicker.jsx`:**
  - placeholder: "Search for your branch";
  - no-match text: "No branch matches “…”. …" (keep the rest of the sentence).
- **`screens/FirstRun.jsx`:** "Tell us your name and your branch, and the app will bring you its daily message, sermons, events and news."
- **`components/Chrome.jsx`:** change "congregation" to "branch" in the comment on line 1.
- **The list:** show at most **6** branches. When there are more, show the line "Search to find your branch" under the list, and keep the Continue button on screen at 412 × 839. The search still covers every branch.
- Test: with 60 branches and an empty search, the picker renders 6 rows.

### C7. A proper confirmation for "Delete my information" (U-64)

Files: `screens/Pages.jsx`, about lines 283 to 295, and `App.jsx`, about lines 323 to 339.

- **Remove** the tap-twice arming.
- **Confirmation:** tapping the row opens the existing `Sheet`:
  - title: "Delete everything on this phone?";
  - the same list of what will be removed;
  - a red "Delete" button;
  - a "Keep my information" button, which has focus when the sheet opens.
- **After deleting:** the welcome (first-run) screen shows this notice at the top: "Your information has been removed from this phone." Use the existing `Notice` component.
- Test: the delete action runs only from the sheet's Delete button.

## Part D: contrast (U-21)

Change these token values:

| Surface | File | Token | New value | Note |
|---|---|---|---|---|
| Website | `app/globals.css` | `--muted` | `#5f5a52` | light theme; dark stays |
| Dashboard | `app/dashboard/dashboard.css` | `--d-text-3` | `#5f6672` | |
| App | `mobile/src/design/tokens.css` | `--ink-3` | check only | see below |

- **App:** check `--ink-3` against both `--paper` and `--paper-deep`. If it's under 4.5:1 on either, darken it just enough, and give the before and after ratios in the report.
- **Dashboard text size:** raise help and meta text from 0.8125rem to 0.875rem.
- **Test:** `presbyterian-web/tests/contrast.test.mjs` computes the WCAG ratio of `--muted` on `--cream`, and of `--d-text-3` on the dashboard background and on white. It reads the values from the CSS files and fails under 4.5:1.

## Acceptance checks

1. **Always-run checks:** everything in `docs/tasks/README.md` passes for `mobile/` and `presbyterian-web/`. Paste the last lines.
2. **Greps:** each of these finds nothing. Paste the outputs.
   ```bash
   grep -rn "Church In Zambia" presbyterian-web/app presbyterian-web/components
   grep -rni "congregation" mobile/src presbyterian-web/app presbyterian-web/components
   grep -rn 'href="#"' presbyterian-web/components/UniversalComponents/footer-client.js
   grep -rn "ScrollReveal" presbyterian-web/app presbyterian-web/components
   ```
3. **Website in a browser, if you can run it:** headings on a sermon page and the 404 page are in Playfair, not Times. A branch home shows all its sections with no scrolling needed for them to appear. The menu can be opened and closed with the keyboard alone. If you can't run a browser, say so; Claude will check.
4. **App in a browser at 412 × 839, if you can run it:**
   - With Reduce motion on, opening a page has no slide.
   - The event sheet shows the date and the place each on one line with its icon.
   - A long announcement scrolls to its end.
   - First run shows 6 branches and the Continue button without scrolling.
   - If you can't run it, say so.

## Out of scope

- Everything in Tiers 2 to 4 of `docs/ui-review/README.md`.
- Any backend change.
- The dashboard's own tracked-capital labels.
- The hero, header and colour changes.
