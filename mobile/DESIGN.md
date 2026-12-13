# UPCZ App: Design Direction

First approved by the owner on 2026-11-17 (MOBILE_APP_PLAN.md, Phase 0). Redesigned on 2026-12-07 at the owner's request: "professional, original, nothing that looks generated, the logo on the screens". Every screen follows this page. The values live in `src/design/tokens.css` and `src/lib/motion.js`.

## The idea: a well-made church book

The app should feel like the hymnal and the order of service people already hold on Sunday, not like a news app or a template. Each visual device is borrowed from that tradition:

| Device | Where it comes from | Where it's used |
|---|---|---|
| **Red rubrics** | Service books print their directions in red ("rubric" means red ochre) | Every section label: small red capitals |
| **The ribbon marker** | The bookmark ribbon sewn into a Bible | A red ribbon hangs over the open tab and slides between tabs |
| **Hymn-board numbers** | The board at the front of church that shows the hymn numbers | Hymn numbers set large in the serif; the reader opens on a big number |
| **Hymnbooks on a shelf** | The books themselves | The three collections are navy covers with a framed border and the crest |
| **The seal** | A church seal or stamp | The crest on a small paper disc in the top bar, so it keeps its colours at night |
| **Blind stamping** | The crest pressed into a book's cover | The crest's outline, a shade lighter than the navy, in the verse panel and empty video pictures |
| **Ruled pages** | Printed indexes and bulletins | Lists are open rows between fine rules, not boxes |

## Colour

| Role | Light | Dark | Used for |
|---|---|---|---|
| Paper | `#f6f3ec` warm off-white | `#0d1017` deep ink-navy | The background everywhere |
| Surface | `#fffdf8` | `#151a24` | Sheets, inputs, date stamps |
| Ink | `#17191f` | `#ece8df` warm white | Text |
| Navy (crest) | `#1b2a6b` | `#b3c3f2` | Meaning and action: buttons, the selected tab, links |
| Crest panel | `#1b2a6b` | `#1a2558` | Today's verse, hymnbook covers, video panels (always navy) |
| Red (crest) | `#c0322a` | `#ea6b61` | The ribbon, "today", "live", "new" |
| Rubric red | `#b0281f` | `#ef7e74` | Section labels, verse numbers |

- Flat colours only. No gradients, no glows, no purple or pink.
- Red is for small things: labels, the ribbon, a dot. It never fills a large area.
- The crest always keeps its official colours.

## Type

- **Newsreader** (a reading serif with optical sizing) for the greeting, scripture, daily messages, hymns, page titles and list titles that are read rather than scanned. Italic for the blessing under the greeting and for quoted verses.
- **Libre Franklin** (a sturdy newspaper sans) for everything you tap: tabs, buttons, labels, captions. Bundled with the app, so it looks the same on every phone and works offline.
- Large text is set tighter, small text slightly looser, and all sizes are in `rem`, so they grow when the person enlarges text on their phone.

## The screens

- **Top bar:** the crest seal, "UPCZ" and the congregation's name. Once you scroll, the name gives way to the page's name. Favourites, Settings and the profile initial sit on the right.
- **Home:** the date and the church season as a rubric ("Monday 7 December · Second week of Advent"), a large greeting, and a short blessing under it. Then today's verse on the navy panel, the daily message, the latest sermons with their video pictures, and what's coming up with date stamps.
- **Give:** a card under the greeting on Home ("Give your tithe or offering with Mobile Money", with a navy edge, since red is for "today" and "live") and a Give row at the top of Settings. The Give page slides in like Favourites: the form, then "Check your phone", then a receipt that can be shared or saved as a picture (docs/design/GIVING.md).
- **Lists:** open rows between fine rules. Events carry a date stamp (red when it's today, faded when it's past). Sermons carry their video picture. A heart sits beside a row, never on top of it.
- **Reading pages** (a sermon, a message, a hymn) are set like a page: a red rubric, a large serif title, then the text with generous line spacing.
- **Sub-tabs** (Sermons / Daily messages, List / Calendar) are words on a rule with a navy underline, like printed tabs.

## The greeting

The salutation stays plain ("Good morning, Mary."). The variety comes from the blessing under it, which changes with:

- **the time of day** (five parts, twelve or more lines each),
- **Sundays** (lines about worship and gathering),
- **the church year**, worked out on the phone (`src/lib/season.js`): Advent, Christmas, Lent, Holy Week, Easter and Pentecost have their own lines, and Christmas Day, Easter Day, Good Friday, Palm Sunday, Pentecost and New Year's Day have their own salutation,
- **the church's languages**: now and then a morning or afternoon greeting is in Nyanja, Tumbuka or Bemba, with a small note saying what it means. These must be checked by speakers before each release.

Lines are short, plain and scriptural. No exclamation marks, no em dashes, nothing cute.

## Layout and touch

- One main thing per screen, with generous space around it.
- **The five tabs always show their names**, so nothing is hidden behind an icon.
- Pages opened from the top bar slide in from the right and leave the same way. Details (events, announcements) open in a bottom sheet you can drag down.
- Every touch target is at least 48 px. The layout works from a 360 px phone upwards.

## Motion

- **Springs, not timers**, for anything a finger touches. A moving sheet can be grabbed and reversed at any moment.
- The ribbon springs across to the new tab. Buttons respond the moment they're pressed.
- A light tap of vibration only for meaningful moments: changing tab, a sheet snapping closed, saving a favourite.
- **"Reduce motion" means gentle fades instead of movement.** Lighter phones get solid bars instead of frosted glass, and no tilt.

## Signature moments

1. **The opening:** the crest is drawn as a pen line, the navy flames rise, the red flames sweep up, and the cross fills in.
2. **The greeting**, which knows the day, the season and, sometimes, your language.
3. **The hymnbooks**, which tilt gently with the phone.

## What we avoid (so it never looks generated)

- Gradient blobs, glowing cards, glass panels, emoji as icons and generic illustrations.
- Rows of identical rounded cards. Most content sits on the page between rules; only the verse panel and the hymnbooks are solid objects.
- Placeholder-looking empty states: every empty screen says plainly what will appear and how.
- Many competing buttons: one primary action per screen.
