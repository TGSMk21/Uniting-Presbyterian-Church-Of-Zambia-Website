# T13: UI review, Tier 2, website and dashboard (stop it looking generic)

**Requested by:** the owner, 2026-12-11 · **Area:** website + dashboard (+ one small backend change) · **Branch:** `task/T13` · **Depends on:** T12 (merged). It can run at the same time as T14 (the app), because they share no files.

## Background (read first)

Tier 2 of the three-reviewer UI review in `docs/ui-review/README.md`. Each item here was kept by at least 2 of 3 votes. The original proposals are in `docs/ui-review/proposals-*.md`, but **where they differ from this file, this file wins.** The differences are deliberate: they settle disagreements between the reviewers, and the owner's rules.

Ballot items covered: U-3, U-4, U-5, U-6, U-8, U-9, U-10, U-11, U-12, U-13, U-17, U-18, U-19, U-20, U-22 and U-23, in their website and dashboard parts. The app parts are in T14.

The goal is to stop the website looking like a template or an AI-made page, and to make it look like the same church as the app. The app already looks right: Newsreader and Libre Franklin, flat navy and red, plain sentence-case wording.

## Decisions (don't change them)

1. **Two typefaces, the app's:**
   - Newsreader for headings and Scripture;
   - Libre Franklin for everything else.
   - Playfair Display, Cormorant Garamond and Inter are removed from the site entirely.
2. **Headings:**
   - **No coloured italic words.** A heading is one style, in one colour.
   - **Italic only for Scripture**, and for any emphasis staff type themselves. Staff emphasis is italic in the heading's own colour, never a second colour.
3. **No eyebrows.** Remove the small tracked-capital labels above headings, the red dash before them, and the pills in page banners. The heading alone names the section.
4. **Sentence case** for every heading, button, label and link. Write "and", not "&", in labels.
5. **The word is "branch"** (as in T12). Default copy states **no facts we don't have**: no invented service times, ages or meeting days.
6. **Flat colour.**
   - Remove the purple and red gradients and glows.
   - Remove the grain overlay, the giant quote mark and the slow hero zoom (`hero-drift`).
   - Keep red for small accents only: the active-link underline, "Live now", errors and destructive buttons.
7. **Dates are en-GB, 24-hour, in Lusaka time:**
   - "Thursday 17 December", with the year added only when it isn't this year;
   - "17 Dec";
   - "09:00";
   - ranges as "09:00 to 11:00".
   - No AM/PM, no month-first dates, no dashes in ranges.
8. **New packages:** exactly these two, the versions the app already uses:
   ```bash
   npm install --save-exact @fontsource-variable/newsreader@5.3.0 @fontsource-variable/libre-franklin@5.3.1
   ```
   Remove `@fontsource-variable/inter`, `@fontsource-variable/playfair-display` and `@fontsource/cormorant-garamond` from `package.json` once nothing uses them.
9. **Owners' saved wording is untouched.** These changes apply to defaults only. A branch that saved its own heading keeps it, but any `*word*` markers in it now render as plain italic, per decision 2.

## Part A: typefaces

- **`app/fonts.js`:** load Newsreader and Libre Franklin with `next/font/local`, latin subset only, from the packages above.
  - **Newsreader:** the `opsz` roman and italic files, exposed as `variable: "--font-serif"`.
  - **Libre Franklin:** the `wght` roman file (add italic only if something uses it), exposed as `variable: "--font-sans"`.
  - Delete the Inter, Playfair and Cormorant exports.
- **`app/layout.js`:**
  - put both variables on `<html>`;
  - use `font-family: var(--font-sans)` for the body (in CSS);
  - set `lang="en-GB"`.
- **`app/globals.css`:**
  - headings (`h1` to `h3` and every heading class) use `var(--font-serif), Georgia, serif`, weight 500, with `font-optical-sizing: auto`;
  - display sizes (`h1`, hero titles) get `letter-spacing: -0.015em`;
  - Scripture (`.daily-verse-text`, `.year-theme-desc`, verse references in quotes) uses Newsreader italic 400;
  - body text is 17px (`1.0625rem`) on the public site.
- **Inline styles:** remove every inline `style={{ fontFamily: "var(--font-playfair)" }}` and `var(--font-cormorant)` from `app/**` and `components/**`; the classes carry the font now. Run `grep -rn "font-playfair\|font-cormorant" app components`: it must find nothing.
- **Dashboard (`app/dashboard/dashboard.css`):**
  - Libre Franklin is the one family for all text;
  - Newsreader 500 only for the page title (`h1` / `.dash-heading` or equivalent) and the "UPCZ Staff" wordmark.
- **Test:** extend `tests/fontFamilies.test.mjs` so it also fails on `font-playfair`, `font-cormorant`, `Playfair`, `Cormorant` or `Inter` anywhere in `app/` or `components/`.

## Part B: headings, labels and default wording

1. **Both copies of the page schema.** `presbyterian-web/Utilities/pageSchema.json` and `backend/church_erp/content/page_schema.json` must stay byte-identical.
   - **Remove every `*_label` field:**
     - National home: `welcome_label`, `fellowships_label`, `events_label`, `closing_label`.
     - National find-a-branch and contact: `banner_label`.
     - Branch home: `announcements_label`, `devotion_label`, `schedule_label`, `glimpse_label`, `contact_label`, and `verse_label` (see Part E).
     - Branch about: `banner_label`, `minister_label`, `find_label`.
     - Branch sermons: `banner_label`, `archive_label`.
     - Branch projects: `banner_label`, `projects_label`, `activities_label`, `past_label`.
     - Also remove `offline_title`, `offline_text` and `offline_button` (Part E).
   - **Replace these defaults exactly:**

| Field | New default |
|---|---|
| national/home `hero_title` | `One church, many branches across Zambia` |
| national/home `hero_text` | `Find the branch nearest you, with its Sunday service times and address.` |
| national/home `hero_button` | `Find a branch` |
| national/home `welcome_text` | `The Uniting Presbyterian Church in Zambia is a Reformed church with branches across the country. Visitors are welcome at every one of them.` |
| national/home `fellowships_title` | `Fellowships` |
| national/home `youth_text` | `Worship, Bible study and service for young people in every branch.` |
| national/home `children_text` | `Sunday school and Bible lessons for children.` |
| national/home `men_text` | `Prayer, Bible study and service for the men of the church.` |
| national/home `women_text` | `Prayer, Bible study and service for the women of the church.` |
| national/home `events_title` | `Events across the church` |
| national/home `events_text` | `Conferences, assemblies and celebrations from every branch.` |
| national/home `closing_title` | `Visit a branch this Sunday` |
| national/home `closing_text` | `Each branch's page has its service times and address.` |
| national/home `closing_button` | `Find a branch` |
| national/find-a-branch `banner_title` | `Find a branch` |
| national/contact `banner_title` | `Contact the national office` |
| national/contact `banner_text` | `Send a question or a prayer request. The office replies by email.` |
| national/contact `form_text` | `Send a question or a prayer request. The office replies by email.` |
| national/contact `footer_text` | `Uniting Presbyterian Church in Zambia.` |
| branch/home `tagline` | `{branch}` |
| branch/home `welcome_text` | `Everyone is welcome at {branch}.` |
| branch/home `schedule_button` | `Sunday service times` |
| branch/home `announcements_title` | `Announcements` |
| branch/home `devotion_title` | `Today's message` |
| branch/home `schedule_title` | `Service times` |
| branch/home `glimpse_title` | `Events and projects` |
| branch/home `glimpse_button` | `All events and projects` |
| branch/home `contact_title` | `Contact {branch}` |
| branch/home `contact_text` | `Send a question or a prayer request.` |
| branch/home `footer_text` | `A branch of the Uniting Presbyterian Church in Zambia.` |
| branch/about `banner_title` | `About {branch}` |
| branch/about `banner_text` | `` (empty) |
| branch/about `mission_title` | `Our mission` |
| branch/about `vision_title` | `Our vision` |
| branch/about `vision_text` | `` (empty) |
| branch/about `vision_list` | `` (empty) |
| branch/about `minister_title` | `Our minister` |
| branch/about `minister_role` | `Minister` |
| branch/about `find_title` | `Find us` |
| branch/sermons `banner_title` | `Sermons` |
| branch/sermons `banner_text` | `Sermons preached at {branch}, newest first.` |
| branch/sermons `archive_title` | `Earlier sermons` |
| branch/projects `banner_title` | `Events and projects` |
| branch/projects `banner_text` | `` (empty) |
| branch/projects `projects_title` | `Projects` |
| branch/projects `activities_title` | `Coming up` |
| branch/projects `past_title` | `Past events` |

   - **The fellowship titles:** "Youth fellowship", "Children's fellowship", "Men's fellowship" and "Women's fellowship", in sentence case.
   - **Leave every other default as it is:** the verses, the empty messages, and the contact details.
   - **Empty defaults:** an empty default means the block it belongs to is **not rendered**. A vision with no text and no list shows no vision heading; a banner with no text shows the title alone.
2. **Saved content with removed keys.** `backend/church_erp/content/page_content.py`, `current_fields`: drop stored keys that aren't in the page's current specs. Without this, an editor form re-submits a removed `*_label` and the save fails with "This can't be edited."
   - Test in `backend/church_erp/content/tests/test_page_content.py`: a row holding `banner_label` loads without it and saves without error.
3. **Rendering:**
   - Delete the markup that rendered the removed labels: `.section-label`, `.nat-eyebrow`, `.page-banner-label` and the pills.
   - Heading `em` gets `font-style: italic; color: inherit;` everywhere. Delete the `--em` colour.
4. **Hard-coded strings in sentence case:**
   - "Find a Branch" becomes "Find a branch", and "Projects & Events" becomes "Events and projects" (nav and footer);
   - "Email Us" becomes "Email us";
   - "Back to Sermons", "More Sermons" and "About This Sermon" become "Back to sermons", "More sermons" and "About this sermon".
   - `grep -rn "Projects & Events\|Find a Branch" app components Utilities` must find nothing. Branch nav test fixtures may need updating; say so in the report.

## Part C: hero, header and "Which branch" prompt

1. **Hero** (`components/UniversalComponents/hero-carousel.js`, `.hero*` in `globals.css`):
   - **Height:** `min-height: min(72vh, 40rem)` on desktop. On phones (≤ 700px), height is `auto` with 3rem bottom padding, so it ends where its content ends.
   - **Background:** remove the radial red glow and the `#2a1838` purple stop; flat `var(--navy)` only. Remove `hero-drift`.
   - **No photo, branch home:** show a fact card in the right column (desktop) or under the text (phone). It uses the same navy, a 1px `rgba(255,255,255,.18)` border, and no shadow. It shows:
     - the branch's first service time (`service_times[0]`), shown as its `title` and `day`, then its start time, for example "Sunday service, Every Sunday" and "09:00";
     - its address;
     - a "Get directions" link to Google Maps: by `latitude`/`longitude` when `location_confirmed` is true, otherwise by the address.
     - If the branch has neither service times nor an address, show no card.
   - **No photo, national home:** no card. The text block sits at a comfortable reading width, and the hero ends with it.
   - **Carousel (U-23):**
     - first slide on load: title and text fade from `opacity 0, translateY(8px)` to rest over 360 ms, ease-out, 60 ms apart, **no blur**;
     - later slide changes: a 400 ms cross-fade of the whole slide, with no text re-entrance;
     - photo dialog: drop the `filter: blur`, keep opacity plus 8px over 220 ms;
     - under `prefers-reduced-motion`, no movement at all.
2. **Header (U-9)** (`.nav`, `.nav-links` in `globals.css`, `nav-client.js`):
   - **Bar:** opaque `background: var(--cream)` (and the dark-theme equivalent), no `backdrop-filter`, `border-bottom: 1px solid var(--line)`.
   - **Links:** remove the pill container. Links are plain 15px Libre Franklin 500 in `--text-soft`.
   - **Active link:** in `--heading`, with a 2px `--red` underline 6px below the text.
   - **Branch title:** the "CHURCH" caps line under the branch name goes. The branch name alone is in Newsreader 18px.
3. **"Which branch are you from?" (U-6)** (`components/UniversalComponents/my-branch.js` and its CSS):
   - **Remove the floating prompt card** everywhere. Nothing may be positioned over page content.
   - **National home only:** an inline row in normal flow directly under the hero reads "Your branch:", then the branch select, then an "Open" button. Once one is chosen it becomes "Your branch: Chilanga. Change".
   - **Branch pages:** only the existing strip above the footer stays, worded "Make {branch} my branch". When it is already their branch: "{branch} is your branch. Change".
   - Contact, Privacy and the 404 show neither.

## Part D: flat colour and quiet motion (U-10, U-18, U-20, U-22)

- **Remove:**
  - every `radial-gradient` and `linear-gradient` used as a glow or tint on the public site;
  - the purple stops (`#2a1838` and similar);
  - `body::after` (the grain), `.daily-verse::before` (the quote mark) and `@keyframes hero-drift`.
- **Live indicator:** `.live-dot` becomes a static 8px red dot. Delete `@keyframes pulse`.
- **Transitions:** replace every `transition: all` in `globals.css` with the named properties.
- **Hover:** only inside `@media (hover: hover)`.
  - **Linked cards:** `translateY(-2px)` plus a border-colour change, 180 ms `cubic-bezier(0.22, 1, 0.36, 1)`.
  - **Card photos:** `scale(1.03)` over 300 ms.
  - **Buttons:** colour change only.
  - **Cards that aren't links, footer links and drawer links:** no lift and no slide; colour or underline only.
  - Under `prefers-reduced-motion`, no transforms.
- **Test:** `tests/noGenericStyles.test.mjs` reads `app/globals.css` and fails on any of `transition: all`, `@keyframes pulse`, `hero-drift`, `backdrop-filter` or `#2a1838`.

## Part E: page layouts (U-13, U-17, U-19, verse)

1. **Sermons (U-17)** (`app/[branch]/sermons/page.js`):
   - **Not live:** the newest sermon is shown as a feature (thumbnail, title, date, preacher, "Watch" button) in the slot the offline card used. "Earlier sermons" lists the rest, starting from the second.
   - **Live:** "Live now", with the static dot and a "Watch live" button, on flat navy.
   - The offline card is gone.
2. **About (U-19)** (`app/[branch]/about/page.js`): one text column, `max-width: 62ch`, on the page ground.
   - **Mission and vision:** "Our mission" then its paragraph at 19px Newsreader; "Our vision" then its paragraph and its list as plain lines separated by hairlines, with no bullets.
   - **Minister:** a square 240px photo beside the name and role.
   - No cards, no shadows and no glow blob.
3. **Events as dated rows (U-13)** (`components/ProjectsComponents/item-board.js` for activities, and the branch home "Events and projects" glimpse):
   - **Row layout:**
     - a 56px date stamp: the day in Newsreader 24px, the month 12px 600 in `--red`;
     - the title, 18px 600;
     - a meta line, 15px `--text-soft`, written "Thursday 17 December, 09:00 to 11:00, Vestry";
     - a hairline between rows, and the whole row is one link or button.
   - **Photo:** only when one exists, as a 4:3 thumbnail at the row's right (96px phone, 160px desktop).
   - **No placeholder panels.** Every event and project `<img>` gets an `onError` that hides it.
   - **Projects** keep their cards, but a project without a photo has no empty picture area.
4. **Today's verse:** remove `verse_label`, together with the label line it rendered. The verse text, in Newsreader italic, and its reference are enough.

## Part F: one date format (U-12)

- Replace `Utilities/DateFormatter.js` with `Utilities/dates.mjs`, built on `Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lusaka" })`. It exports:
  - `longDate(d)` → "Thursday 17 December", plus the year when it isn't this year;
  - `shortDate(d)` → "17 Dec";
  - `time(t)` → "09:00";
  - `timeRange(start, end)` → "09:00 to 11:00", or just the start time when there is no end.
- Use it everywhere the public site, the dashboard or `send-email.js` formats a date or time. `grep -rn "en-US" app components Utilities` must find nothing.
- `tests/dates.test.mjs` covers each function, including the year rule and a missing end time.

## Part G: dashboard labels (U-11, dashboard part)

Sidebar group labels and card-group labels in `dashboard.css` ("WORKSPACE", "CONTENT", "ON YOUR WEBSITE" and so on) change to:
- sentence case, typed that way in the source, not with `text-transform`;
- Libre Franklin 600, 13px, `letter-spacing: 0`, colour `--d-text-2`.

## Acceptance checks

1. **Always-run checks** for `presbyterian-web/`. Plus, because `backend/` changes:
   ```bash
   python manage.py test --settings=church_erp.settings.test
   ```
   and `makemigrations --check`.
2. **Greps** (paste each output; each must find nothing):
   ```bash
   grep -rn "font-playfair\|font-cormorant\|Playfair\|Cormorant" presbyterian-web/app presbyterian-web/components
   grep -rn "transition: all\|hero-drift\|@keyframes pulse\|backdrop-filter\|#2a1838" presbyterian-web/app/globals.css
   grep -rn "en-US" presbyterian-web/app presbyterian-web/components presbyterian-web/Utilities
   grep -rn '\*[A-Za-z]' presbyterian-web/Utilities/pageSchema.json
   grep -rn "Projects & Events\|Find a Branch\|Lead Pastor" presbyterian-web/app presbyterian-web/components presbyterian-web/Utilities
   cmp presbyterian-web/Utilities/pageSchema.json backend/church_erp/content/page_schema.json
   ```
3. **In a browser, if you can** (phone 390 wide and desktop 1440):
   - the national home and a branch home show Newsreader headings with no coloured words and no eyebrows;
   - a branch hero without a photo shows the service-time card;
   - nothing floats over content;
   - the sermons page leads with the newest sermon.
   - If you can't run a browser, say so; Claude will check.

## Out of scope

- The app (T14).
- Tier 3 dashboard workflows.
- Tier 4 polish: Find-a-branch search placement, theme switch label, contact form feedback, project bar animation.
- New photos.
- Any change to the crest image.
