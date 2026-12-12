# T17: UI review, Tier 4, website polish

**Requested by:** the owner, 2026-12-12 · **Area:** website (`presbyterian-web/`, public pages only) · **Branch:** `task/T17` · **Depends on:** T16 (merged). It can run at the same time as T18 (the app), because they share no files.

## Background (read first)

This is Tier 4 of the three-reviewer UI review in `docs/ui-review/README.md`: polish. Each item was kept by at least 2 of 3 votes. The proposals are in `docs/ui-review/proposals-*.md` (B-19, B-20, C-11 and C-26). **Where they differ from this file, this file wins.** Parts of B-20 were already done in T13 (sentence-case labels, "Sending" and "Send message"); don't redo them.

Ballot items: U-24, U-25, U-27 and U-28.

## Decisions (don't change them)

1. **The owner's wording rules:**
   - plain English;
   - sentence case;
   - no em or en dashes;
   - no exclamation marks;
   - "branch", never "congregation".
2. **Reduced motion means no movement:** every animation added here has a `prefers-reduced-motion: reduce` rule that removes it.
3. **Content is visible without JavaScript.** Nothing starts hidden or at 0 and waits for a script.
4. **No new packages. No backend change.**

## Part A: project progress animates once, with transform (U-24)

Files: `components/UniversalComponents/progress-observer.js`, `app/globals.css` (`.project-progress-*`), and the components that render the bars. Find them with `grep -rn "project-progress-fill" app components`.

1. **The real width stays in the HTML** (`style={{ width: "40%" }}`). The script never sets it to 0%.
2. **The animation is `transform: scaleX()`, not `width`.**
   - CSS: `.project-progress-fill { transform-origin: left; }`, and `transition: transform 700ms cubic-bezier(0.22, 1, 0.36, 1)`.
   - Only when the script has run, under `html.js-progress` and inside `@media (prefers-reduced-motion: no-preference)`, does a fill start at `scaleX(0)`. The observer then adds a class that sets `scaleX(1)`, once per bar.
   - Without JavaScript, or under reduced motion, the bar simply shows its value.
   - Remove the `width 1.5s` transition.
3. **Accessibility.**
   - The track has `role="progressbar"`, `aria-valuenow`, `aria-valuemin="0"`, `aria-valuemax="100"` and an `aria-label` such as "Harvest hall, 40% done".
   - The percentage is visible as text next to the bar (keep the existing label if it already shows it).
4. **Test:** a source test that `globals.css` has no `transition: width` for `.project-progress-fill`, and that `progress-observer.js` never writes `style.width`.

## Part B: calm, accessible contact form feedback (U-25)

File: `components/UniversalComponents/contact-form.js`.

1. **Success.** The form is replaced by a panel with `role="status"` and `tabIndex={-1}`, focused when it appears. It reads:
   > Thank you. Your message has reached the church office.

   Under it is a quiet button, "Send another message", that brings back an empty form and focuses the first field.
   - The panel fades in over 200 ms, with no fade under reduced motion.
   - Remove "Message Sent Successfully! Thank You."
2. **Error.**
   - The message is in `role="alert"`: "Your message didn't send. Please check your connection and try again."
   - Everything typed is kept.
   - Focus moves to the first invalid field when the server names one, otherwise to the Send button.
3. **Pending.** The button reads "Sending" (already done) and is `aria-disabled`, so focus isn't lost.
4. **Test:** a source test that no `!` appears in the form's user-facing strings, and that the success text is the one above.

## Part C: Find a branch, search on the first screen (U-27)

Files: `app/(national)/find-a-branch/page.js` and `components/LocatorComponents/church-locator.js` (and its CSS).

1. **Banner:**
   - one heading line, "Find a branch near you";
   - one sentence;
   - the search input and "Find the nearest to me" button inside the banner.
   - Banner height is at most about 220px on desktop.
   - At 1280 × 800 and at 390 × 844, the search input must be fully visible without scrolling.
2. **Phones (under 768px wide).**
   - The list shows first.
   - The map sits behind a "Show map" button (`aria-expanded`). That saves data, because the map tiles load only when it's opened.
   - On desktop the map shows as now.
3. **Result cards.**
   - The branch name is the link to the branch's site.
   - There is one "Directions" text link.
   - "Make this my branch" is a quiet text button (reuse the existing my-branch logic).
   - That's one style per action kind, and no red text links.
4. **No placeholder contacts.**
   - A phone line shows only when it has at least 7 digits and isn't all zeros. Put that check in a small pure function in `Utilities/` with a test (`"0000"`, `"000 000 000"`, `""` and a real number).
   - An address line shows only when it's not empty.

## Part D: a labelled theme choice (U-28)

Files: `components/UniversalComponents/theme-toggle.js`, `nav-client.js` and the footer.

1. **Replace the round icon-only button in the website header** with a labelled three-way control, matching the app's Settings wording:
   - a group labelled "Appearance";
   - three options, "Phone", "Light" and "Dark";
   - each a radio-style button with its icon and visible text;
   - `role="radiogroup"` / `role="radio"` with `aria-checked`, and arrow keys move between options.
2. **Placement:**
   - in the phone menu (drawer);
   - in the footer on all sizes.
   - Remove it from the desktop header bar.
3. **Keep the storage, events and other-tab syncing** that `theme-toggle.js` already has; only the control changes.
4. **The dashboard sidebar's theme control may keep the current toggle.** If it shares the component, give it a `variant` prop rather than changing the dashboard's look.
5. **Test:** update or add a test that the three labels exist and that `nextTheme` or the new setter covers all three values.

## Acceptance checks

1. **Always-run checks** for `presbyterian-web/`.
2. **Greps** (paste each output; each must find nothing):
   ```bash
   grep -rn "Successfully\|Thank You\|Submitting" presbyterian-web/components presbyterian-web/app
   grep -rn "transition: width" presbyterian-web/app/globals.css
   grep -rn "style.width" presbyterian-web/components/UniversalComponents/progress-observer.js
   ```
3. **In a browser, if you can** (1280 × 800 and 390 × 844):
   - the Find a branch search is visible without scrolling;
   - on a phone the map is behind "Show map";
   - a project bar shows its value with JavaScript off;
   - the contact form success panel takes focus;
   - "Appearance" with three labelled options is in the phone menu and the footer.
   - If you can't run a browser, say so; Claude will check.

## Out of scope

- The app (T18).
- The dashboard, except the shared theme component.
- New photos.
- Backend.
