# T15: UI review, Tier 3, part 1: dashboard foundations and quick wins

**Requested by:** the owner, 2026-12-11 · **Area:** dashboard (`presbyterian-web/`) + a small backend change · **Branch:** `task/T15` · **Depends on:** T13 and T14 (merged). T16 builds on what this task adds, so it starts after T15 is merged.

## Background (read first)

This is Tier 3 of the three-reviewer UI review in `docs/ui-review/README.md`: making the staff dashboard easier to work in. Each item here was kept by at least 2 of 3 votes. The full proposals are in `docs/ui-review/proposals-*.md`. **Where they differ from this file, this file wins.**

Tier 3 is split in two:
- **T15 (this task):** the shared parts (page header, form shell, empty state, status chip, loading) and the quick wins that use them.
- **T16:** three larger rebuilds that reuse those parts: the branch hub, the Hymns admin and Church structure.

Ballot items in T15: U-44, U-31, U-37, U-32, U-36, U-40, U-30, U-38, U-39, U-41, U-42 and U-45.

The people using the dashboard are ministers, church secretaries and volunteers. Many are on phones with slow, costly data. Every change should make the next step obvious and the words plain.

## Decisions (don't change them)

1. **The owner's wording rules apply to everything you write:**
   - plain English;
   - sentence case;
   - no em dashes or en dashes (write "to" or a comma);
   - no exclamation marks;
   - "branch", never "congregation";
   - "Uniting Presbyterian Church in Zambia" with a lowercase "in".
2. **Status is always a word, never only a colour.** Coloured dots that carry meaning are removed.
3. **One filled (primary) button per view.** Everything else is secondary (outlined) or quiet (text).
4. **One optional marker:** "(optional)", in the label, in the muted colour.
5. **Filters apply themselves, with these guards** (a reviewer's condition, required):
   - a select submits on `change` only, never on keyboard arrow movement inside the select;
   - a text search submits after 500 ms without typing, or on Enter, never on every keystroke;
   - a `<noscript>` submit button stays for people without JavaScript;
   - the filter state stays in the URL, as now.
6. **No new packages.**
7. **Staff accounts have no phone number,** so the add-someone form doesn't ask for one (the proposal's phone field is dropped).

## Part A: shared parts (U-37, U-32, U-40)

Put new components in `components/DashboardComponents/`, styles in `app/dashboard/dashboard.css`.

1. **`page-header.js`, `PageHeader`.** Props: `back` (`{ href, label }`, optional), `context` (a quiet line, such as the branch name, optional), `title`, `lede` (one sentence, optional), `actions` (optional).
   - The back link has an arrow icon and the words "Back to …" (for example "Back to sermons"). It replaces the current "← All sermons" crumbs and the grey "Meetings" crumb.
   - The title is the page's only `h1`, in the existing `.dash-heading` style.
   - Actions sit to the right on desktop and below the lede on phones.
2. **`form-page.js`, `FormPage`.** One width, `max-width: 44rem`, left-aligned with the page header. No outer white panel. Fieldsets are separated by a hairline.
3. **Sticky save bar (U-32).**
   - It spans the main column's full width, on an opaque `--d-surface` ground, with a top hairline.
   - Its buttons line up with the form's left edge.
   - The form gets `padding-bottom: calc(var(--savebar-h, 4.5rem) + 1rem)`, so the last field (for example "Hide this sermon from the website") and the map on Contact details never sit under the bar.
4. **Use `PageHeader` and `FormPage` on every `new` and `[id]` page under `app/dashboard/(staff)/`:**
   - meetings, documents, staff, requests;
   - branch content sections, details;
   - branches, deliverables, checklists.
   - List pages use `PageHeader` too.
   - Run `grep -rn "dash-page-head" app/dashboard`. Anything left must be a deliberate exception, listed in your report.
5. **`empty-state.js`, `EmptyState` (U-40).** Left-aligned, no dashed box. Props:
   - `title` (what belongs here, one line);
   - `children` (optional one sentence);
   - `action` (one link or button that fills the list).
   - Use it on:
     - Documents: "Add a document";
     - a meeting's documents panel: "Share a document with this meeting";
     - Media library: "Upload the first file";
     - Ministers: "Add a minister";
     - every branch content list: "Add the first …";
     - Deliverables, Meetings, Staff, Requests and History (no action where none makes sense).
   - **Hide filters and search while a list is empty and no filter is set.**
   - **Notifications:** one line, "You're up to date.", and no second empty box.
   - **Media library:** the list (or empty state) comes first. Uploading is a button, "Upload a file", that opens the upload form.
6. **Status chip.** One component, `status-chip.js`, using the existing `.dash-badge` classes, with tones `danger`, `warning`, `neutral` and `info`. The text is always visible.

## Part B: the Overview leads with today's work (U-44, U-31)

File: `app/dashboard/(staff)/page.js`, plus `Utilities/overview.mjs` and `Utilities/deliverables.mjs`.

1. **"Needs your attention" rows:** remove `.dash-attention-dot`. Each row is:
   - the sentence;
   - a status chip at the end of the line;
   - the chevron.
2. **Chip words.** Each item from `attentionItems` and `workspaceAttention` carries `chip: { text, tone }`:

   | Item | Chip |
   |---|---|
   | overdue deliverable | "Overdue" (danger) |
   | handed in for you to check | "To check" (warning) |
   | invitation to answer | "Reply needed" (warning) |
   | access requests waiting | "Waiting" (warning) |
   | AI drafts | "To check" (warning) |
   | deliverable due later | "Due Mon 14 Dec" (neutral; the short date from the due date) |
   | upcoming meeting | "Next meeting" (info) |
   | new document | "New" (info) |
   | no message for tomorrow | "Tomorrow" (neutral) |
   | sermons being read | "In progress" (neutral) |

3. **Groups,** each with a small `h3`, hidden when empty, in this order:
   - **"Overdue":** overdue deliverables;
   - **"Waiting on you":** to check, replies, access requests, AI drafts;
   - **"Coming up":** due later, meetings, new documents;
   - **"Website":** daily messages and sermons being read.
4. **"Your account" leaves the Overview.**
   - Move it to the change-password page and rename that page "Your account". Its sidebar or footer link label changes to match.
   - On the Overview, keep only a one-line notice when two-step login is off: "Two-step login is off. Turn it on", linking to its setup.
5. **"Recent changes"** shows for superusers only.
6. **Tests** in `tests/`: every attention item has a chip with text; the grouping order; no item has `tone` without `chip`.

## Part C: change history in words (U-30)

1. **Backend, `backend/church_erp/core/changes.py`:** add `name` to `StaffChangeSerializer`. It is the person's full name (`user.get_full_name()`), or their username when there's no name or the user is gone. Add a backend test.
2. **`Utilities/staffAdmin.mjs`, `ACTION_WORDS`:** cover every action the backend records. Today those are:
   - `added`, `changed`, `deleted`, `ended`, `approved`, `turned down`;
   - `create`, `update`, `delete`, `bulk_import`;
   - `password set`, plus the three already there.
   - Map `create` to "added", `update` to "changed", `delete` to "deleted" and `bulk_import` to "imported".
   - An unknown action falls back to "changed", never the raw code.
3. **Sentences:**
   - Start with the person's `name`; the username goes in the row's `title` attribute.
   - A bulk import reads "Grace Banda imported 30 hymns (30 new)", with ", 2 updated" added only when some were updated.
   - Page names in words: "the Chilanga home page", not "the page “home”". Use the page labels from `pageSchema.json` and the branch name.
4. **Collapse repeats.** Consecutive rows with the same person, action and target become one row: "… (3 times)", showing the latest time.
5. **History filter:** rename "Username" to "Person".
6. **Tests:**
   - a test that lists every action string used in a `record(` call in `backend/` (scan the `.py` files, skipping tests) and fails when one has no `ACTION_WORDS` entry;
   - a test for the sentences;
   - a test for collapsing repeats.

## Part D: buttons, filters, ordering, people, uploads

1. **One primary button (U-36).**
   - **Meeting page deliverables:** "Hand it in" is a secondary button, except on the single most urgent deliverable you owe (overdue first, then the earliest due), which is primary.
   - **Checklists:** one form, one sticky "Save checklists" bar. It shows only when something changed (reuse `unsaved-changes.js`). Remove the three separate "Save" buttons.
2. **Filters apply themselves (U-38)** on:
   - the branch content lists' Sort (now "Apply");
   - Staff, History and Media (now "Show").
   - Follow decision 5 exactly. Put the behaviour in one small client component, `auto-submit.js`, wrapping the existing GET form. Don't rewrite each page.
   - Sort labels lose their en dash: "Title, A to Z".
3. **Move up and down instead of "Order 0" (U-42),** for Ministers and Service times.
   - **Backend:** a `reorder` action on `StaffMinisterViewSet` and `StaffServiceTimeViewSet`: `POST …/reorder/` with `{"ids": [...]}`.
     - It is rejected with 400 unless the ids are exactly that branch's rows.
     - It sets `order` to 0, 1, 2… in one transaction.
     - It records `"reordered"` in the history (add it to `ACTION_WORDS` as "reordered").
     - Add tests.
   - **Dashboard:** remove the "Order on the page" field from both forms (new rows go last on the server, `max(order) + 1`). On the list, each row gets "Move up" and "Move down" icon buttons with visible-on-focus labels (`aria-label="Move Rev Mwale up"`). There is none on the first or last row.
   - The first minister's meta line starts "Shown first on the About page". The rest of the meta line is "Has a photo" or "No photo yet".
4. **Add someone: names first (U-41),** in `person-form.js`.
   - **Order:**
     - First name (required);
     - Last name (required);
     - Email (optional);
     - Branch;
     - Role;
     - Username.
   - **Username:**
     - It is prefilled from the names as the person types ("grace.banda", lower case, letters and dots only) until staff edit it themselves.
     - Help text: "What they'll sign in with. You can change it now, but not later."
     - It is hidden on the edit form, where it shows as read-only text.
   - **Role:** radio cards, not a select. Each has a label in sentence case and one line:
     - "Content editor": "Updates this branch's website: sermons, announcements, events and daily messages."
     - "Elder or office bearer": "Uses the shared workspace: meetings, deliverables and documents. No website access."
     - "Branch admin": "Everything a content editor does, and adds or removes this branch's people."
   - Update `STAFF_ROLES` labels to match. Check that no test depends on the old labels, and update any that do.
   - The server action must still validate as now. Make the backend first and last name required for new people only if they aren't already: check `staff_people.py` and report what you found.
5. **Staged upload progress (U-45)** in `media-upload.js`, `sermon-upload.js`, `image-field.js` and `item-photos.js`. Put the shared logic in one helper.
   - As soon as a file is picked, show its name and size under the input: "harvest.jpg, 3.2 MB".
   - The `role="status"` line reads, in order:
     - "Making the photo smaller" (images only, while resizing);
     - "Sending the file (2.1 MB). On a slow connection this can take a minute.";
     - after 20 seconds, "Still sending. Please keep this page open."
   - The file input and the submit button are disabled while busy.
6. **Loading feedback (U-39).**
   - Add `loading.js` to `app/dashboard/(staff)/`, `meetings/`, `content/[branch]/[section]/` and `history/`. It renders a skeleton in the shape of `PageHeader` plus three list rows, with no shimmer animation (a flat `--d-neutral-bg`).
   - In the sidebar (`dashboard-shell.js`), use Next's `useLinkStatus` (available in Next 16.4.5) inside each nav link. A pending link shows as current, with a small spinner that appears only after 300 ms. The spinner stops under `prefers-reduced-motion` and the link text says "Loading" to screen readers.

## Acceptance checks

1. **Always-run checks** for `presbyterian-web/` and `backend/` (`python manage.py test --settings=church_erp.settings.test` and `makemigrations --check`).
2. **Greps** (paste each output; each must find nothing):
   ```bash
   grep -rn "dash-attention-dot" presbyterian-web/app presbyterian-web/components
   grep -rn "window.confirm" presbyterian-web/app/dashboard presbyterian-web/components/DashboardComponents presbyterian-web/components/WorkspaceComponents
   grep -rn ">Apply<\|>Show<" presbyterian-web/app/dashboard
   grep -rn "Order on the page\|Order \${" presbyterian-web/Utilities presbyterian-web/app presbyterian-web/components
   grep -rn "–\|—" presbyterian-web/app/dashboard presbyterian-web/components/DashboardComponents presbyterian-web/components/WorkspaceComponents presbyterian-web/Utilities/staffAdmin.mjs presbyterian-web/Utilities/branchContent.mjs presbyterian-web/Utilities/overview.mjs presbyterian-web/Utilities/deliverables.mjs
   ```
   The Hymns admin's `window.confirm` and dashes belong to T16. If they are the only matches, say so, and leave them.
3. **In a browser, if you can** (desktop 1440 and phone 390, signed in):
   - the Overview shows chips with words and no dots;
   - the Add sermon form's last checkbox sits above the save bar;
   - changing a Sort select reloads the list with no button press;
   - Ministers can be moved up and down;
   - the add-someone username fills in from the name.
   - If you can't run a browser, say so; Claude will check.

## Out of scope

- The branch hub, the Hymns admin and Church structure (T16).
- The meeting organiser's own answer (U-33, done in T12).
- Website and app changes.
- Tier 4 polish.
