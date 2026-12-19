# T39 report: the Bible tab, and Events behind a calendar button on Today

## Result

- **The tabs** are now Today, Bible, Sermons and hymns, Give.
- **Events** opens from a calendar button at the top of Today, to the left of the initial. A red
  badge counts the coming events the member hasn't seen yet. Opening Events, or the event
  itself, clears it.
- **The Bible tab** is a full reader: one chapter at a time in paragraphs, the list of books
  with search and a chapter grid, Previous and Next across books, a switch between the Bibles in
  the app, and marking verses to share them. It opens where the member left off and works
  without the internet.
- **The texts are not in yet.** The owner will send English, Chichewa and Chitumbuka. Until then
  the tab says "The Bible is on its way". Adding one is a single command that reads USFM files or
  a spreadsheet (see `docs/tasks/T39-bible-and-events.md`). The church needs permission to
  publish each translation.
- The new words are in Tumbuka, Chewa and Nyanja too (19 texts), drafts like the rest of T38.

## Tests

- **App checks** (`npm run check`): 268 tests pass (13 new), the type check is clean and lint is
  clean.
- **The new tests** cover the 66 books, book codes from names ("II Kings", "Psalm"), which Bible
  opens for each language, keeping the place inside the Bible, Previous and Next across books
  and at both ends, finding books by their own or English names, verse references ("John 3:16,
  18-19") and the words shared, reading USFM (headings, paragraphs, poetry, footnotes and cross
  references removed, word markup kept as words), reading a spreadsheet (quotes, tabs, book
  names, headings, unknown books listed), the script adding, listing and removing a Bible, the
  app's index matching what the script writes, counting new events, the "9+" badge, and seen
  events being kept to 400 and cleared by "Delete my information".

## End-to-end test

Built the app for the web with two test Bibles (a few chapters of the King James Version as USFM
files, and a small spreadsheet marked as Chichewa), against a stand-in for the church's server
with three Kabwata events. Drove it in Chromium at phone size. **51 checks, all passing.** Then
built it again exactly as it ships (no Bible) for the empty state: **6 checks, all passing.**
The test Bibles are not in the repository.

**Tabs and events:**
- After the first run, the tabs read Today, Bible, Sermons and hymns, Give.
- The calendar button sits left of the initial and says "Events, 2 new events" with a 2 on the
  badge; the event that is already past is not counted.
- It opens Events (with a back button and no tab bar); the calendar view still works. Back on
  Today the badge is gone, and stays gone after a restart.
- When the branch publishes another event, a member who had seen the first two sees "Events,
  1 new event". Opening that event from Today clears the badge.

**The Bible:**
- Opens at John 1 in the King James Version, with its heading and verses in a paragraph, and the
  English and Chichewa switch underneath.
- Next and Previous move through John and across to Psalms; there is no Next at the last
  chapter.
- Books shows the Old and New Testament with John open at its chapters. "psa" finds Psalms
  only; "zzz" says no book matches. Psalms 23 opens with "A Psalm of David." as its heading.
- Marking verses 1 and 2 shows "Psalms 23:1-2". Share gives the verses, then "Psalms 23:1-2
  (KJV)", and the marks clear. One verse can be marked, and the clear button works.
- A chapter missing from the Bible's file says "This chapter isn't in this Bible".
- Switching to the Chichewa test Bible, where Psalms isn't, opens John instead. A reload opens
  the same Bible and place.
- A member using the app in Nyanja, with nothing saved, opens the Chichewa Bible, and the tab,
  Books page and search are in Nyanja.

**Looks:** screenshots at 412 px in light and 360 px in dark with reduce motion, in English and
Tumbuka (the longest tab names). The tab names fit, the badge sits on the button's corner, and
the share bar fits at 360 px. No errors on any page.

## Fixed on the way

- The Android emulator walk (`scripts/android_smoke.py`) had not been updated for T38's language
  step, so it would have stopped at the first screen. It now chooses English first, taps the
  new tabs, and opens Events from Today.
