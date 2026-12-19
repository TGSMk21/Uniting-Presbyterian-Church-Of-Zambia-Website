# T39: the Bible tab, and Events behind a calendar button on Today

Asked for by the owner on 19 December 2026: "remove the events from the bottom bar and instead
replace it with the bible. Events will now be a calendar icon that sits to the left of the
profile icon with a badge notification when there's a new event. The bible will be in English,
Chewa and Tumbuka that I will provide later. So on the bottom bar the bible should come before
the sermons and hymns."

## What members see

**The tabs** are now Today, Bible, Sermons and hymns, Give.

**Events** opens from a calendar button at the top of Today, to the left of the member's
initial. It is the same Events page as before (Coming up and Calendar), now with a back button.

**The badge** on the calendar button is a small red count of events the member hasn't seen yet,
from today on ("9+" past nine). Past events never count.
- Opening Events counts everything on it as seen, and the badge goes.
- Opening one event (from Today's Coming up, or from a notification) counts that event as seen.
- The badge counts the events the app has fetched. It checks for new ones when Today opens or
  the member comes back to the app (at most every 15 minutes, to save data), and whenever they
  pull Today down to refresh. A notification about a new event (T35) arrives straight away.
- The first time after this update, every coming event counts as new, so members find the new
  button.
- For screen readers the button says "Events, 2 new events", or "Events" with none.

**The Bible tab** opens one chapter at a time, where the member left off (John 1 the first
time).
- At the top: the Bible's name, then the book and chapter. Tapping them opens **Books**: the
  Old and New Testament, a "Find a book" field (it finds the Bible's own names and the English
  ones), and each book's chapters as a grid.
- When the app has more than one Bible, a switch under the title moves between them (English,
  Chichewa, Chitumbuka). The member's choice is kept. With no choice yet, the Bible in the app's
  language opens; Nyanja readers get Chichewa; anyone else gets English.
- The text reads in paragraphs, with headings and small verse numbers. Poetry starts each line
  afresh.
- Tapping verses marks them. A bar appears with the reference ("Psalms 23:1-2"), **Share** and
  a button to clear the marks. Sharing sends the verses, then the reference and the Bible's
  short name.
- **Previous** and **Next** at the end of the chapter cross from book to book.
- Everything is in the app, so it works without the internet.

**Until the church adds the texts**, the Bible tab says "The Bible is on its way" and that it
will come in English, Chichewa and Chitumbuka.

## How it works

- `mobile/src/app/(tabs)/bible.tsx` is the reader, `mobile/src/app/bible-books.tsx` the list of
  books, and `mobile/src/state/bible.tsx` keeps the place (`upcz.bible` on the phone).
- `mobile/src/lib/bible.js` holds the 66 books, choosing the Bible, moving between chapters,
  finding books, verse references, and reading USFM files and spreadsheets.
- The texts are in `mobile/src/data/bible/<code>/`, one small file per book, listed by
  `mobile/src/data/bible/index.js`. A book is loaded only when it is opened. A whole Bible adds
  roughly 1 to 2 MB to the app download.
- Events moved from `(tabs)/events.tsx` to `src/app/events.tsx`. The events seen are kept on the
  phone as `upcz.seenEvents` (the last 400). `EventsButton` (in `ui/Bits.tsx`) draws the button
  and badge; `newEvents` and `badgeText` (in `lib/events.js`) count.
- "Delete my information" clears the seen events and the reading place, like the rest.

## Adding a Bible (for whoever builds the app)

```bash
cd mobile
node scripts/bible.mjs add <file or folder> --code chewa --name "Buku Lopatulika" --short BL --language chewa
```

- **USFM** (what Bible societies use): a folder of `.usfm` or `.sfm` files, one per book. The
  book names come from each file's `\toc2` or `\h` line. Footnotes and cross references are
  left out.
- **A spreadsheet** saved as `.csv` (or tab-separated): one row per verse, with the columns
  `book`, `chapter`, `verse` and `text`. `book` can be the code (JHN) or the English name (John).
  Add `book_name` for the name in the Bible's language, and `heading` for a heading before that
  verse.
- `--language` is the app language the Bible belongs to: `en`, `tumbuka`, `chewa` and so on.
- The script says how many books and chapters it found and lists anything to check (a book it
  didn't recognise, chapters with no verses).
- `node scripts/bible.mjs list` shows what is in the app; `remove <code>` takes one out.
- Then run `npm run check` and build the app as usual.

## For the owner

1. **Send the three Bibles**: English, Chichewa and Chitumbuka. USFM files are best (ask the
   Bible Society of Zambia or Malawi for them); a spreadsheet with one verse per row works too.
2. **Make sure the church may publish each one in the app.** Most modern translations belong to
   a Bible society, and putting them in an app usually needs written permission. The King James
   Version and the World English Bible are free to use, if a free English Bible is wanted.
3. Say which **English** translation it should be, and the short name to show when verses are
   shared (for example KJV or NIV).
