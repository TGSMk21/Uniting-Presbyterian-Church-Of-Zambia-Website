# T13 report

## What I changed

### Backend
- `backend/church_erp/content/page_schema.json` — removed all `*_label` and `offline_*` fields, replaced defaults with the T13 table values, sentence-cased fellowship titles, and left `about.banner_text`, `about.vision_text`, `about.vision_list` and `projects.banner_text` empty by default (byte-identical to `presbyterian-web/Utilities/pageSchema.json`).
- `backend/church_erp/content/page_content.py` — updated `current_fields` to drop stored keys that are no longer in `field_specs(kind, page)` so editing pages with previously saved removed keys succeeds.
- `backend/church_erp/content/tests/test_page_content.py` — added `test_removed_schema_keys_are_dropped_on_load_and_save_succeeds` and updated existing test fixtures that referenced removed `banner_label` / `verse_label` keys.

### Website — packages, fonts and styles
- `presbyterian-web/package.json`, `presbyterian-web/package-lock.json` — installed `@fontsource-variable/newsreader@5.3.0` and `@fontsource-variable/libre-franklin@5.3.1` (`--save-exact`) and removed `@fontsource-variable/inter`, `@fontsource-variable/playfair-display` and `@fontsource/cormorant-garamond`.
- `presbyterian-web/app/fonts.js` — replaced Inter, Playfair Display and Cormorant Garamond with `next/font/local` Newsreader (`opsz` roman + italic, `--font-serif`) and Libre Franklin (`wght` roman, `--font-sans`).
- `presbyterian-web/app/layout.js` — set `lang="en-GB"`, attached `${newsreader.variable} ${libreFranklin.variable}` on `<html>`, and removed `inter.className`.
- `presbyterian-web/app/globals.css` — set body to `var(--font-sans)` at 17px (`1.0625rem`), headings to `var(--font-serif)` weight 500 with `font-optical-sizing: auto` and `-0.015em` display tracking, Scripture to Newsreader italic 400; deleted `--em` and styled heading `em` as `font-style: italic; color: inherit`; removed eyebrows/badges/pills, purple/red glows, `#2a1838`, `body::after` grain, `.daily-verse::before` quote mark, `@keyframes hero-drift`, `@keyframes pulse`, `backdrop-filter`, and every `transition: all`; styled opaque flat header with plain active underline, flat-navy hero (`min(72vh, 40rem)` desktop / `auto` on ≤700px) with no-photo fact card and quiet entrance/cross-fade (U-23), inline `.mybranch-strip` (no floating prompt), flat `.live-dot`, `@media (hover: hover)` quiet hovers, sermons newest-feature layout, 62ch About reading column with square 240px minister photo, and `.event-rows` dated event rows.
- `presbyterian-web/app/dashboard/dashboard.css` — switched dashboard text to `var(--font-sans)` with Newsreader 500 only on page headings and the "UPCZ Staff" wordmark; changed `.dash-sidenav-label`, `.ws-level-label` and `.dash-preview-kicker` to sentence case (`0.8125rem`, weight 600, `letter-spacing: 0`, `--d-text-2`, no `text-transform`).

### Website — utilities and components
- `presbyterian-web/Utilities/pageSchema.json` — updated defaults and removed `*_label` / `offline_*` keys (byte-identical to `backend/church_erp/content/page_schema.json`).
- `presbyterian-web/Utilities/dates.mjs` (new) — en-GB 24-hour Lusaka date/time formatter exporting `longDate`, `shortDate`, `shortDateWithYear`, `monthYear`, `time`, `timeRange` and `dateParts`.
- `presbyterian-web/Utilities/DateFormatter.js` (deleted) — replaced by `Utilities/dates.mjs`.
- `presbyterian-web/Utilities/timeFormat.js` — delegated to `Utilities/dates.mjs` (24-hour Lusaka format, no AM/PM).
- `presbyterian-web/Utilities/projectItems.mjs` — formatted event dates and times via `Utilities/dates.mjs` (`"Thursday 17 December, 09:00 to 11:00"`) and updated `"Projects & Events"` copy to `"Events and projects"`.
- `presbyterian-web/Utilities/branchContent.mjs`, `Utilities/branchDetails.mjs`, `Utilities/churchLocator.js`, `Utilities/securityHeaders.mjs` — updated remaining hard-coded `"Projects & Events"`, `"Find a Branch"` and `"Lead Pastor"` strings to sentence case (`"Events and projects"`, `"Find a branch"`, `"Minister"`).
- `presbyterian-web/components/UniversalComponents/hero-carousel.js` — added quiet first-slide entrance (`data-initial`, 360ms + 8px, no blur) and 400ms cross-fade for later slides; removed blur from photo dialog; added no-photo `rightSlot` support for branch fact card.
- `presbyterian-web/components/UniversalComponents/my-branch.js` — removed the floating `MyBranchPrompt` overlay; replaced with inline `BranchPicker` (`"Your branch:"` + select + `"Open"`, or `"Your branch: {name}. Change"`) and updated footer `MyBranchBar` (`"Make {name} my branch"` / `"{name} is your branch. Change"`).
- `presbyterian-web/components/UniversalComponents/safe-image.js` (new) — small client `<img>` wrapper that hides broken event/project photos on `onError` for Server Components.
- `presbyterian-web/components/ProjectsComponents/item-board.js` — rendered activities/events as dated `.event-rows` with 56px date stamp, title, en-GB meta line (`"Thursday 17 December, 09:00 to 11:00, Vestry"`), optional right 4:3 thumbnail, no placeholder panels, and `onError` hiding on every event/project photo; removed empty picture areas on projects without photos.
- `presbyterian-web/components/SermonsComponents/VideoPlayerComponents/player.js` — switched date formatting to `dates.mjs`, removed inline font styles, and sentence-cased `"Back to sermons"`, `"About this sermon"` and `"More sermons"`.
- `presbyterian-web/components/HomeComponents/ContactComponets/send-email.js` — switched timestamp formatting to `dates.mjs` (en-GB, 24-hour Lusaka time).
- `presbyterian-web/components/DashboardComponents/branch-admin-form.js`, `components/DashboardComponents/branch-details-form.js` — updated `"Find a Branch"` references to `"Find a branch"`.

### Website — pages
- `presbyterian-web/app/(national)/layout.js` — removed `MyBranchPrompt`, updated `"Find a Branch"` to `"Find a branch"`, and removed inline font styles.
- `presbyterian-web/app/(national)/page.js` — removed eyebrows and inline font styles, added inline `BranchPicker` directly under the hero, and switched event date formatting to `dates.mjs`.
- `presbyterian-web/app/(national)/find-a-branch/page.js`, `app/(national)/contact/page.js`, `app/(national)/privacy/page.js`, `app/not-found.js` — removed `.page-banner-label` eyebrows, inline font styles, and `"Find a Branch"` title-casing; ensured Contact, Privacy and 404 show no branch prompt/bar.
- `presbyterian-web/app/[branch]/layout.js` — removed `MyBranchPrompt`, removed `"Church"` subtitle under branch name, updated nav/footer `"Projects & Events"` → `"Events and projects"` and `"Find a Branch"` → `"Find a branch"`.
- `presbyterian-web/app/[branch]/page.js` — removed eyebrows, `.daily-verse-badge` and `verse_label`; added no-photo hero service-time/address/directions fact card (`HeroFactCard`); rendered Events and projects glimpse as `.event-rows` with `SafeImage`; switched dates/times to `dates.mjs`.
- `presbyterian-web/app/[branch]/about/page.js` — rebuilt as a single `62ch` reading column (`.about-reading`) on page ground with Newsreader 19px mission, hidden vision when both `vision_text` and `vision_list` are empty, hairline-separated vision list without bullets, square 240px minister photo, and clean Find us details; removed eyebrows and inline font styles.
- `presbyterian-web/app/[branch]/sermons/page.js` — removed offline card; flat-navy `"Live now"` bar with static dot when live; newest sermon feature (`.sermon-feature`) on page 1 with `"Earlier sermons"` listing the rest from index 1; fetched `getBranch(branch)` so `{branch}` resolves in `banner_text`; switched dates to `dates.mjs`.
- `presbyterian-web/app/[branch]/projects-and-events/page.js` — removed eyebrows/inline font styles, hid empty `banner_text`, and updated metadata title to `"Events and projects"`.
- `presbyterian-web/app/dashboard/(staff)/branches/new/page.js`, `app/dashboard/(staff)/content/[branch]/details/page.js`, `app/dashboard/(staff)/content/page.js` — updated `"Find a Branch"` / `"Projects & Events"` copy to sentence case.

### Tests
- `presbyterian-web/tests/fontFamilies.test.mjs` — extended to reject `font-playfair`, `font-cormorant`, `Playfair`, `Cormorant` and `\bInter\b` anywhere in `app/` or `components/`, and to verify Newsreader/Libre Franklin variables and `lang="en-GB"`.
- `presbyterian-web/tests/noGenericStyles.test.mjs` (new) — checks `app/globals.css` contains none of `transition: all`, `@keyframes pulse`, `hero-drift`, `backdrop-filter` or `#2a1838`.
- `presbyterian-web/tests/dates.test.mjs` (new) — tests `longDate` (same-year vs other-year), `shortDate`, `time` (24-hour Lusaka), and `timeRange` (with and without end time).
- `presbyterian-web/tests/branchNav.test.mjs`, `tests/heroSlides.test.mjs`, `tests/myBranch.test.mjs`, `tests/noEmDashes.test.mjs`, `tests/pageContent.test.mjs`, `tests/palette.test.mjs`, `tests/polish.test.mjs`, `tests/projectItems.test.mjs` — updated pre-T13 assertions to match the T13 decisions (listed under Deviations).

## Tests added
- `presbyterian-web/tests/fontFamilies.test.mjs` (extended) — proves Playfair Display, Cormorant Garamond and Inter are completely absent from `app/` and `components/`, and that `app/fonts.js` + `app/layout.js` wire `--font-serif`, `--font-sans` and `lang="en-GB"`.
- `presbyterian-web/tests/noGenericStyles.test.mjs` — proves `app/globals.css` has no `transition: all`, `@keyframes pulse`, `hero-drift`, `backdrop-filter` or `#2a1838`.
- `presbyterian-web/tests/dates.test.mjs` — proves `Utilities/dates.mjs` formats en-GB 24-hour Lusaka dates (`longDate`, `shortDate`, `time`, `timeRange`) including the year rule and missing end time.
- `backend/church_erp/content/tests/test_page_content.py::SavingTests.test_removed_schema_keys_are_dropped_on_load_and_save_succeeds` — proves a `PageContent` row holding a removed schema key (`banner_label`) loads without it and saves cleanly.

## Tests seen failing first
- Yes:
  - `tests/fontFamilies.test.mjs`: failed on old Playfair/Cormorant/Inter references in `app/` and `components/` before Part A.
  - `tests/noGenericStyles.test.mjs`: failed with 34 matches (`transition: all`, `@keyframes pulse`, `hero-drift`, `backdrop-filter`, `#2a1838`) in `app/globals.css` before Part D.
  - `tests/dates.test.mjs`: failed with `ERR_MODULE_NOT_FOUND` (`Cannot find module '.../Utilities/dates.mjs'`) before Part F.
  - `test_removed_schema_keys_are_dropped_on_load_and_save_succeeds`: failed with `AssertionError: 'banner_label' unexpectedly found in {'banner_label': 'Old eyebrow', 'banner_title': 'Custom heading'}` before updating `current_fields` in `page_content.py`.

## Acceptance checks

1. Always-run checks for `presbyterian-web/` and `backend/`: passed (outputs pasted below).

2. Greps and `cmp`:
```text
$ grep -rn "font-playfair\|font-cormorant\|Playfair\|Cormorant" presbyterian-web/app presbyterian-web/components
(no output, exit code 1)

$ grep -rn "transition: all\|hero-drift\|@keyframes pulse\|backdrop-filter\|#2a1838" presbyterian-web/app/globals.css
(no output, exit code 1)

$ grep -rn "en-US" presbyterian-web/app presbyterian-web/components presbyterian-web/Utilities
(no output, exit code 1)

$ grep -rn '\*[A-Za-z]' presbyterian-web/Utilities/pageSchema.json
(no output, exit code 1)

$ grep -rn "Projects & Events\|Find a Branch\|Lead Pastor" presbyterian-web/app presbyterian-web/components presbyterian-web/Utilities
(no output, exit code 1)

$ cmp presbyterian-web/Utilities/pageSchema.json backend/church_erp/content/page_schema.json
(no output, exit code 0)
```

3. Browser check (phone 390px and desktop 1440px): **NOT RUN** — no live backend/website browser session was executed in this environment. Left unverified for Claude / the owner to check.

## Always-run checks

From `presbyterian-web/`:
```text
$ npm test
1..351
# tests 351
# suites 0
# pass 351
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 7287.383709

$ npm run lint
✖ 29 problems (0 errors, 29 warnings)

$ npm run build
✓ Compiled successfully in 38.5s
✓ Generating static pages using 1 worker (33/33) in 901ms
```

From `backend/`:
```text
$ /home/antigravity/.venvs/upcz-backend/bin/python manage.py test --settings=church_erp.settings.test
----------------------------------------------------------------------
Ran 931 tests in 92.100s

OK
Destroying test database for alias 'default'...

$ /home/antigravity/.venvs/upcz-backend/bin/python manage.py makemigrations --check --dry-run --settings=church_erp.settings.test
No changes detected
```

## Deviations
- Added `presbyterian-web/components/UniversalComponents/safe-image.js`: `app/[branch]/page.js` is a Next.js Server Component and cannot attach an `onError` handler directly to `<img>`; wrapping event/project `<img>` elements in a tiny `"use client"` component implements Part E3's requirement that every event and project `<img>` hides itself on error.
- Updated existing pre-T13 test fixtures whose assertions conflicted directly with T13 decisions:
  - `presbyterian-web/tests/branchNav.test.mjs` (explicitly anticipated by T13 Part B4: `"Events and projects"`, `"Find a branch"`).
  - `presbyterian-web/tests/heroSlides.test.mjs`, `tests/myBranch.test.mjs`, `tests/noEmDashes.test.mjs`, `tests/pageContent.test.mjs`, `tests/palette.test.mjs`, `tests/polish.test.mjs`, `tests/projectItems.test.mjs` (updated expectations for removed `*_label`/`offline_*` schema keys, removed floating `MyBranchPrompt`, flat `--navy` / no `--em`, en-GB 24-hour date format, and `dates.mjs` replacing `DateFormatter.js`).
  - `backend/church_erp/content/tests/test_page_content.py` (existing fixtures used removed `banner_label` / `verse_label`; switched those fixtures to valid remaining keys while adding the dedicated test for removed keys).
- Ran backend tests with a Python virtualenv created outside the repo (`/home/antigravity/.venvs/upcz-backend`) because system Python did not have Django installed.

## Things I could not verify
- Acceptance check 3: viewing the rendered website in a live browser at 390px (phone) and 1440px (desktop) to visually confirm Newsreader headings with no coloured words or eyebrows, the branch no-photo hero service-time fact card, nothing floating over content, and the sermons page leading with the newest sermon.

## Review and merge (master)

Merged `task/T13` (`0527aac`) into `claude/phase-5-dashboard-gxzpfx`.

**Re-run here:**
- Website: 351 tests pass, and lint has 29 warnings, all existing kinds (`no-img-element` and `no-location-assign`). The production build compiles.
- Backend: tests pass and `makemigrations --check` reports no changes. The two schemas are identical.
- The edited existing tests change their expectations to the new design; none were weakened.

**Browser check 3 was run here with Playwright,** at 1440 and 390 wide against a local backend:
- **Headings and fonts:** on all nine public pages, headings are Newsreader and body text is Libre Franklin. Both fonts load, and Playfair, Cormorant and Inter are gone.
- **Labels:** no coloured italic words, and no uppercase text in any page's main content.
- **Nothing floats over content.** The only sticky items are the desktop sidebars, which are part of the layout.
- **Hero:**
  - with no photo (Kanyama), it shows "Sunday service, Every Sunday / 08:30 / Kanyama Road, Lusaka / Get directions" on both sizes, with the Maps link built from the address;
  - with a photo (Chilanga), there is no card.
- **Sermons** leads with the newest sermon, followed by "Earlier sermons".
- **Events** are dated rows that read "Thursday 17 December, 09:00 to 11:00, Vestry".
- **Dashboard:** Libre Franklin throughout, Newsreader page titles, and the sidebar groups read "Workspace / Content / People / Site" without uppercase.

**Fixes made in review:**
1. **A broken event photo still showed as a broken-image box** (Harvest thanksgiving, past events). The pages are rendered on the server, so an image can fail before React attaches `onError`, and that error is never seen.
   - New `Utilities/useImageFailed.js`. Its ref callback also hides an image that has already finished loading with nothing to show (`complete && naturalWidth === 0`).
   - Used by `SafeImage`, and by `ProjectMedia` and `EventThumb` in `item-board.js`.
   - Checked: the row now shows no thumbnail.
2. **The contact form still used title case** (decision 4). It now reads "Full name", "Phone number", "Email address" and "Send message", with "Sending" instead of "Submitting...".

**Noted, not changed:** the About page shows "Rev. Rev Mwale" because the page has always added "Rev." in front of the stored name and my test data already includes it. Staff should enter names without the title.
