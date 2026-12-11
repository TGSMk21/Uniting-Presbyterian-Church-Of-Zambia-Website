# T16: UI review, Tier 3, part 2: branch hub, Hymns admin, Church structure

**Requested by:** the owner, 2026-12-11 · **Area:** dashboard (`presbyterian-web/`) · **Branch:** `task/T16` · **Depends on:** T15 merged. Use T15's `PageHeader`, `FormPage`, `EmptyState`, status chip and auto-submit filters; don't make new versions of them.

## Background (read first)

This is the second half of Tier 3 in `docs/ui-review/README.md`: three pages that need rebuilding rather than adjusting. Each was kept by 3 of 3 votes. The proposals are in `docs/ui-review/proposals-*.md` (C-5, A-18, C-2 and C-14). **Where they differ from this file, this file wins.**

Ballot items: U-34, U-29 and U-35.

## Decisions (don't change them)

1. **The owner's wording rules apply** (see T15): plain English, sentence case, no em or en dashes, no exclamation marks, "branch".
2. **Old addresses keep working.** Every URL that exists today still opens the right page, or redirects there (use Next's `redirect`, not a client redirect). Staff have bookmarks.
3. **No backend change** is expected. If you find one is needed, stop and describe it in the report instead of making it.
4. **No new packages.**

## Part A: one branch hub (U-34)

1. **The hub.** New page `app/dashboard/(staff)/content/[branch]/page.js` is the single place for everything about one branch's website.
   - `PageHeader`: title is the branch name, lede is "Everything on Chilanga's website, and its daily messages."
   - **Sections, each a list of rows (not a card grid):**
     - **"On your website":** Announcements, Sermons, Events, Projects, Ministers, Service times, Contact details and map, Page wording;
     - **"Daily messages":** Daily messages, Written sermons;
     - **"Private to your branch":** Media library.
   - **Each row has:**
     - the name;
     - one plain line saying what it is;
     - a status chip where data exists, using the counts from `/staff-overview/` you already have: "2 showing", "No message for tomorrow" (warning), "3 to check" (warning). No chip where there is no count; don't add API calls per row.
   - **Remove jargon** from the descriptions: no "AI draft settings" and no "Find a branch pin". For Contact details and map, write "Phone, email, address and where the branch is on the map".
2. **Page wording** joins the hub. The row "Page wording" opens a short list of that branch's pages (Home, About, Sermons, and so on, from `pageSchema.json`), each linking to the existing editor at `/dashboard/pages/[scope]/[page]`.
3. **Branch switcher.** People who can edit more than one branch (superusers) see a select under the header, "Branch", listing every branch. Changing it goes to that branch's hub, using T15's auto-submit rules. Branch staff with one branch don't see it.
4. **`/dashboard/content`.**
   - **For one-branch staff:** redirect to their hub.
   - **For superusers:** a compact table of branches with three columns:
     - name;
     - tomorrow's message ("Published" or "Missing" as a chip);
     - things to check.
   - Each row links to the hub. Remove the repeated card grid per branch.
5. **`/dashboard/pages`.**
   - **One-branch staff:** redirect to their hub's page-wording list.
   - **Superusers:** keep it as the place for the **national** site's wording only. Branch wording is reached from each hub.
6. **Sidebar (`Utilities/dashboardNav.mjs`).**
   - **Branch staff with content access:**
     - one item "Your branch" pointing at their hub;
     - keep "Daily messages" as a direct shortcut;
     - remove "Branch content", "Announcements", "Written sermons", "Media library" and "Pages" as separate items (they live in the hub).
   - **Superusers:**
     - "Branch websites" (`/dashboard/content`);
     - "National site" (`/dashboard/pages`);
     - "Branches" (the existing branch admin) stays in Site.
   - The active-link logic must mark "Your branch" or "Branch websites" as current on every page under `/dashboard/content/…`.
   - Update `tests/` for `navGroups` to the new items. Check that no test is weakened, only changed to the new design.
7. **Back links.** Every page under a branch section (lists, new, edit, details, media, page editor) uses `PageHeader`, with `back` pointing to the hub ("Back to Chilanga") or to its list ("Back to sermons").

## Part B: the Hymns admin in the dashboard's own patterns (U-29)

Files: `app/dashboard/(staff)/hymns/` (`page.js`, `hymns-admin.js`, `hymns-actions.js`).

1. **The list.**
   - **Collection tabs:** the standard `.dash-tabs` with counts: "All 32", "Tumbuka 0", "Chewa 0", "English 32".
   - **Search:** a bordered search input on its own row, using T15's auto-submit (500 ms).
   - **Rows** are compact, about 56px, like Pages:
     - the number in tabular figures in a 3rem column;
     - the title in body weight;
     - a muted line: "English hymns · 2 verses and chorus".
   - The whole row links to `/dashboard/hymns/[id]`.
   - Show 50 rows per page with the standard pager.
   - Row text never uses a dash: "English hymns 1: Sample hymn" where a single line is needed.
2. **Edit and new as pages.**
   - **Routes:** `/dashboard/hymns/new` and `/dashboard/hymns/[id]`, with `PageHeader` (back: "Back to hymns") and `FormPage` with the sticky save bar.
   - **Fields:** collection, number, title, verses, chorus (optional), notes (optional).
   - **Verses** are one textarea, with a blank line between verses. That matches what staff paste from a hymnbook.
3. **Delete,** only on the edit page:
   - a secondary danger button;
   - through `useConfirm` / `confirm-dialog.js`, worded: "Delete hymn 1, Sample hymn? Members' phones lose it at their next update."
   - Remove `window.confirm`.
4. **Import as text, not JSON.**
   - "Add many hymns" opens a page, `/dashboard/hymns/import`. It has a collection select and one large textarea, with help text showing the format:
     ```
     1 Amazing grace
     Amazing grace, how sweet the sound
     That saved a wretch like me

     Chorus: ...

     2 Next hymn title
     ...
     ```
   - **Format:**
     - a line starting with a number then a title starts a hymn;
     - blank lines separate verses;
     - a verse starting "Chorus:" is the chorus;
     - text before the first numbered line is an error.
   - **Parse in a pure function** in `Utilities/hymnText.mjs`, with tests: normal, chorus, Windows line endings, a missing title, a duplicate number in the paste, and leading text.
   - **"Check" shows a preview table** before anything is saved: number, title, verses, chorus yes or no, and "New" or "Replaces hymn 12" (from the existing list). Errors appear by line number.
   - **"Add these hymns"** sends the parsed result to the existing import endpoint, then shows "30 hymns added, 2 replaced".
   - Remove the JSON paste box.

## Part C: Church structure as one table (U-35)

Files: `app/dashboard/(staff)/structure/page.js`, `components/WorkspaceComponents/office-list.js` and `add-presbytery.js`.

1. **The unplaced-branches notice moves to the top**, when any branches aren't in a presbytery: "Not in a presbytery yet: Chilanga, Kanyama."
   - For superusers, each name has a select to place it right there, using the same server call the Branches page uses.
   - If that call can't be reused without a backend change, link each name to its Branches edit page instead, and say so in the report.
2. **One table, full width of the main column.**
   - **Rows:** the synod first, then each presbytery A to Z.
   - **Columns:** Moderator, Clerk, Treasurer, Branches (the branch names, comma separated, or "None yet").
   - **An empty office:** "Not appointed" in the muted colour, with an inline "Appoint" text button for people who may appoint.
   - **A filled office:** the person's name, with "Change" for people who may appoint.
   - Appointing opens the same picker as now, in a dialog rather than a card.
3. **"Add a presbytery"** is a small form under the table (superusers only).
4. **Phones:** each row restacks as a labelled block ("Moderator: Rev Mwale"). No horizontal page scroll at 390 wide.

## Acceptance checks

1. **Always-run checks** for `presbyterian-web/`.
2. **Greps** (paste each output; each must find nothing):
   ```bash
   grep -rn "window.confirm" presbyterian-web/app presbyterian-web/components
   grep -rn "–\|—" presbyterian-web/app/dashboard presbyterian-web/components/DashboardComponents presbyterian-web/components/WorkspaceComponents presbyterian-web/Utilities/dashboardNav.mjs presbyterian-web/Utilities/hymnText.mjs
   grep -rn "JSON.parse" presbyterian-web/app/dashboard/\(staff\)/hymns
   grep -rn "Branch content\|AI draft settings\|Find a branch pin" presbyterian-web/app/dashboard presbyterian-web/Utilities presbyterian-web/components
   ```
3. **Old addresses:** list every dashboard URL that changed or redirects, and what each now does.
4. **In a browser, if you can** (desktop 1440 and phone 390, signed in as a superuser and as a branch content editor):
   - the sidebar shows "Your branch" for the editor and "Branch websites" plus "National site" for the superuser;
   - the hub shows chips;
   - a pasted two-hymn text previews correctly;
   - Church structure is one table with no horizontal scroll on a phone.
   - If you can't run a browser, say so; Claude will check.

## Out of scope

- New API endpoints or fields.
- The website and the app.
- Tier 4 polish.
- Offering and tithe (in `FEATURES.md`, not designed yet).
