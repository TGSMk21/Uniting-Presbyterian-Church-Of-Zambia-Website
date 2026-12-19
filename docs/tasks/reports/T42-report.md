# T42 report: the nearest branch in the app, and the crest on the staff sign-in

## Result

- **App:** on the first open and in You, "Find the nearest branch to me" sits above the branch
  list. One tap finds the nearest branch, chooses it ("Start with Kabwata") and sorts the list
  nearest first with distances. Members can still scroll, search and choose any branch. Location
  is asked for only on that tap, and the position never leaves the phone.
- **Website:** the crest on the staff sign-in cards has its motto on two lines under it, no wider
  than the crest (102 px, was 173 px).

## Tests

- **App:** `npm run check` passes: 288 tests (7 new in `tests/nearest.test.mjs`), the type check
  and lint. The new tests cover:
  - keeping map points from the server and leaving out missing, broken and 0, 0 ones;
  - the built-in list having a point for every branch (near Cairo Road, Lusaka, the nearest is
    Misisi);
  - great-circle distances, nearest-first order and branches without points last;
  - the words and the problem notes in English and Chichewa;
  - the button only on the first open and in You, location only in the foreground, background
    location blocked;
  - the website's privacy policy describing it.
- **Website:** all 434 tests pass, including a new one for the sign-in crest. Lint has no errors.
- **In a browser:** the app's web build against the real API on a local database with seven
  branches on the map, 13 checks, all passing:
  - someone near Cairo Road who allows location: Kabwata found "About 3 km away", chosen, the list
    nearest first with every distance going up, another branch still choosable, the app opening
    on it, no page errors, and the button in You;
  - someone who refuses: the note, nothing chosen;
  - dark, 360 px wide, in Chichewa, near Kabwe: St Columbus found.
- **Sign-in crest:** screenshots of the sign-in page on a desktop, on a phone and in dark, before
  and after.

## Found and fixed while checking

- The first screenshots looked faded: they were taken during the 200 ms fade-in. Taken again
  after it, the card and note are at full strength.

## Waiting on the owner

- Review the Chitumbuka, Chichewa and Chinyanja drafts for the new words
  (`docs/translations/app-words.csv`).
- Give every branch its map point on the dashboard, so the app (and the website's map) can find
  it. Branches without one are listed last.
- In Play Console's data safety form, answer location as "not collected" (`mobile/RELEASE.md`).
