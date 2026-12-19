# T38: the app in members' own languages

Asked for by the owner on 19 December 2026: "the multi language, where the user chooses there
prefered language right at the beginning i.e when they open the app for the first time and the
languages should be English, Tumbuka, Chewa, nyanja and then the other languages".

## What members see

**The first time the app opens**, after the crest, the first question is "Choose your language".
The list is in this order:

| Language | Shown as | Words |
| --- | --- | --- |
| English | English | All |
| Tumbuka | Chitumbuka | All, a draft for a native speaker to check |
| Chewa | Chichewa | All, a draft for a native speaker to check |
| Nyanja | Chinyanja | All, a draft for a native speaker to check (Zambian forms over the Chewa words) |
| Bemba | Ichibemba | About 30 of the most used words, the months and the days; the rest in English |
| Tonga | Chitonga | Not translated yet, shown in English |
| Lozi | Silozi | Not translated yet, shown in English |
| Kaonde | Kikaonde | Not translated yet, shown in English |
| Lunda | Chilunda | Not translated yet, shown in English |
| Luvale | Luvale | Not translated yet, shown in English |

Each language shows its own name first, then the English name. A language with gaps says so
under its name ("Partly translated, the rest in English" or "Not translated yet, shown in
English"), so nobody is surprised. Choosing one changes the page at once, before Continue, so
the member can see what they chose. The rest of the first run (hello, name, branch) is then in
that language.

**Later**, You has a **Language** row (before Appearance) showing the chosen language. It opens
the same list. The whole app changes straight away, with no restart.

**What is translated:** every member screen and its buttons, labels, empty states, error
messages, the tab names, the greeting on Today, dates (month and day names come from our own
lists, because Android's date names don't include Zambian languages), giving, reminders and the
explanations in You.

**What stays as it is:**
- What the branch writes: sermons, daily messages, notices, events and hymns stay in the
  language they were written in. The Language page says so.
- Messages from the server (for example a payment refused by the network) stay in English.
- The church's name and the hymnbook titles.
- The staff screens. Staff work in English, as the dashboard does.

**Existing members** who had already finished the first run are not asked again. They stay in
English and can change it under You. The chosen language is kept when a member uses "Delete my
information", so the next start is still in their language.

## How it works

- `mobile/src/lib/i18n/index.js` holds the list of languages, the current language and the
  helpers. The English text is the key, so English needs no catalog, and any word missing from a
  language falls back to English.
  - `t("Text", { name })` translates and fills `{placeholders}`.
  - `tn(count, "1 hymn", "{count} hymns")` picks one or many.
  - `msg("Text")` marks a text kept in a list or constant, which is translated where it is shown.
  - `formatDate(value, style)` writes dates with the language's own month and day names.
- `mobile/src/lib/i18n/catalogs/<language>.js` holds each language's words, months and days.
- `mobile/src/state/language.tsx` reads the saved choice before the first frame (so there is no
  flash of English), and `useT()` gives screens a `t` that redraws them when the language changes.
- The choice is saved on the phone as `upcz.language`. It is never sent to the server.

## Adding or changing words

1. Write new member text through `t()`, `tn()` or `msg()`.
2. Run `npm run words` in `mobile/`. It updates the word list (`src/lib/i18n/keys.js`) and the
   translators' sheet (`docs/translations/app-words.csv`). The tests fail if the list is out of
   date.
3. Add the word to each catalog, or leave it for the translators: until then it shows in English.

The tests check that every catalog word is one the app uses, that each keeps the English
placeholders, and that Tumbuka, Chewa and Nyanja cover every word.

## For the owner

1. **Have a native speaker read the Tumbuka, Chewa and Nyanja words.** They are careful drafts,
   not checked by a speaker. The easiest way is the sheet `docs/translations/app-words.csv`
   (opens in Excel or Google Sheets), one row per text, one column per language. Corrections can
   go straight in the sheet.
2. **Translators for Bemba, Tonga, Lozi, Kaonde, Lunda and Luvale** fill their column of the same
   sheet. Each finished column is copied into the app's catalog in the next task, and the
   language's note under its name goes away.
3. The Bible in English, Chewa and Tumbuka comes in T39, from the texts the owner provides.
