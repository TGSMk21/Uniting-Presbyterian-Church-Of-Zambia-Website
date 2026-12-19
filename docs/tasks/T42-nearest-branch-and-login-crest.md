# T42: the nearest branch in the app, and the crest on the staff sign-in

The owner asked (19 December 2026):

- that people choosing their branch in the app can ask for the nearest one, as they can on the
  website's Find a branch page, on the first open as well as scrolling the list;
- that the crest on the staff sign-in page looks right, with the words under it wrapped.

## The nearest branch in the app

**Where:** the branch step of the first open (`src/app/welcome.tsx`) and You → Your branch
(`src/app/profile.tsx`). Not on Give or in the staff branch pickers, where people pick a branch
for a reason other than where they are.

**How it works:**

1. The branch list from the server now keeps each branch's map point (`lat` and `lng`, or
   `latitude` and `longitude`). Missing, broken, out of range and 0, 0 points are left out
   (`mapPoint` in `src/lib/api.js`). The built-in list used with no internet has the real points,
   so the button works on a first open with no data.
2. Tapping "Find the nearest branch to me" (`src/platform/location.ts`, `findMe`):
   - asks Android for location while the app is in use, only now;
   - if the phone's location is off, says so;
   - uses a position from the last 5 minutes if the phone has one, or asks for a fresh one
     (balanced accuracy, up to 15 seconds).
3. The distance to each branch is worked out on the phone (`src/lib/nearest.js`, great-circle
   kilometres). The nearest branch is chosen; the list is sorted nearest first, with branches
   that have no map point at the end in their usual order.
4. The member can still choose any other branch. Searching keeps the nearest-first order.

**Words** (translated into Chitumbuka, Chichewa and Chinyanja as drafts for review):

| When | What the app says |
| --- | --- |
| The button | Find the nearest branch to me / Finding you… |
| Found | Nearest to you, the branch, "About 3 km away" or "Under 1 km away" |
| Refused | Location is off for UPCZ, so we can't find the nearest branch. You can choose yours from the list. |
| Refused for good | Location is off for UPCZ. Turn it on in your phone's settings, or choose your branch from the list. (with "Open settings") |
| Phone's location off | Your phone's location is turned off. Turn it on and try again, or choose your branch from the list. |
| No position in time | We couldn't find where you are just now. Please try again, or choose your branch from the list. |
| No branch on the map | None of the branches has a place on the map yet. Please choose yours from the list. |

**Privacy:** the position never leaves the phone and is not saved. Background location is in
`blockedPermissions` in `app.config.js`, and the `expo-location` plugin is set with every
background and foreground-service option off. The website's privacy policy has a "Finding the
nearest branch" section, and `mobile/RELEASE.md` says how to answer Play's data safety form
(location not collected).

## The crest on the staff sign-in

The sign-in cards (sign in, ask for access, set a password and the app hand-over) used the
crest with the motto "Nec tamen consumebatur" on one line, wider than the crest. `.dash-card-crest`
in `app/dashboard/dashboard.css` now puts the motto on two short lines, as in the site's header
and footer. "Ask for access" under the form no longer breaks across lines on a phone.

## Files

- App: `src/lib/nearest.js`, `src/platform/location.ts`, `src/ui/BranchList.tsx`,
  `src/lib/api.js`, `src/state/app.tsx`, `src/app/welcome.tsx`, `src/app/profile.tsx`,
  `src/ui/icons.ts`, `app.config.js`, the three translation catalogs, `tests/nearest.test.mjs`.
- Website: `app/dashboard/dashboard.css`, `app/(national)/privacy/page.js`,
  `tests/crestLogo.test.mjs`.

## How it was checked

See `docs/tasks/reports/T42-report.md`.
