# UI/UX review of the website, dashboard and app (2026-12-11)

## How this review was done

- **Standards:** three design skills, used as the yardstick: taste-skill (Leonxlnx), design-motion-principles (kylezantos) and hallmark (Nutlope).
- **Screens:** 99 screenshots taken against a local copy with test data:
  - the public website on desktop, phone and in dark mode;
  - 30 signed-in dashboard pages;
  - every app screen in light and dark.
- **Reviewers:** three independent expert reviewers. Each read the screenshots and the source code through a different lens:
  - **A:** look, type, colour and wording, led by taste-skill;
  - **B:** motion, gestures, touch and loading/offline states, led by design-motion-principles;
  - **C:** navigation, task flows, forms, consistency and accessibility, led by hallmark.
- **Proposals:** they made 82 proposals (A 28, B 27, C 27). Duplicates were merged into 67 ballot items (`BALLOT.md`).
- **Vote:** each reviewer voted on every item, their own included. A change is **kept only when at least 2 of the 3 agree.** A "Part" vote (agree with an amendment) counts as agreement with the part it names.
- **Result:** 65 kept and 2 rejected.
- **Checks on the facts:** four of the reviewers' claims were checked against the code, and all held:
  - the website's serif headings fall back to Times;
  - the footer has dead `#` links;
  - the app's reduce-motion switch is ignored by most components;
  - meeting organisers can't answer their own invitation.

**Files in this folder:**
- `BRIEF.md`: what the reviewers were told.
- `proposals-A.md`, `proposals-B.md`, `proposals-C.md`: the full text of every proposal, with where, problem, change, why and effort.
- `BALLOT.md`: the merged list of 67 items.
- `votes-A.md`, `votes-B.md`, `votes-C.md`: each vote with its reason.

## Rejected

- **U-16, "congregation" for members and "branch" for staff:** 0 of 3. Everyone chose **U-15, "branch" everywhere**, instead. One word across all surfaces, matching Find a Branch and the existing URLs.
- **U-67, swipe between months in the events calendar:** 0 of 3, including its author. The arrows already work, and a sideways swipe risks clashing with Android's back gesture.

## Kept, with the conditions the votes attached

- **U-5, copy rewrite:** use "branch", never "congregation". Don't put invented facts in default copy (no made-up service times). Two reviewers set these conditions.
- **U-10, dark mode colours:** kept as written (2 full agrees). B objected to making the app's dark-mode primary buttons ivory and preferred a lighter crest navy. Worth a look when it's built.
- **U-23, carousel entrance:** kept as written. A would remove the slow hero zoom (`hero-drift`) entirely rather than keep it at 1.03.
- **U-38, filters that apply themselves:** kept (2 of 3). B's warning must be built in:
  - never navigate on keyboard arrow input in a select (WCAG 3.2.2);
  - keep one request per change, not per keystroke.
- **U-59, pull-to-refresh:** kept as written. C would accept only the smoother indicator and the clear result, without adding the gesture to every tab. Keep the visible refresh button either way.

## Kept changes, ranked

Ranked by the master reviewer for building order: broken or misleading things first, then what makes the product look generic, then workflows, then polish. Effort sizes are in the proposals.

### Tier 1: broken, misleading or inaccessible (do first)
- **U-2:** website serif headings fall back to Times (font names don't match `next/font/local`).
- **U-1:** website content stays hidden until scrolled into view.
- **U-7:** footer dead links, repeated Home, wrong copyright holder.
- **U-14:** church name capitalised wrongly ("Church In Zambia").
- **U-15:** "branch" everywhere (first-run search says "congregation"), with first-run's branch list capped so Continue stays on screen.
- **U-33:** the organiser is told to answer an invitation but has no way to.
- **U-43:** dashboard copy that points at things that aren't there.
- **U-53:** the app's Reduce motion switch is ignored by most components.
- **U-46:** the event sheet's icons break onto their own lines, leaving dangling separators.
- **U-21:** muted text below contrast standards on all surfaces.
- **U-26:** off-canvas menus aren't keyboard or screen-reader safe.
- **U-57, U-58:** sheets and pages don't manage focus. The sheet has no close button.
- **U-51:** bottom sheets can't scroll long content.
- **U-64:** "Delete my information" needs a proper confirmation.

### Tier 2: what makes it look generic or AI-made
- **U-3:** one type system everywhere: Newsreader + Libre Franklin.
- **U-4:** no coloured italic word in every heading, and no generic headlines.
- **U-5:** plain church English in the default copy, with the conditions above.
- **U-11:** no tracked-capitals eyebrows. Labels are red rubrics in sentence case.
- **U-6:** the "Which branch are you from?" card becomes an inline strip.
- **U-8:** the hero gets a real subject.
- **U-9:** an opaque header with no pill nav.
- **U-10:** no lavender or violet drift.
- **U-20:** no grain overlay or decorative quote mark.
- **U-22:** one quiet hover rule.
- **U-23:** a simpler carousel entrance.
- **U-18:** no pulsing live dot.
- **U-17:** the sermons page leads with the latest sermon.
- **U-19:** About reads as a page, not as cards.
- **U-13:** one event shape on web and app.
- **U-12:** one date format, en-GB.
- **U-48:** the home blessing is Scripture, with its reference.
- **App motion:**
  - **U-50:** no gyroscope tilt;
  - **U-52:** no title morphs;
  - **U-55:** no launch ceremony on repeat launches;
  - **U-56:** no per-row list entrances;
  - **U-60:** no bounce on utility motion.
- **U-47:** smallest app text 13px, with larger tab labels.

### Tier 3: dashboard workflows
- **U-44:** a home that leads with today's work.
- **U-31:** "Needs your attention" in words.
- **U-34:** one branch hub instead of Branch content plus Pages.
- **U-37:** a standard page header, back link and form shell.
- **U-36:** one primary button per view.
- **U-40:** empty states that say what to do next.
- **U-29:** Hymns admin rebuilt in the dashboard's own patterns.
- **U-30:** change history as sentences about people.
- **U-35:** church structure as one table.
- **U-41:** names first when adding someone.
- **U-42:** move up and down instead of "Order 0".
- **U-38:** filters apply themselves, with the condition above.
- **U-39:** loading progress on slow connections.
- **U-45:** staged upload progress.
- **U-32:** the sticky save bar stays off the last field.

### Tier 4: polish
- **U-27:** Find a Branch search on the first screen.
- **U-28:** a labelled theme switch.
- **U-25:** calm contact-form feedback.
- **U-24:** project progress animates once.
- **App:**
  - **U-49:** one Favourites empty message;
  - **U-54:** no skeleton flicker under reduced motion;
  - **U-59:** pull-to-refresh;
  - **U-61:** a snackbar with Undo;
  - **U-62:** an Add to calendar result;
  - **U-63:** the first tap on a lazy page responds at once;
  - **U-65:** number-first hymn search;
  - **U-66:** one saved-copy wording.

## Every vote

"Yes" means agree, "Part" means agree with an amendment, and "No" means disagree. The reasons are in `votes-*.md`.

| Item | Change (sources) | A | B | C | Result |
|---|---|---|---|---|---|
| U-1 | Stop hiding website content behind scroll reveal (A-5, B-2, C-1) | Yes | Yes | Yes | Kept |
| U-2 | Fix the serif that silently falls back to Times (A-1) | Yes | Yes | Yes | Kept |
| U-3 | One type system on all three surfaces: Newsreader + Libre Franklin on website and dashboard (A-2, C-9) | Yes | Yes | Yes | Kept |
| U-4 | Stop the coloured italic word in every heading, and replace generic headline copy (A-3, C-8) | Yes | Yes | Yes | Kept |
| U-5 | Rewrite the website's default copy in plain church English (A-4) | Part | Part | Yes | Kept |
| U-6 | Move the floating "Which branch are you from?" card out of the content into an inline strip (A-6, C-4) | Yes | Yes | Yes | Kept |
| U-7 | Fix and tidy the website footer: dead links, repeated Home, copyright (A-7, C-25) | Yes | Yes | Yes | Kept |
| U-8 | Give the home hero a real subject: a photograph or the one fact people come for (A-8) | Yes | Yes | Yes | Kept |
| U-9 | Opaque website header, drop the pill nav (A-9) | Yes | Yes | Yes | Kept |
| U-10 | Remove the lavender/violet drift in dark mode and accents (A-10) | Yes | Part | Yes | Kept |
| U-11 | Retire tracked-capitals eyebrows; labels as red rubrics in sentence case; sentence case for every label, button and heading (A-11, A-25, C-7) | Yes | Yes | Yes | Kept |
| U-12 | One date and time format, en-GB, no dashes, everywhere (A-14, C-12) | Yes | Yes | Yes | Kept |
| U-13 | One event shape on web and app: date-led rows, no empty picture boxes (A-13) | Yes | Yes | Yes | Kept |
| U-14 | Correct the church's name everywhere: "Uniting Presbyterian Church in Zambia" (from A-17) | Yes | Yes | Yes | Kept |
| U-15 | Members' word for a local church: "branch" everywhere (C-24, including its capped branch list in first run) | Yes | Yes | Yes | Kept |
| U-16 | Members' word for a local church: "congregation" on website and app, "branch" only in the dashboard (A-17). U-15 and U-16 conflict; vote agree on at most one of them. | No | No | No | Rejected |
| U-17 | Sermons page leads with the latest sermon; quiet the "No Live Stream Currently" banner (A-22, C-10) | Yes | Yes | Yes | Kept |
| U-18 | Stop the pulsing "live" dot (B-17) | Yes | Yes | Yes | Kept |
| U-19 | Lay out About as reading, not two mismatched cards (A-23) | Yes | Yes | Yes | Kept |
| U-20 | Remove the grain overlay and the decorative quote mark (A-24) | Yes | Yes | Yes | Kept |
| U-21 | Fix muted/meta text contrast on all three surfaces (A-28, C-6) | Yes | Yes | Yes | Kept |
| U-22 | Replace the lift-everything hover with one quiet rule (B-16) | Yes | Yes | Yes | Kept |
| U-23 | Simplify the banner carousel's text entrance (B-18) | Part | Yes | Yes | Kept |
| U-24 | Animate project progress with transform, once (B-19) | Yes | Yes | Yes | Kept |
| U-25 | Calm, accessible feedback on the contact form (B-20) | Yes | Yes | Yes | Kept |
| U-26 | Make the off-canvas menus keyboard and screen-reader safe (B-8, website and dashboard) | Yes | Yes | Yes | Kept |
| U-27 | Put the Find a Branch search on the first screen (C-11) | Yes | Yes | Yes | Kept |
| U-28 | Label the theme switch on the website (C-26) | Yes | Yes | Yes | Kept |
| U-29 | Rebuild the Hymns admin in the dashboard's own patterns (A-18, C-2) | Yes | Yes | Yes | Kept |
| U-30 | Change history as sentences about people (A-19, C-13) | Yes | Yes | Yes | Kept |
| U-31 | "Needs your attention" in words, not coloured dots (A-20) | Yes | Yes | Yes | Kept |
| U-32 | Keep the sticky save bar off the last field (A-21) | Yes | Yes | Yes | Kept |
| U-33 | Let the organiser answer their own invitation (C-3) | Yes | Yes | Yes | Kept |
| U-34 | One branch hub instead of "Branch content" plus "Pages" (C-5) | Yes | Yes | Yes | Kept |
| U-35 | Church structure as one table, not five tall cards (C-14) | Yes | Yes | Yes | Kept |
| U-36 | One primary button per view (C-15) | Yes | Yes | Yes | Kept |
| U-37 | Standard page header, back link and form shell (C-16) | Yes | Yes | Yes | Kept |
| U-38 | Filters apply themselves (C-17) | Yes | No | Yes | Kept |
| U-39 | Show progress while loading on a slow connection (C-18) | Yes | Yes | Yes | Kept |
| U-40 | Empty states that say what to do next (C-19) | Yes | Yes | Yes | Kept |
| U-41 | Add-someone: names first, username suggested (C-20) | Yes | Yes | Yes | Kept |
| U-42 | Replace "Order 0" with move up and down (C-21) | Yes | Yes | Yes | Kept |
| U-43 | Fix copy that points at things that are not there (C-22) | Yes | Yes | Yes | Kept |
| U-44 | A dashboard home that leads with today's work (C-27) | Yes | Yes | Yes | Kept |
| U-45 | Staged progress for uploads (B-22) | Yes | Yes | Yes | Kept |
| U-46 | Fix the event sheet's meta line: icons and text on one line, no dangling separators (A-15, B-15, C-23) | Yes | Yes | Yes | Kept |
| U-47 | Raise the smallest text to 13px, including larger tab labels (A-12, B-24) | Yes | Yes | Yes | Kept |
| U-48 | Let the home blessing be Scripture, with its reference (A-16) | Yes | Yes | Yes | Kept |
| U-49 | Collapse the Favourites empty state into one message (A-26) | Yes | Yes | Yes | Kept |
| U-50 | Drop the gyroscope tilt on the crest and hymn books (A-27) | Yes | Yes | Yes | Kept |
| U-51 | Bottom sheets scroll, and drag only from the handle (B-1) | Yes | Yes | Yes | Kept |
| U-52 | Remove the shared-title morphs between lists and detail views (B-3) | Yes | Yes | Yes | Kept |
| U-53 | Make the in-app "Reduce motion" switch actually reduce motion (B-4) | Yes | Yes | Yes | Kept |
| U-54 | Stop skeletons and spinners flickering under reduced motion (B-5) | Yes | Yes | Yes | Kept |
| U-55 | Cut the launch ceremony to nothing on repeat launches (B-6) | Yes | Yes | Yes | Kept |
| U-56 | Remove per-row entrance animation from every list (B-7) | Yes | Yes | Yes | Kept |
| U-57 | Sheet gets a close button and a real focus trap (B-9) | Yes | Yes | Yes | Kept |
| U-58 | Move focus into pages when they open and back when they close (B-10) | Yes | Yes | Yes | Kept |
| U-59 | Real pull-to-refresh gesture on every content tab (B-11) | Yes | Yes | Part | Kept |
| U-60 | Take the bounce out of utility motion; calm the tab change (B-12) | Yes | Yes | Yes | Kept |
| U-61 | One calm snackbar, with Undo for removing favourites (B-13) | Yes | Yes | Yes | Kept |
| U-62 | Progress and a clear result for "Add to calendar" (B-14) | Yes | Yes | Yes | Kept |
| U-63 | First tap on a lazy page responds at once (B-21) | Yes | Yes | Yes | Kept |
| U-64 | Proper confirmation for "Delete my information" (B-23) | Yes | Yes | Yes | Kept |
| U-65 | Number-first hymn search with the right keyboard (B-25) | Yes | Yes | Yes | Kept |
| U-66 | One way of saying "saved copy" across all tabs (B-26) | Yes | Yes | Yes | Kept |
| U-67 | Swipe between months in the events calendar (B-27) | No | No | No | Rejected |
