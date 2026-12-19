# T38 report: the app in members' own languages

## Result

Members choose their language the first time the app opens, before anything else, and can
change it at any time under **You**, **Language**. The order is English, Chitumbuka, Chichewa,
Chinyanja, then Ichibemba, Chitonga, Silozi, Kikaonde, Chilunda and Luvale.

- **Tumbuka, Chewa and Nyanja** cover every member text in the app (326 texts), with their own
  month and day names. These are drafts that a native speaker should read (see "For the owner" in
  `docs/tasks/T38-app-languages.md`).
- **Bemba** has a start (about 30 texts, 9%, plus months and days). **Tonga, Lozi, Kaonde, Lunda
  and Luvale** are listed and say "Not translated yet, shown in English". Anything not yet
  translated shows in English.
- The whole app changes at once when the language changes. What the branch writes, server
  messages, the church's name and the staff screens stay as they are.
- `docs/translations/app-words.csv` is the sheet for translators, made by `npm run words`.

## Tests

- **App checks** (`npm run check`): 255 tests pass (12 new for languages, and the "Delete my
  information" test now checks the language is kept), the type check is clean and lint is clean.
- **The language tests** check the order of the list, falling back to English, one and many,
  English dates matching the old ones exactly, dates in Chewa, the greeting in Chewa, that the
  word list is up to date, that every catalog word is used by the app and keeps its
  placeholders, the shape of each month and day list, and how much of each language is done.

## End-to-end test

Built the app for the web and drove it in Chromium at phone size. The server address was
deliberately unreachable, so the offline states were covered too. **53 checks, all passing.**

**First open:**
- After the crest, "Choose your language" comes first, in English, with all ten languages in the
  right order and each one's English name and note.
- Choosing Chichewa changes the page at once ("Sankhani chilankhulo chanu"), and the row is
  marked as chosen for screen readers.
- Continue leads to the hello and name steps in Chewa, then the branch step. Back from hello
  returns to the language step.

**Using the app in Chewa:**
- Today greets in Chewa, the tabs read Lero, Maulaliki ndi nyimbo, Zochitika and Perekani, and
  the offline note is in Chewa.
- Events shows the calendar with Chewa month and day names.
- Give and You are in Chewa, and You shows Language as Chichewa.

**Changing language:**
- Under You, choosing Chitumbuka changes every screen at once, including the tabs. Back to
  English, everything reads as before T38.
- Choosing Chinyanja and reloading the page keeps Nyanja, with no flash of English.
- "Delete my information" clears the name, branch and the rest, but the next start is still in
  Nyanja.
- A member who had finished the first run before T38 is not asked, and stays in English.

**Looks:** screenshots at 360 px wide in light and dark, with reduce motion, in Tumbuka (the
longest words) and English. Nothing is cut off and the tab names fit.

## Fixed on the way

- On the web, the chosen row in the branch and language lists was not announced as chosen.
  Both lists now set `aria-checked` as well.
