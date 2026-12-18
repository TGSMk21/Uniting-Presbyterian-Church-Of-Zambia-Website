# How the UPCZ app looks and moves

The app is React Native with Expo. This page is the short version of the design, so a change
can be checked against it. The reasoning is in `docs/tasks/T25-app-redesign.md` and
`docs/tasks/T26-app-on-the-phone.md` (which made it quieter and flatter after testing on a phone).
The full guide for the app, the website and the dashboard, with every token and component, is
`docs/design/UI-UX.md`.

## The idea

Quiet and flat, like a well made reading app: warm paper, plain ink, a calm serif for headings
and nothing that doesn't carry meaning. The crest and its motto, NEC TAMEN CONSUMEBATUR, appear
as in the website's top bar: the crest, with the motto small on two lines beneath it. Navy for
the verse and the hymnbooks; red only for small things (a date, a verse number, an unread mark).

## Type

| Use | Face | Where |
| --- | --- | --- |
| Display | Newsreader 500 | Page titles, the greeting, hymn and message titles, amounts |
| Motto | Cormorant Garamond 700, capitals, 8 to 12 points | Under the crest only, as on the website |
| Reading | Newsreader 400 and italic | Daily messages, hymns, notices, the verse |
| Interface | Hanken Grotesk 400, 500, 600 | Buttons, rows, labels, the tab bar |

Large text is set tighter and small text slightly looser (`src/ui/tokens.ts`). Headings use
lining figures. Labels are sentence case, never spaced capitals. Text grows with the phone's
text size up to 1.6 times; the hymn reader has its own size control, remembered on the phone.

## Colour

| Token | Light | Dark |
| --- | --- | --- |
| Paper (page) | `#F6F3ED` | `#1B1A17` (warm charcoal, not blue-black) |
| Surface (cards) | `#FFFFFF` | `#252420` |
| Ink | `#1C1B18` | `#EEEBE4` |
| Navy | `#182868` | |
| Deep (verse card, hymnbooks) | `#182868` | `#1D2A66` |
| Red | `#C62828` | `#E0675C` |

Cards are flat: a hairline edge and 18 point corners, no shadows.

## Bars and depth

No glass. The tab bar is four filled icons on the page's own paper, each with its name
underneath to help people find their way, and a soft rounded pill behind the current icon (as in
the Claude app). Each tab is as wide as its name needs, so "Sermons and hymns" is never cut.
Sermons and hymns has its own icon, traced from the owner's drawing of an open book with a
music note (`src/ui/HymnBookIcon.tsx`); the other three are Phosphor's filled icons. Each page's header gets a
hairline once content scrolls under it. (The frosted blur of T25 closed the app on
phones and was removed.) Event details open in a sheet over the list.

## The opening

Every time the app starts, the splash shows plain paper and the opening draws the crest in at
once (`src/ui/Opening.tsx`): a pen traces the cross, the navy flames rise, the red flames sweep
up, the cross fills and the motto appears beneath. Meanwhile the app loads underneath. When both
are done (about two seconds), the crest fades first and then the paper clears to the page, so
the crest never floats over content. With reduce motion the crest simply appears and fades.

## Motion

Springs described by response and damping ratio, as Apple does (`spring()` in `tokens.ts`):

| Spring | Response | Damping | For |
| --- | --- | --- | --- |
| default | 0.35 s | 1 | Settling, the segmented control |
| press | 0.18 s | 1 | Press down to 0.97 on touch, before release |
| snap | 0.3 s | 0.86 | Only after a gesture with momentum |

Sections rise into place once, 60 ms apart. Reduce motion (the phone's setting or the app's own
switch in You) turns movement into short fades. Touch feedback uses Android's own haptics for a
tab, a toggle, a gift received and a warning, and nowhere else.

## Testing on Android

Every APK built by CI is installed on an Android emulator and walked through by
`scripts/android_smoke.py`: first run, every tab, the main pages and a reopen. The build fails
if the app closes anywhere, and the screenshots are kept with the run.

The app turns off Android's GWP-ASan memory sampler (`plugins/withNoGwpAsan.js`). On Android 14
it can kill a Hermes app at random while tracing a stack; the device test caught it once.

## Navigation

Four tabs: Today, Sermons and hymns (sermons, daily messages and the hymnbooks, one at a time),
Events, and Give. Notices are on Today. The initial in the corner of Today opens You: details,
favourites, giving, appearance, reminders, privacy and deleting your information.

## Words

Plain English, sentence case, no exclamation marks, no dashes as punctuation, "branch" never
"congregation", "Uniting Presbyterian Church in Zambia". Error messages say what happened, what
is on screen and what to do. `tests/wording.test.mjs` checks the source for the rules a machine
can check.
