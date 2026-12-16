# How the UPCZ app looks and moves

The app is React Native with Expo. This page is the short version of the design, so a change
can be checked against it. The full reasoning is in `docs/tasks/T25-app-redesign.md`.

## The idea

A printed order of service, held in the hand. The crest and its motto, NEC TAMEN CONSUMEBATUR,
head the first page exactly as they do on the church's website. Paper, ink and one deep navy;
red only for small things (a date, a verse number, an unread mark). Nothing decorative that
doesn't carry meaning.

## Type

| Use | Face | Where |
| --- | --- | --- |
| Display | Cormorant Garamond 600 | Page titles, the greeting, hymn and message titles, amounts |
| Motto | Cormorant Garamond 700, capitals, wide spacing | Under the crest, as on the website |
| Reading | Newsreader 400 and italic | Daily messages, hymns, notices, the blessing |
| Interface | Hanken Grotesk 400, 500, 600 | Buttons, rows, labels, the tab bar |

Large text is set tighter and small text slightly looser (`src/ui/tokens.ts`). Headings use
lining figures, because Cormorant's old-style 1 reads as an I. Text grows with the phone's
text size up to 1.6 times; the hymn reader has its own size control, remembered on the phone.

## Colour

| Token | Light | Dark |
| --- | --- | --- |
| Paper (page) | `#F6F3ED` | `#08090F` |
| Surface (cards) | `#FFFFFF` | `#13151D` |
| Ink | `#14161F` | `#F2EEE7` |
| Navy | `#182868` | |
| Deep (verse card, hymnbooks) | `#0F1A44` | `#111A40` |
| Red | `#C62828` | `#E5574C` |

Cards have a soft two-layer shadow in light and a hairline edge in dark.

## Material and depth

One frosted material: the floating pill tab bar, and each page's header once content scrolls
under it. On Android the blur reads the page through a blur target (`src/ui/Chrome.tsx`). Event
details open in a sheet over the list, so the list stays in place behind it.

## Motion

Springs described by response and damping ratio, as Apple does (`spring()` in `tokens.ts`):

| Spring | Response | Damping | For |
| --- | --- | --- | --- |
| default | 0.35 s | 1 | Settling, the segmented control, the tab pill |
| press | 0.18 s | 1 | Press down to 0.97 on touch, before release |
| snap | 0.3 s | 0.86 | Only after a gesture with momentum |

Sections rise into place once, 60 ms apart. Reduce motion (the phone's setting or the app's own
switch in You) turns movement into short fades. Touch feedback uses Android's own haptics for a
tab, a toggle, a gift received and a warning, and nowhere else.

## Navigation

Four tabs: Today, Sermons, Events, Hymns. Notices and giving are on Today. The initial in the
corner of Today opens You: details, favourites, giving, appearance, reminders, privacy and
deleting your information.

## Words

Plain English, sentence case, no exclamation marks, no dashes as punctuation, "branch" never
"congregation", "Uniting Presbyterian Church in Zambia". Error messages say what happened, what
is on screen and what to do. `tests/wording.test.mjs` checks the source for the rules a machine
can check.
