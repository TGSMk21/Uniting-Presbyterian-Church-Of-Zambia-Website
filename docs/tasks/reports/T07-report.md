# T07 report

## What I changed
- `mobile/src/lib/events.js` — Updated `eventLabel(event, today)` per Decision 2 (`"Today"`, `"Tomorrow"`, `"Yesterday"`, otherwise `"Weekday D Month"`, appending the year when `day.getFullYear() !== todayDate.getFullYear()`). Added `splitEvents(events, today)` (`upcoming` date/start_time ascending, `past` date/start_time descending, non-mutating) and `dayAria(iso, dot)` for all four calendar day variants. Left `formatDuration` untouched.
- `mobile/src/App.jsx` — Added `added` state owned by `Shell`, loaded once from `readAdded(marksPrefs)` and refreshed after `deleteMyInfo`. Passed `added` through `TabScreen` to `EventsTab`, and passed `added` and `onAddedChange={setAdded}` to `EventBody`.
- `mobile/src/screens/Events.jsx` — Updated `EventBody` to take `added` and `onAddedChange` props, removed its own `readAdded` effect, and rendered `"This event has passed."` (plus quiet `"Remove from my events"` button when still added) for past events (`event.date < todayIso()`). Updated `EventsTab` to use `splitEvents` and render `"Coming up"` and `"Earlier"` sections (each with `<h2 className="t-overline section-label">`, hidden when empty), keeping `<DateStamp>` (`tone="today"` for today, `tone="past"` in Earlier) and `.row-added` `"In your events"`. Updated `CalendarView` to use `aria-label={dayAria(cell.iso, dot)}` and `aria-pressed={on}` and removed `role="grid"` / `role="gridcell"`.
- `mobile/src/screens/Home.jsx` — Changed `now` state to `[now, setNow]` and added `useForegroundRefresh(useCallback(() => setNow(new Date()), []))` so date, season and greeting update after returning from the background. Left everything else on Home untouched.
- `mobile/src/screens/Sermons.jsx` — Removed `appStore` and `messageResource` imports and the `openMessage` async wrapper; library rows now call `onOpenMessage(row)` immediately.
- `mobile/src/screens/MessagePage.jsx` — When `message.message` is not a string, loads the body with `useResource(messageResource(branchSlug, message.id))`, showing two `skeleton sk-line` lines under the title while loading and `"This message isn't saved on this phone yet. Connect to the internet to read it."` with a quiet `"Try again"` button (`button button-quiet notice-action`) when unavailable offline. Hides `HeartButton` and `ShareButton` until the text is loaded, keeping the redesigned `card-head`, `article-title`, `figure.reading-verse` and `.reading-para` markup.
- `mobile/tests/events.test.mjs` — Wrote tests first for `eventLabel` (Decision 2), `splitEvents` (including same-day start_time tie-breaking in both sections and non-mutation), and `dayAria` (all four variants). Left the existing `formatDuration` test untouched.

Skipped as instructed (already done in the redesign): `greeting.js`, `season.js`, `greeting.test.mjs`, `season.test.mjs`, `useHome.js`, `formatDuration`.

## Tests added
- `labels: Today, Tomorrow, Yesterday, or the full date (with year when not this year)` — updated from the old `"Past"` expectation to prove `"Yesterday"`, same-year past date without year, prior-year past date with year, `"Tomorrow"`, later same-year, and next-year with year.
- `splitEvents orders upcoming soonest-first and past most-recent-first, breaking ties by start_time` — proves ascending order for upcoming (including same-day start_time tie-break), descending order for past (including same-day start_time tie-break), and that the input array is not mutated.
- `dayAria describes all four calendar day variants in plain words` — proves plain date, `", events"`, `", sermon"`, and `", events and a sermon"`.

## Tests seen failing first
Yes — running `node --test tests/events.test.mjs` after writing the tests and before changing `events.js`:

```
SyntaxError: The requested module '../src/lib/events.js' does not provide an export named 'dayAria'
# tests 1 / # pass 0 / # fail 1
```

## Acceptance checks
1. Tests, lint, build, and greps:

```
$ npm test
# tests 132
# pass 132
# fail 0

$ npm run lint
> eslint .   (clean, 0 errors/warnings)

$ npm run build
✓ built in 1.28s   (0 warnings)

$ grep -rn 'role="grid\|role="gridcell' src
(no output; exit 1 = nothing found)

$ grep -n "await appStore.load\|loadMessageDetail" src/screens/Sermons.jsx
(no output; exit 1 = nothing found)
```

2 & 3. Browser checks against a local backend (Events two-section ordering / past event sheet / live added marker update; Home reload greeting flicker check): **not run** — the local Django backend environment is not installed in this VM (`ModuleNotFoundError: No module named 'django'`). I did not guess at browser results.

### Mutation check
Temporarily flipped `up.sort` in `splitEvents` (`mobile/src/lib/events.js`) to sort "Coming up" descending by date (`a.date < b.date ? 1 : -1`). Ran `node --test tests/events.test.mjs`:

```
not ok 4 - splitEvents orders upcoming soonest-first and past most-recent-first, breaking ties by start_time
  expected: [14, 12, 16, 10]
  actual:   [10, 16, 14, 12]
# tests 11 / # pass 10 / # fail 1
```

Reverted the mutation; re-ran `npm test` → 132/132 passing.

## Always-run checks
From `mobile/`:
- `npm test`: `# tests 132 / # pass 132 / # fail 0`
- `npm run lint`: clean (exit 0, 0 errors/warnings)
- `npm run build`: `✓ built in 1.28s` (0 warnings, no `IMPORT_IS_UNDEFINED`)

Backend and `presbyterian-web/` were not touched by this task.

## Deviations
- Updated the existing `eventLabel` test assertion in `mobile/tests/events.test.mjs` from `"Past"` to `"Tuesday 10 November"` because T07 Decision 2 explicitly replaces `"Past"` with the event's date.
- In `eventLabel`, appended ` ${day.getFullYear()}` to the `en-GB` weekday/day/month string when the year differs from `today` instead of passing `year: "numeric"` into `toLocaleDateString("en-GB", ...)`, because Node 22 ICU inserts a comma after the weekday when `year` is included (`"Monday, 10 November 2025"` vs `"Monday 10 November 2025"`).

## Things I could not verify / uncertainties
- Acceptance checks 2 and 3 (browser checks against a local Django backend) were not run because Django is not installed in this VM.
- Note on `EventBody`: kept the existing `Added — tap to remove` label unchanged on upcoming events per "no other wording or design changes". All newly added strings (`This event has passed.`, `Remove from my events`, `Coming up`, `Earlier`, `This message isn't saved on this phone yet. Connect to the internet to read it.`, `Try again`) have no em dashes and no exclamation marks.

## Review and merge (master)

Approved with no fix round. The mutation check (Coming up sorted descending) fails the splitEvents test as expected. The reviewer ran acceptance checks 2 and 3 with Playwright against a local backend (one past and two future events): "Coming up" lists today's event then the next one, "Earlier" shows "Wednesday 25 November", the past event's sheet says "This event has passed." with no Add button, adding an event in its sheet shows "In your events" on its row at once, a library message opens in under 0.4 s and its text follows, and four reloads of Home each showed one greeting with no change.

Fixed alongside (older bug, not from T07): the event sheet's dimming got an invalid opacity while the sheet slid in, because its position is "100%" at that moment. `Sheet.jsx` now converts percentages to pixels. The remaining em dashes on screen ("Added — tap to remove" and two in Settings/Favourites) are left for T09, which covers them.
