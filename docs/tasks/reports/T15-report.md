# T15 report

## What I changed

### Part A: shared parts (U-37, U-32, U-40)
- `presbyterian-web/components/DashboardComponents/page-header.js` — new `PageHeader` component (`back`, `context`, `title`, `lede`, `actions`, single `h1`, "Back to …" arrow link).
- `presbyterian-web/components/DashboardComponents/form-page.js` — new `FormPage` shell (`max-width: 44rem`, left-aligned, hairline fieldsets, bottom padding above sticky save bar).
- `presbyterian-web/components/DashboardComponents/empty-state.js` — new `EmptyState` component (left-aligned, no dashed border, `title`, optional body, optional primary action).
- `presbyterian-web/components/DashboardComponents/status-chip.js` — new `StatusChip` component using `.dash-badge` with tones `danger`, `warning`, `neutral`, `info`, `success`.
- `presbyterian-web/app/dashboard/dashboard.css` — added `.dash-badge-danger`, `.dash-badge-info`, `.dash-header*`, `.dash-back-link`, `.dash-form-page`, `.dash-attention-group*`, `.dash-reorder-*`, `.dash-role-*`, `.dash-file-picked`, `.dash-nav-pending`, `.dash-spinner`, and `.dash-skeleton-*`; made `.dash-savebar` full-width opaque `--d-surface` without frosted blur; removed `.dash-attention-dot`; left-aligned `.dash-empty` without dashed border.
- `presbyterian-web/app/dashboard/(staff)/{branches,requests,pages,meetings,deliverables,documents,notifications,staff,history,checklists,content/[branch]/details,content/[branch]/media,content/[branch]/[section]}/**` — adopted `PageHeader`, `FormPage`, and `EmptyState`; hid filters/search when a list is empty and unfiltered; made Notifications empty state one line ("You're up to date."); put Media library list first with an "Upload a file" button opening the form.
- `presbyterian-web/components/DashboardComponents/media-upload.js` — added `MediaLibraryHeader` with "Upload a file" toggle button and `triggerLabel`/`onCancel` props on `MediaUpload`.
- `presbyterian-web/components/WorkspaceComponents/{meeting-form,document-form,written-editor,document-owner,deliverable-panel}.js` — unified optional markers to `(optional)`.

### Part B: Overview leads with today's work (U-44, U-31)
- `presbyterian-web/Utilities/overview.mjs` — added `ATTENTION_GROUPS`, `groupAttention`, and `chip: { text, tone }` + `group` on every item from `attentionItems`.
- `presbyterian-web/Utilities/deliverables.mjs` — added `chip: { text, tone }` and `group` to every item from `workspaceAttention`, ordered to match the Overview groups.
- `presbyterian-web/app/dashboard/(staff)/page.js` — replaced `.dash-attention-dot` rows with grouped `h3` sections ("Overdue", "Waiting on you", "Coming up", "Website"), `StatusChip`, and chevrons; removed "Your account" panel and left a one-line 2FA notice ("Two-step login is off. Turn it on"); restricted "Recent changes" to superusers with `collapseChanges` and `title={entry.username}`.
- `presbyterian-web/app/dashboard/change-password/page.js` — renamed page to "Your account" and moved account details here.
- `presbyterian-web/components/DashboardComponents/dashboard-shell.js` — renamed sidebar link to "Your account".
- `presbyterian-web/app/dashboard/(staff)/staff/[id]/page.js` — updated own-account copy to refer to "Your account".

### Part C: change history in words (U-30)
- `backend/church_erp/core/changes.py` — added `name` (`user.get_full_name()` or username fallback) to `StaffChangeSerializer` and `select_related("user")`.
- `backend/church_erp/core/staff_overview.py` — included `name` and `branch_name` on `recent_changes`.
- `presbyterian-web/Utilities/staffAdmin.mjs` — expanded `ACTION_WORDS` to cover every backend `record()` action (including `create`, `update`, `delete`, `bulk_import`, `reordered`, `password set`) with `"changed"` fallback; updated `changeSummary` to start with `name`, format page names from `pageSchema.json` (e.g. "the Chilanga home page"), drop ", 0 updated" on bulk imports, and show "(N times)"; added `collapseChanges`.
- `presbyterian-web/app/dashboard/(staff)/history/page.js` — renamed "Username" filter label to "Person", collapsed consecutive repeated rows, and put `entry.username` in row `title`.

### Part D: buttons, filters, ordering, people, uploads, loading (U-36, U-38, U-42, U-41, U-45, U-39)
- `presbyterian-web/Utilities/deliverables.mjs` — added `primaryHandInId(rows)` (most urgent open deliverable owed by the user: overdue first, then earliest `due_on`).
- `presbyterian-web/components/WorkspaceComponents/deliverable-panel.js` — rendered `StatusChip` and made "Hand it in" `btn-primary` only on `primaryHandInId(rows)` (`btn-ghost` on others).
- `presbyterian-web/components/DashboardComponents/unsaved-changes.js` — exposed `markDirty` and `clearDirty` alongside `handlers` and `dialog`.
- `presbyterian-web/components/WorkspaceComponents/checklist-editor.js` and `presbyterian-web/app/dashboard/(staff)/checklists/page.js` — combined all checklists into one form with a single sticky "Save checklists" bar shown only when changed, wired to `useUnsavedChanges`.
- `presbyterian-web/components/DashboardComponents/auto-submit.js` — new client wrapper for GET filter/sort forms (select arrow-key guard, 500 ms search debounce, Enter submits immediately, `<noscript>` submit button).
- `presbyterian-web/app/dashboard/(staff)/{content/[branch]/[section],staff,history,content/[branch]/media}/page.js` — wrapped filter/sort forms in `AutoSubmit` and removed visible Apply/Show buttons.
- `presbyterian-web/Utilities/branchContent.mjs` — changed sort labels to "Title, A to Z", replaced en dashes in date/time ranges with " to ", removed the `order` field from Ministers and Service times, marked both `reorderable: true`, and updated `rowSummary("ministers", row, { first })` to "Shown first on the About page · Has a photo / No photo yet" (and photo status only on subsequent rows).
- `backend/church_erp/content/staff_content.py` — added `ReorderableMixin` (`perform_create` defaults `order` to `max(order) + 1` when omitted; `POST …/reorder/` validates exact branch row IDs, updates `order` to `0, 1, 2…` atomically, and records `"reordered"` in history) on `StaffMinisterViewSet` and `StaffServiceTimeViewSet`.
- `presbyterian-web/app/dashboard/content-actions.js` — added `reorderBranchContent` server action clearing the section's cache tags.
- `presbyterian-web/components/DashboardComponents/reorder-list.js` — new client list for Ministers and Service times with Move up / Move down icon buttons (`aria-label="Move Rev … up"` / `"Move … down"`), visible-on-focus labels, and no up/down button on first/last rows.
- `backend/church_erp/accounts/staff_people.py` — checked `PersonSerializer`: `first_name` and `last_name` were not previously required (`User` inherits `AbstractUser` with `blank=True`). Required non-blank `first_name` and `last_name` when creating a new account (`self.instance is None`), keeping partial updates unchanged.
- `presbyterian-web/Utilities/staffAdmin.mjs` — updated `STAFF_ROLES` labels and one-line descriptions to sentence case and added `suggestUsername(firstName, lastName)`.
- `presbyterian-web/components/DashboardComponents/person-form.js` — reordered fields (First name, Last name, Email (optional), Branch, Role radio cards, Minister (optional), Username), prefilled username from names until manually edited, updated username help text, kept username hidden on edit form.
- `presbyterian-web/Utilities/uploadProgress.mjs` and `presbyterian-web/components/DashboardComponents/use-upload-stage.js` — shared file-choice formatter and staged upload progress helper ("Making the photo smaller", "Sending the file (…). On a slow connection this can take a minute.", after 20 s "Still sending. Please keep this page open.").
- `presbyterian-web/components/DashboardComponents/{media-upload,sermon-upload,image-field,item-photos}.js` — showed chosen file name and size immediately, wired `useUploadStage`, and disabled inputs and submit buttons while busy.
- `presbyterian-web/components/DashboardComponents/loading-skeleton.js` and `presbyterian-web/app/dashboard/(staff)/{loading.js,meetings/loading.js,content/[branch]/[section]/loading.js,history/loading.js}` — added flat `--d-neutral-bg` PageHeader + 3-row skeleton with no shimmer.
- `presbyterian-web/components/DashboardComponents/dashboard-shell.js` — used Next's `useLinkStatus` inside sidebar nav links to style pending links as current, show a spinner after 300 ms, stop spinning under `prefers-reduced-motion`, and expose screen-reader "Loading" text.

## Tests added

- `presbyterian-web/tests/dashboardSharedParts.test.mjs` — verifies `PageHeader`, `FormPage`, `EmptyState`, `StatusChip`, opaque savebar, and no attention dot rules.
- `presbyterian-web/tests/overview.test.mjs` — verifies every attention item has `chip: { text, tone }`, no bare `tone` without `chip`, and `groupAttention` order ("Overdue", "Waiting on you", "Coming up", "Website").
- `presbyterian-web/tests/workspaceDeliverables.test.mjs` — verifies `workspaceAttention` chips/groups, `primaryHandInId` selection rules, and single-form "Save checklists" bar with `useUnsavedChanges`.
- `presbyterian-web/tests/staffAdmin.test.mjs` — scans backend `.py` files (skipping tests) to prove every `record()` action is in `ACTION_WORDS`; tests `changeSummary` sentences, page labels, bulk imports, `collapseChanges`, `suggestUsername`, sentence-case `STAFF_ROLES`, and `person-form.js` field order/radio cards.
- `presbyterian-web/tests/autoSubmit.test.mjs` — verifies `AutoSubmit` arrow-key guard, 500 ms debounce, `<noscript>` submit button, plain-English sort labels, and absence of Apply/Show buttons on the four filter forms.
- `presbyterian-web/tests/uploadProgress.test.mjs` — verifies `formatBytes`, `formatFileChoice`, staged `uploadStatusText` messages + 20 s threshold, and wiring in all four upload components.
- `presbyterian-web/tests/loadingFeedback.test.mjs` — verifies the four `loading.js` files, flat `--d-neutral-bg` skeleton without animation, and `useLinkStatus` + 300 ms spinner + reduced-motion stop + "Loading" sr-only text.
- `backend/church_erp/core/tests/test_change_history.py` — verifies `StaffChangeSerializer` returns `name` (full name or username fallback when name blank or user deleted) and `recent_changes` includes `name` and `branch_name`.
- `backend/church_erp/content/tests/test_staff_people.py` — `ReorderTests` verifying minister and service reorder happy paths, `"reordered"` history entries, 400 rejection for missing/extra/duplicate/cross-branch/non-list IDs, and `max(order) + 1` default on create.
- `backend/church_erp/accounts/tests/test_staff_people.py` — `test_new_person_requires_first_and_last_name` verifying 400 when creating without names and 200 on partial updates.

## Tests seen failing first

- Yes, for every part:
  - Part A (`dashboardSharedParts.test.mjs`): failed with missing shared component files.
  - Part B (`overview.test.mjs`, `workspaceDeliverables.test.mjs`): failed with `does not provide an export named 'groupAttention'` and missing `chip`.
  - Part C (`test_change_history.py`, `staffAdmin.test.mjs`): failed with `KeyError: 'name'` and missing `collapseChanges` / `ACTION_WORDS`.
  - Part D1 (`workspaceDeliverables.test.mjs`): failed with `SyntaxError: The requested module '../Utilities/deliverables.mjs' does not provide an export named 'primaryHandInId'`.
  - Part D2 (`autoSubmit.test.mjs`): failed (`3 fail`: missing `auto-submit.js`, `sermons sort "Title A–Z" has a dash`, filter forms missing `AutoSubmit`).
  - Part D3 (`ReorderTests` + `branchContent.test.mjs`): backend failed (`NoReverseMatch: Reverse for 'staff-ministers-reorder' not found`, `AssertionError: 0 != 5`); frontend failed (`true !== false` on `order` field, `'Order undefined · No photo yet' !== 'Shown first on the About page · No photo yet'`).
  - Part D4 (`test_new_person_requires_first_and_last_name`, `staffAdmin.test.mjs`, `workspaceStructure.test.mjs`): backend failed (`AssertionError: 201 != 400`); frontend failed (`does not provide an export named 'suggestUsername'`, elder label mismatch).
  - Part D5 (`uploadProgress.test.mjs`): failed (`ERR_MODULE_NOT_FOUND` for `Utilities/uploadProgress.mjs`).
  - Part D6 (`loadingFeedback.test.mjs`): failed (`2 fail`: missing `loading.js` files and `useLinkStatus`).

## Acceptance checks

### Greps

```bash
grep -rn "dash-attention-dot" presbyterian-web/app presbyterian-web/components
```
```
(no matches)
```

```bash
grep -rn "window.confirm" presbyterian-web/app/dashboard presbyterian-web/components/DashboardComponents presbyterian-web/components/WorkspaceComponents
```
```
presbyterian-web/app/dashboard/(staff)/hymns/hymns-admin.js:87:    if (!window.confirm(`Delete ${hymn.title}? This can't be undone.`)) return;
```
(Only match is Hymns admin, which belongs to T16 and was left untouched.)

```bash
grep -rn ">Apply<\|>Show<" presbyterian-web/app/dashboard
```
```
(no matches)
```

```bash
grep -rn 'Order on the page\|Order \${' presbyterian-web/Utilities presbyterian-web/app presbyterian-web/components
```
```
(no matches)
```

```bash
grep -rn "–\|—" presbyterian-web/app/dashboard presbyterian-web/components/DashboardComponents presbyterian-web/components/WorkspaceComponents presbyterian-web/Utilities/staffAdmin.mjs presbyterian-web/Utilities/branchContent.mjs presbyterian-web/Utilities/overview.mjs presbyterian-web/Utilities/deliverables.mjs
```
```
presbyterian-web/app/dashboard/(staff)/hymns/hymns-admin.js:118:                {COLLECTIONS.find((c) => c.value === hymn.collection)?.label} {hymn.number} — {hymn.title}
presbyterian-web/app/dashboard/(staff)/hymns/hymns-admin.js:175:            Hymns are matched by collection and number — existing ones are updated, new ones added. If any row is
```
(Only matches are Hymns admin, which belongs to T16 and was left untouched.)

```bash
grep -rn "dash-page-head" presbyterian-web/app/dashboard
```
```
presbyterian-web/app/dashboard/dashboard.css:1003:.dash-page-head { margin-bottom: 1.5rem; }
presbyterian-web/app/dashboard/(staff)/content/page.js:47:      <header className="dash-page-head">
```
(Deliberate exception: the branch content hub `content/page.js` belongs to T16 and is out of scope for T15; `.dash-page-head` stays in `dashboard.css` for it.)

### Browser check (check 3)
Not run — no signed-in browser session against a live backend+dashboard was run here.

## Always-run checks

From `presbyterian-web/`:
- `npm test`:
```
# tests 372
# suites 0
# pass 372
# fail 0
# skipped 0
# duration_ms 6554.174812
```
- `npm run lint`:
```
✖ 31 problems (0 errors, 31 warnings)
```
(All 31 warnings are pre-existing `@next/next/no-img-element` and `@next/next/no-location-assign-relative-destination` warnings; 0 errors.)
- `npm run build`:
```
✓ Compiled successfully in 30.6s
  Finished TypeScript in 11ms ...
✓ Generating static pages using 1 worker (33/33) in 926ms
```

From `backend/`:
- `python manage.py test --settings=church_erp.settings.test`:
```
Ran 937 tests in 71.347s

OK
```
- `python manage.py makemigrations --check --dry-run --settings=church_erp.settings.test`:
```
No changes detected
```

## Deviations

- `presbyterian-web/tests/dashboardPolish.test.mjs` — removed the assertion expecting `div.dash-savebar` to have `backdrop-filter` blur, because T15 Part A item 3 (U-32) explicitly replaces the frosted save bar with a full-width opaque `--d-surface` bar.
- `presbyterian-web/tests/branchContent.test.mjs`, `presbyterian-web/tests/announcements.test.mjs`, `presbyterian-web/tests/workspaceStructure.test.mjs` — updated existing expectations for T15's intentional changes: en-dash ranges replaced by ` to `, `order` field removed from Ministers and Service times, Minister `rowSummary` wording updated, and elder role label updated from `"Elder / office bearer"` to `"Elder or office bearer"`.
- `backend/church_erp/core/tests/test_change_history.py`, `backend/church_erp/workspace/tests/test_elders.py`, `backend/church_erp/accounts/tests/test_minister_accounts.py` — added `first_name` and `last_name` to existing staff-creation POST payloads after requiring names for new staff accounts in `PersonSerializer` (Part D item 4).
- `backend/church_erp/api/tests/test_access_matrix.py` — registered the new `reorder` POST action for `ministers` and `services` so the full access matrix verifies authorization on both endpoints.
- `presbyterian-web/app/dashboard/(staff)/content/page.js` — deliberately left using `dash-page-head` (branch content hub is T16 and out of scope).
- `presbyterian-web/app/dashboard/(staff)/hymns/hymns-admin.js` — deliberately left untouched (`window.confirm` and em dashes belong to T16).

## Things I could not verify

- Acceptance check 3 (signed-in browser checks at 1440 px desktop and 390 px mobile for Overview chips, Add sermon savebar clearance, auto-submitting Sort select, moving Ministers up/down, and live username prefill) was not run in a browser.

## Review and merge (master)

Merged `task/T15` into `claude/phase-5-dashboard-gxzpfx` after review.

**Checks run by master:**
- Website: 372 tests pass. Lint shows 31 warnings, all of the two existing kinds (`no-img-element`, `no-location-assign`). The build compiles.
- Backend: tests OK, and `makemigrations --check` reports no changes.
- All five greps are clean, except the Hymns admin, which belongs to T16.
- The test changes listed under Deviations follow the new design; none is weakened.

**Browser check 3, run by master** (Playwright, local backend, signed in as a superuser, 1440 and 390 wide):
- **Overview:**
  - no dots;
  - the groups read Overdue / Waiting on you / Coming up / Website;
  - the chips read "Overdue", "Reply needed", "Due Mon 14 Dec", "Next meeting" and "Tomorrow";
  - the "Two-step login is off. Turn it on" notice shows;
  - "Your account" has left the Overview, and the change-password page is now titled "Your account".
- **Add sermon:** the last checkbox ends at y 659, above the opaque save bar at y 675. The bar is full width.
- **Contact details on a phone:** the map and checkbox clear the bar, and there is no horizontal scroll.
- **Sort:**
  - picking an option reloads the list with `?sort=title`;
  - ArrowDown inside the select does not navigate;
  - leaving the select (Tab) then applies `?sort=preached_at`;
  - no Apply or Show button is visible.
- **History:** sentences start with names ("Grace Banda imported 30 hymns (30 new)", "changed the Chilanga home page (2 times)"), and the filter is labelled "Person".
- **Ministers:** the form has no order field. A new minister goes last. Move down reorders and survives a reload, and the first row says "Shown first on the About page".
- **Add someone:**
  - the order is First name, Last name, Email (optional), Branch, Role (three radio cards with one line each), Minister (optional), Username;
  - the username fills in as "grace.bandaphiri".
- **Meeting page:** a single primary "Hand it in". **Checklists:** no Save button until something changes.
- **Media library:** the empty state "No files yet" with "Upload the first file", and no filters while it's empty.

**Fixes by master** (`components/DashboardComponents/reorder-list.js`):
1. **Keyboard focus was lost after "Move up/down".** The buttons were disabled while saving, and a row moved to the top or bottom loses one of its arrows. The buttons now use `aria-disabled` and ignore clicks while saving. After a move, focus returns to the moved row's same arrow, or to its other arrow if that one is gone. Checked: two Enter presses move Rev Zulu down and back up with focus staying on Rev Zulu.
2. **The screen-reader labels added "Rev" to any minister name without it.** That invents a title staff didn't type. Labels now use the name as written.
