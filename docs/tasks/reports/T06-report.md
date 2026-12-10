# T06 report

## What I changed
- `mobile/src/lib/favourites.js` — Added drop rules in `readFavs` (sermon favourites whose `id` is not a positive integer and verse favourites whose `id` lacks `:` are dropped). Added `dateLabel(iso)` (`en-GB` day month year, `""` when missing). Updated `messageFavItem`, `verseFavItem`, `sermonFavItem` to accept `branchSlug` and use server `id` / `${branchSlug}:${v.date}` / `v.ref || "Daily verse"` / `dateLabel(...)`, and updated `hymnFavItem` to include `branchSlug: ""`. Updated `toggleFav` to store `branchSlug`. Added `checkQuery(favs, branchSlug)` (branch-scoped, capped at 200 per list, `null` when none) and `applyStale(prefs, branchSlug, answer)` (reads storage fresh, updates `stale` only for `branchSlug` sermons/messages, writes and returns new favs). Deleted `markStale`.
- `mobile/src/App.jsx` — Added `checkStale` callback (reads fresh storage, calls `fetchJSON(API_BASE + path, { timeoutMs: 10000 })`, applies via `applyStale`, ignores errors/offline) and passed it to `FavouritesPage` as `onCheckStale`. Passed `favs`, `onToggleFav`, and `branchSlug={profile.branchSlug}` to `MessagePage`, and `branchSlug={profile.branchSlug}` to `SermonPage`.
- `mobile/src/screens/Pages.jsx` — In `FavouritesPage`, removed `const marked = favs`, rendered straight from the `favs` prop, and called `onCheckStale?.()` once in `useEffect` when the page opens. Kept the redesigned `.row-with-action` markup untouched.
- `mobile/src/screens/Home.jsx` — Passed `branchSlug` (`profile.branchSlug`) into `verseFavItem({ ...data.verse, date: data.date }, branchSlug)`, `isFaved(favs, "verses", `${branchSlug}:${data.date}`)`, and `messageFavItem(data.daily_message, branchSlug)`.
- `mobile/src/screens/Sermons.jsx` — Switched sermon list item keys (`s.id`), `isFaved(favs, "sermons", s.id)`, `sermonFavItem(s, branchSlug)`, and `layoutId={`sermon-title-${sermon.id}`}` from `video_id` to `id`. Kept `.row-with-action` markup untouched.
- `mobile/src/screens/SermonPage.jsx` — Accepted `branchSlug` and switched `isFaved`, `sermonFavItem(sermon, branchSlug)`, and `layoutId={`sermon-title-${sermon.id}`}` from `video_id` to `id`.
- `mobile/src/screens/MessagePage.jsx` — Accepted `favs`, `onToggleFav`, and `branchSlug`; wrapped the existing `"Daily message · …"` rubric `<p className="t-overline">` and a new `<HeartButton>` (`label="Save this message"`, using `messageFavItem(message, branchSlug)`) inside `<div className="card-head">`.
- `mobile/tests/favourites.test.mjs` — Added the 5 T06 tests (written first and seen failing), updated existing sermon/builder fixtures for integer server IDs, `branchSlug`, and `dateLabel`, and replaced the deleted `markStale` test with T06 test 5 (`applyStale`).

## Tests added
- `1. readFavs drops legacy sermon and verse favourites and keeps valid ones` — proves string/zero/negative sermon IDs and colon-less verse IDs are dropped while valid integer sermon IDs and `branch:date` verse IDs are kept.
- `2. two sermons with empty video_id but ids 1 and 2 are separate favourites` — proves sermons without a YouTube `video_id` are tracked independently by server `id`.
- `3. verseFavItem uses ref as title and branchSlug:date as id` — proves verse title uses `v.ref` (falling back to `"Daily verse"`), ID is `"chawama:2026-11-22"`, subtitle is `"22 November 2026"`, and `branchSlug` is saved.
- `4. checkQuery includes only the current branch's ids, returns null when none, and caps at 200` — proves branch filtering, `null` return on empty/other-branch/missing branch, exact query path format, and 200-ID cap per list.
- `5. applyStale flags only current branch's missing ids, leaves other branches untouched, and reads storage fresh` — proves stale flagging is branch-scoped, persists to storage, leaves other branches' favourites untouched, and never resurrects a favourite removed from storage before `applyStale` runs.

## Tests seen failing first
Yes — running `node --test tests/favourites.test.mjs` after writing the tests and before changing `favourites.js`:

```
SyntaxError: The requested module '../src/lib/favourites.js' does not provide an export named 'applyStale'
# tests 1 / # pass 0 / # fail 1
```
(Full suite at that step: `# tests 121 / # pass 120 / # fail 1`.)

## Acceptance checks
1. Tests, lint, build, and greps:

```
$ npm test
# tests 130
# pass 130
# fail 0

$ npm run lint
> eslint .   (clean, 0 errors/warnings)

$ npm run build
✓ built in 1.15s   (0 warnings)

$ grep -rn "markStale" src tests
(no output; exit 1 = nothing found)

$ grep -rn 'sermon-title-\${sermon.video_id}\|isFaved(favs, "sermons", s.video_id' src
(no output; exit 1 = nothing found)
```

2. Browser check against a local backend: **not run** — the local Django backend environment is not installed in this VM (`ModuleNotFoundError: No module named 'django'`), so I did not run acceptance check 2 or guess at its result.

### Mutation check
Temporarily modified `applyStale` in `mobile/src/lib/favourites.js` to ignore `branchSlug` (flagging every branch's sermons/messages against `answer`). Ran `node --test tests/favourites.test.mjs`:

```
not ok 10 - 5. applyStale flags only current branch's missing ids, leaves other branches untouched, and reads storage fresh
  expected: false
  actual: true
# tests 10 / # pass 9 / # fail 1
```

Reverted the mutation; re-ran `npm test` → 130/130 passing.

## Always-run checks
From `mobile/`:
- `npm test`: `# tests 130 / # pass 130 / # fail 0`
- `npm run lint`: clean (exit 0, no warnings or errors)
- `npm run build`: `✓ built in 1.15s` (0 warnings, no `IMPORT_IS_UNDEFINED`)

Backend and `presbyterian-web/` were not touched by this task.

## Deviations
- Replaced the old `markStale` test in `mobile/tests/favourites.test.mjs` with T06 test 5 (`applyStale`) because T06 deletes `markStale`.
- Updated the existing `SERMON` fixture in `mobile/tests/favourites.test.mjs` from `id: "vid1"` to `id: 7` (with `branchSlug: "chawama"`) and updated the existing item-builder test expectations to match T06's `branchSlug`, server `id`, and `dateLabel` format.
- Inside `App.jsx`'s `checkStale`, read `await readFavs(marksPrefs)` instead of closing over React `favs` state so `checkStale`'s `useCallback` depends only on `[marksPrefs, profile.branchSlug]` — preventing `FavouritesPage`'s `useEffect([onCheckStale])` from re-firing on every `setFavs`.

## Things I could not verify / uncertainties
- Acceptance check 2 (browser walk against a local Django backend: hearting a sermon, removing it immediately from Favourites, and hearting a library message from `MessagePage`) was not run because Django is not installed in this VM.
- Unsure / worth noting: when `checkQuery` caps a branch at 200 IDs per kind (if a user ever accumulated >200 sermon or message favourites in one branch), any favourite past index 200 is not sent in the query and would be marked `stale: true` by `applyStale`. Kept `applyStale` faithful to the spec since the server caps at 200 and >200 favourites per branch is unlikely in practice.

## Review and merge (master)

Approved. One small fix during the merge: the calendar's sermon list in `Events.jsx` still keyed rows by `video_id`; it now uses `id`. The mutation check (applyStale ignoring the branch) fails test 5 as expected. The reviewer ran acceptance check 2 in a browser with Playwright against a local backend: a sermon hearted on the Sermons tab appears in Favourites and disappears at once when removed there; a message hearted from its library page appears under Daily messages.
