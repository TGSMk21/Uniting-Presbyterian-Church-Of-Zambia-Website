# T18: UI review, Tier 4, app polish

**Requested by:** the owner, 2026-12-12 · **Area:** app (`mobile/`) · **Branch:** `task/T18` · **Depends on:** T14 (merged). It can run at the same time as T17 (the website), because they share no files.

## Background (read first)

This is Tier 4 of the three-reviewer UI review in `docs/ui-review/README.md`: polish for the app. Each item was kept by at least 2 of 3 votes. The proposals are in `docs/ui-review/proposals-*.md` (A-26, B-5, B-11, B-13, B-14, B-21, B-25 and B-26). **Where they differ from this file, this file wins.**

Ballot items: U-49, U-54, U-59, U-61, U-62, U-63, U-65 and U-66.

## Decisions (don't change them)

1. **The owner's wording rules:**
   - plain English;
   - sentence case;
   - no em or en dashes;
   - no exclamation marks;
   - "branch".
2. **Reduce motion** (the system setting or the in-app switch, `data-motion="reduce"`) means no movement and no looping animation. Use `useReducedMotionConfig()` in components, as now.
3. **Pull to refresh (U-59).** One reviewer's condition is built in:
   - **the visible refresh button on Home stays**, for older members who won't discover a gesture;
   - the gesture is an extra, never the only way.
4. **One snackbar at a time,** app-wide.
5. **No new packages.** motion/react and Phosphor icons are enough.
6. **Animate only `transform` and `opacity`.**

## Part A: quieter states (U-49, U-54, U-66)

1. **Favourites empty state (U-49),** in `Pages.jsx`. When nothing at all is saved, show one block instead of four boxed sections:
   - a 32px outline heart;
   - "Nothing kept yet" in Newsreader, 22px;
   - one line: "Tap the heart on a verse, message, sermon or hymn to keep it here. Favourites stay on this phone."

   When some kinds have items, show headings only for those kinds.
2. **No flicker under reduce motion (U-54).**
   - In `base.css`, in both the `prefers-reduced-motion` block and the `:root[data-motion="reduce"]` block, add `.skeleton, .spin { animation: none !important; }`. Skeletons become a still `--surface-sunk` block.
   - While refreshing under reduce motion, the Home refresh button shows the text "Updating" next to a still icon instead of a turning one.
   - **Test:** a source test that both reduce blocks contain the `animation: none` rule for `.skeleton` and `.spin`.
3. **One way to say "saved copy" (U-66).**
   - Every tab uses `SavedNote`. Announcements drops its own "You're offline…" line and passes its full resource entry.
   - When `source === "cache"`, `SavedNote` adds the age from `fetchedAt`, using the existing `timeAgo` in `lib/home.js`: "Couldn't reach the church's server. Showing what was saved on this phone 3 hours ago."
   - It also has a "Try again" text button that calls the entry's `refresh`.
   - **Test** with a fixed clock.

## Part B: a snackbar with Undo (U-61), and Add to calendar (U-62)

1. **`components/Snackbar.jsx`** with a small provider or hook (`useSnackbar()`), mounted once in `App.jsx`.
   - **Position:** above the tab bar, `bottom: calc(var(--tab-bar-h) + var(--safe-bottom) + 8px)`. On pages without the tab bar, 16px above the safe area.
   - `role="status"`.
   - **Motion:** enter with y 16px to 0 plus opacity over 200 ms ease-out; exit with opacity over 150 ms. Opacity only under reduce motion.
   - **Timing:** hides itself after 4 s, or 6 s when it has an action.
   - **One at a time:** a new one replaces the old.
   - Its action is a text button.
2. **Uses:**
   - **Removing a favourite,** anywhere: "Removed from Favourites" with "Undo", which puts it back at the same position.
   - **In Favourites,** the removed row fades out over 150 ms before the list closes up (no fade under reduce motion).
   - **The first ever save:** "Saved to Favourites" once (remember with a storage key), then the heart alone is enough.
   - **Share:** "Copied" when the share falls back to copying, and "Couldn't share. Try again." on failure. Remove the label-swapping inside the share buttons on Home, MessagePage and SermonPage.
3. **Add to calendar (U-62),** in `Events.jsx` `EventBody`.
   - **Busy:** the button reads "Adding to your calendar" with the 16px spinner (still under reduce motion), `aria-busy="true"`, and `aria-disabled` rather than `disabled`, so focus stays.
   - **Added:** a `tap()` haptic. The main button becomes a non-interactive line with a check, "In your calendar". Below it is a small text button, "Remove from my events".
   - **Remove "Added. Tap to remove".**
   - The status sentence under it is in `role="status"`.
   - **Removing** shows the snackbar "Removed from your events" with "Undo", which adds it back, including to the phone calendar if it was there.
4. **Tests:**
   - the snackbar queue and timing logic as a pure function in `lib/`;
   - Undo restoring a favourite's position.

## Part C: pull to refresh as a real gesture (U-59)

Files: `App.jsx` (`TabScreen`), `design/app.css` (`.pull-indicator`), `lib/gestures.js`.

1. **Hold the pull in a `useMotionValue`, not state,** so a finger move doesn't re-render the screen.
   - Apply the existing `rubberband(delta, 160)`.
   - Render the indicator with `transform: translateY` and `opacity` only, never `height`.
2. **Threshold at 64px of travel:**
   - `tap()` once;
   - the arrow turns 180° over 120 ms, meaning "let go to refresh".
3. **On release past the threshold:**
   - the indicator springs to 48px (`SPRING_SNAPPY`) and holds while refreshing;
   - then it springs back to 0;
   - then a caption under the heading shows for 2 s: "Updated just now", or "Couldn't refresh. Showing what was saved on this phone."
   - Under reduce motion there's no spring: show or hide it with opacity.
4. **Enable it on Events, Sermons and Announcements too,** refreshing their resources. Home keeps it, and keeps its refresh button (decision 3).
5. **Test:** the threshold and rubber-band maths in `lib/gestures.js`.

## Part D: the first tap responds at once (U-63)

In `App.jsx`:

1. **Preload the lazy chunks** once the app stage is shown, in `requestIdleCallback` (with a `setTimeout(1500)` fallback): `Pages.jsx`, `MessagePage.jsx`, `SermonPage.jsx`, `Hymns.jsx`, `Events.jsx` and `Announcements.jsx`. Preload once per launch only.
2. **Pages show a page shell straight away.** The `Suspense` fallback for pages is the page bar (Back and the title, when known), so the slide starts at once and the content fills in. Sheets keep `fallback={null}`.
3. **Mind the T14 fix.** This also lowers how often the tab tree suspends. Don't remove the T14 fix in `lib/usePressedRow.js`: the press highlight must still clear after 400 ms.

## Part E: hymn number first (U-65)

In `Hymns.jsx` `HymnCollectionPage`:

1. **A "Hymn number" field above the title search.**
   - `inputMode="numeric"`, `pattern="[0-9]*"`, `enterKeyHint="go"`, serif digits, 56px tall, with a visible label.
2. **On Go or Enter:**
   - if that number exists in this book, open the hymn directly;
   - if not, show "There is no hymn 212 in this book." under the field, in `role="status"`.
3. **The title search stays below,** labelled "Or search by title".
4. **`FirstRun.jsx`:**
   - `enterKeyHint="next"` on the name and branch search fields;
   - `enterKeyHint="done"` on email.
5. **Test:** the number lookup as a pure function in `lib/hymns.js` (found, not found, leading zeros "012" finds 12, and empty).

## Acceptance checks

1. **Always-run checks** for `mobile/`.
2. **Greps** (paste each output; each must find nothing):
   ```bash
   grep -rn "Added. Tap to remove" mobile/src
   grep -rn "You're offline. Showing" mobile/src
   grep -rn "style={{ height: pull" mobile/src
   grep -rn "–\|—" mobile/src
   ```
3. **In a browser, if you can** (412 × 839, light and dark):
   - empty Favourites shows one message;
   - removing a favourite shows "Removed from Favourites" with Undo, and Undo puts it back;
   - with Reduce motion on, skeletons don't flicker;
   - typing a hymn number and pressing Enter opens it.
   - If you can't run a browser, say so; Claude will check.

## Out of scope

- The website (T17).
- The dashboard.
- Native-only checks (the haptic and the pull gesture on a real phone). Note them under "Things I could not verify".
- Any new feature.
