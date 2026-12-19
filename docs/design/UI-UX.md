# UPCZ design guide: the app, the website and the dashboard

This is the working guide for anyone, person or AI agent, who changes what people see or touch
in the UPCZ system. Read it before you change a screen, a page or a component. It tells you which
surface you are on, which tokens and components already exist, the rules each surface follows,
and how to check your change before you hand it over.

The system has three surfaces. Each has its own design language on purpose; do not borrow from
one to style another.

| Surface | Who it is for | Code | Language in one line |
| --- | --- | --- | --- |
| The app | Members, and staff on their phones | `mobile/` (React Native, Expo SDK 58, expo-router) | Quiet and flat: warm paper, ink, the crest's navy, one red |
| The public website | Anyone, members and visitors | `presbyterian-web/app/(national)`, `presbyterian-web/app/[branch]` (Next.js 16) | Warm and dignified: cream, navy, serif headings, gentle reveals |
| The staff dashboard | Staff at a computer or on a phone | `presbyterian-web/app/dashboard` | A calm work tool: neutral surfaces, navy for actions, red only for danger |

Related documents:

- `mobile/DESIGN.md`: the short version of the app's design (kept in step with section 3).
- `docs/tasks/T25-app-redesign.md` and `T26-app-on-the-phone.md`: why the app looks as it does.
- `docs/tasks/README.md`: the rules for task agents.
- `FEATURES.md` (at the repository root): what each surface does, and what is still to be made.
- `presbyterian-web/AGENTS.md`: this Next.js version differs from older ones; read
  `presbyterian-web/node_modules/next/dist/docs/` before writing Next.js code.

---

## 1. Before you start: the checklist

Work through this list for every UI change, however small.

1. **Find the surface.** App, public website or dashboard (table above). Each has its own
   tokens, components and CSS file. Never use a website class in the dashboard or the reverse.
2. **Look for what already exists.** Search the component catalogue for your surface (sections
   3.6, 4.6 and 5.5). Reuse a component or class before writing a new one. If you need something
   new, build it from the existing tokens.
3. **Use tokens, never raw values.** Colours, type, spacing, corners and springs come from the
   token tables. No new colours, no gradients, no glows, no shadows on cards. If a value is not in
   the tokens, you almost certainly do not need it.
4. **Write the words to the house rules** (section 2.2). They are checked by tests.
5. **Cover every state**: loading, empty, error, offline (app), signed out (staff screens),
   no permission, and very long text (a long branch name, a long title).
6. **Check both themes**: light and dark. Every colour must come from a token that has a dark
   value.
7. **Check reduced motion, larger text and a narrow screen** (360 px wide for phones).
8. **Run the tests** for your surface (section 7) and look at a screenshot of the result.

---

## 2. Shared foundations

### 2.1 The church's identity

- **Name:** "Uniting Presbyterian Church in Zambia" (lower-case "in"). Short form: UPCZ.
- **Crest:** the burning bush with a cross, navy and red flames. Motto: NEC TAMEN CONSUMEBATUR,
  always in Cormorant Garamond 700, capitals, small, centred under the crest.
  - App: `mobile/src/ui/Crest.tsx` (`Crest`, `CrestMark`, `MOTTO`, `mottoSize`).
  - Website and dashboard: `presbyterian-web/components/UniversalComponents/crest-logo.js`,
    sized with the CSS variable `--crest-h`.
- **The crest palette.** Colours come only from the crest: navy `#182868` and red `#C62828`, on
  warm paper or cream. No navy-to-red gradients, no glows, no pink. A test enforces this on the
  website (`presbyterian-web/tests/palette.test.mjs`).
- **Red is rare.** On the app and website red marks small things: a date, a verse number, an
  unread dot, a section label, a live badge. On the dashboard red means danger only.

### 2.2 Voice and wording (applies everywhere)

These rules are checked by `mobile/tests/wording.test.mjs` and
`presbyterian-web/tests/noEmDashes.test.mjs`.

- Plain English, short sentences, sentence case for every title, button and label.
- **No em dashes or en dashes** (the long and medium dashes). Use a comma, a colon, a full
  stop or "to" (for ranges).
- **No exclamation marks** in interface text.
- Say **"branch"**, never "congregation".
- **Error messages are full sentences** that say what happened and what to do, ending in "." or
  "?". Not "Error", not "Something went wrong" on its own. Good: "We could not reach the
  church's server. Check your connection and try again."
- Buttons say what they do: "Post to WhatsApp", "Save notice", "Send for approval". Not "OK",
  "Submit" or "Yes".
- Talk to the reader as "you". Talk about the church as "the church" or by the branch's name.
- Labels are sentence case, never spaced or tracked capitals, except the website's small red
  section labels (`.section-label`, `.nat-eyebrow`), which are uppercase by design.
- Times are Zambia time. Dates read "Sun 20 Dec" (short) or "Sunday 20 December" (long).
- **The app speaks the member's language** (T38). Every member-facing text goes through `t()`,
  `tn()` (one or many) or `msg()` (a text kept in a list, translated where shown), from
  `src/lib/i18n` or `useT()` in a component. Dates go through `formatDate`, `shortMonth` and
  `weekdayShort`, never `toLocaleDateString`. After adding text, run `npm run words` in
  `mobile/`. The staff screens, the church's name and what the branch writes stay as written.

### 2.3 Accessibility, for every surface

- Every control has an accessible name. In the app, `Button` and `Field` set it from their
  label; a `Press` or `Card` with `onPress` needs `accessibilityLabel`. On the web, an icon-only
  button needs `aria-label`, and icons are `aria-hidden="true"`.
- Touch targets are at least 44 px (website and dashboard use `min-height: 2.75rem`; app buttons
  are 54 pt, small ones 40 pt with surrounding padding).
- Text contrast meets WCAG AA in both themes. Use `ink2` / `--text-soft` / `--d-text-2` for
  secondary text, `ink3` / `--muted` / `--d-text-3` only for hints and meta.
- Visible focus on the web. The dashboard draws a 2 px `--d-brand` outline on every
  `:focus-visible`. The website sets it per component: 2 px `--heading` on cream (project cards,
  dialogs), 2 px `--red` on the top bar, the drawer, the branch prompt and the locator, white on
  the banner slides. A new website control needs its own `:focus-visible` rule in that style.
  Never remove an outline without replacing it.
- Respect reduced motion, reduced transparency and increased contrast (sections 3.5, 4.5, 5.4).
- Do not rely on colour alone: a state also has a word ("Approved", "Waiting", "Live").

---

## 3. The app (`mobile/`)

### 3.1 The idea

Quiet and flat, like a well made reading app. Warm paper, plain ink, a calm serif for headings
and nothing that does not carry meaning. **No glass, no blur**: the frosted bars of T25 closed
the app on phones and were removed in T26. Navy for the verse card and the hymnbooks; red only
for small things.

### 3.2 Colour tokens (`mobile/src/ui/tokens.ts`, `palettes`)

Read colours with `const { c } = useTheme();` then `c.ink`, `c.surface` and so on. Never write a
hex value in a screen.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `paper` | `#F6F3ED` | `#1B1A17` | The page behind everything (from `lib/theme.js` `THEME_COLORS`) |
| `surface` | `#FFFFFF` | `#252420` | Cards, groups, sheets |
| `sunken` | `#EDE9E1` | `#2C2B27` | Fields, the segmented track, secondary buttons |
| `ink` | `#1C1B18` | `#EEEBE4` | Main text |
| `ink2` | `#6A665F` | `#AAA69E` | Secondary text, details |
| `ink3` | `#9C978E` | `#77736B` | Hints, meta, placeholders |
| `hairline` | `rgba(28,27,24,0.10)` | `rgba(238,235,228,0.09)` | Card edges, dividers, the header line |
| `navy` | `#182868` | `#182868` | The crest's navy |
| `deep` | `#182868` | `#1D2A66` | Filled navy blocks: the verse card, hymnbooks, live stage |
| `onDeep`, `onDeep2` | `#F6F3ED`, 70% | `#EEEBE4`, 70% | Text on `deep` |
| `red` | `#C62828` | `#E0675C` | Dates, verse numbers, unread dots, danger text |
| `tint` | `#182868` | `#B4BEEF` | Links and quiet buttons |
| `primary`, `onPrimary` | `#1C1B18`, `#F6F3ED` | `#EEEBE4`, `#1B1A17` | The main button (ink pill) |
| `switchOn` | `#182868` | `#6574C9` | A switch when on |
| `success` | `#2E7D4F` | `#6CC28F` | Saved, received, posted |
| `scrim` | `rgba(20,19,17,0.36)` | `rgba(0,0,0,0.5)` | Behind sheets |
| `chrome`, `chromeSolid`, `shadow` | paper, paper, ink | paper, paper, black | Bars; `shadow` is for the rare lifted element |

Note the main button is **ink**, not navy. Navy is for identity (verse, hymnbooks, live), `tint`
for links.

### 3.3 Type (`tokens.ts`, `fonts` and `type`)

Fonts: **Newsreader** (display and reading), **Hanken Grotesk** (interface), **Cormorant
Garamond 700** (motto only). On Android each weight is its own family name, so use the `fonts`
keys, never `fontWeight`.

Always render text with `T` from `src/ui/Text.tsx`: `<T v="headline" color="ink2">`. `v` is a
key of `type`; `color` is a palette key; `center` centres it.

| `v` | Face | Size / line (pt) | Use |
| --- | --- | --- | --- |
| `hero` | Newsreader 500 | 31 / 38, -0.6 | Today's greeting |
| `largeTitle` | Newsreader 500 | 30 / 36 | The large page title in `Screen` |
| `title` | Newsreader 500 | 23 / 29 | Detail page titles, card titles that lead |
| `title2` | Newsreader 500 | 19 / 25 | Card titles, section titles inside a page |
| `verse` | Newsreader italic | 21 / 30 | The verse of the day |
| `quote` | Newsreader italic | 18 / 27 | Quoted lines |
| `read` | Newsreader 400 | 19 / 30 | Long reading: messages, hymns, notices |
| `readSmall` | Newsreader 400 | 16 / 24 | Shorter reading |
| `headline` | Hanken 600 | 16.5 / 22 | Row titles, list item titles |
| `body` | Hanken 400 | 16 / 23 | Default interface text |
| `callout` | Hanken 400 | 15 / 21 | Supporting text in cards |
| `subhead` | Hanken 500 | 14 / 19 | Small buttons, group titles |
| `footnote` | Hanken 400 | 13 / 18 | Notes under fields and groups |
| `caption` | Hanken 500 | 12 / 16 | Meta: times, counts |
| `label` | Hanken 500 | 13 / 17 | Field labels |
| `button` | Hanken 600 | 16 / 20 | Buttons |
| `tab` | Hanken 500 | 11 / 14 | Tab bar names |

Rules: large text tighter, small text slightly looser (already in the tokens). Headings use
lining figures. Text grows with the phone's size setting up to 1.6 times (`T` sets
`maxFontSizeMultiplier={1.6}`; fields 1.4; crest, opening and tab names 1.2). The hymn reader has
its own size control. Never set a fixed height on a box that holds text.

### 3.4 Space, corners and layout

- `space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 28, xxxl: 40, gutter: 20 }`. Page side
  margin is `gutter` (20).
- `radius = { s: 10, m: 14, l: 18, xl: 24, pill: 999 }`. Cards and groups use `l` (18). Buttons,
  chips and the tab pill use `pill`. Fields use `m`.
- `src/ui/layout.ts`: `BAR = 52` (header row under the status bar), `TAB_HEIGHT = 68`.
- Cards are flat: `surface`, a hairline edge (`StyleSheet.hairlineWidth`), 18 pt corners and **no
  shadow**. Use `Card` or `useCardStyle()`.
- One primary button per screen. The rest are `secondary` or `quiet`.
- Lists of settings or actions use `Group` and `Row` (an inset grouped list), not cards.

### 3.5 Motion and touch

Springs are described by response (seconds) and damping ratio, as Apple does
(`spring(response, damping)` in `tokens.ts`):

| Spring | Response | Damping | Use |
| --- | --- | --- | --- |
| `springs.default` | 0.35 s | 1 | Settling, the segmented control, anything that moves on its own |
| `springs.press` | 0.18 s | 1 | Press down to 0.97 on touch, before release |
| `springs.snap` | 0.3 s | 0.86 | Only after a gesture with momentum (a flick, a drag) |

- **Press feedback starts on touch-down.** `Press` scales to 0.97 (`Card` 0.98) and springs back.
  Use `Press` for anything tappable rather than a bare `Pressable`.
- Sections rise into place once on first show, 60 ms apart: wrap each in `<Rise i={n}>`.
- **Reduce motion**: `useTheme().reduceMotion` is true when the phone asks for it or the user
  turned on the app's own switch in You. Replace movement with short fades; no scaling, no
  rising. Every animation you add must check it.
- **Haptics** (`src/platform/haptics.ts`): `haptic.select()` for a tab or segment,
  `haptic.toggle(on)` for a switch, `haptic.tap()` for a button with `feedback="tap"`,
  `haptic.success()` for a gift received, `haptic.warn()` for a warning. Nowhere else.
- The opening (`src/ui/Opening.tsx`) draws the crest on every start: pen, navy flames, red
  flames, fill, motto; about two seconds; with reduce motion it simply appears and fades. Timings
  are in `DRAW`. Do not add other splash animations.

### 3.6 Component catalogue (`mobile/src/ui/`)

| Component | File | Props and notes |
| --- | --- | --- |
| `Screen` | `Screen.tsx` | `title`, `eyebrow?`, `hero?` (replaces the large title), `right?` (top-right node), `back?`, `tabbed?` (leave room for the tab bar), `onRefresh?` (pull to refresh, returns a promise), `contentStyle?`, `titleLines?` (2). The large title hands over to a small one in the top bar as you scroll; the bar gains a hairline once content passes under it. **Every page uses it.** |
| `RoundButton` | `Screen.tsx` | `onPress`, `label`, `children` (an icon). For the header's `right`. |
| `T` | `Text.tsx` | `v`, `color`, `center`, plus Text props. All text. |
| `Card` / `useCardStyle` | `Card.tsx` | `children`, `style?`, `onPress?`, `accessibilityLabel?`. |
| `Button` | `Button.tsx` | `label`, `onPress?`, `kind` = `primary` (ink pill) / `secondary` (sunken) / `quiet` (tint text) / `onDeep` (on navy), `icon?`, `busy?` (spinner, disabled), `disabled?`, `small?`, `style?`, `accessibilityHint?`. |
| `Press` | `Press.tsx` | Pressable with the press spring; `scaleTo` (0.97), `feedback` (`false` or a haptic name). |
| `Field` | `Field.tsx` | `label`, `hint?`, `error?` (shown in red under the field), `big?` (multi-line), `prefix?`, `icon?`, plus TextInput props. Sets `accessibilityLabel` from `label`. Forward a ref to focus the next field. |
| `Group`, `Row`, `ToggleRow` | `Group.tsx` | `Group({ title?, footer?, children })`. `Row({ icon?, title, detail?, value?, onPress?, danger?, chevron?, right? })`. `ToggleRow({ icon?, title, detail?, value, onChange, disabled? })`. |
| `Segmented` | `Segmented.tsx` | `options: {key,label}[]`, `value`, `onChange`. Two to four short choices; the pill moves with `springs.default`. |
| `SectionHead` | `Bits.tsx` | `title`, `action?`, `onAction?` ("See all"). |
| `Empty` | `Bits.tsx` | `title`, `text?`, `action?`, `onAction?`. The empty state for any list. |
| `HeartButton` | `Bits.tsx` | `on`, `onToggle`, `label`, `light?`. Favourites. |
| `DateStamp` | `Bits.tsx` | `iso`, `tone` = `plain` / `today` / `past`, `size` (52). The day block on event rows. |
| `SavedNote` | `Bits.tsx` | `entry`, `onRetry?`. Shows "Saved on this phone" or the offline note for cached data. |
| `Rise` | `Bits.tsx` | `i` (order), `children`. The once-only rise. |
| `Initial` | `Bits.tsx` | `name`, `onPress?`, `size` (38). The round initial that opens You. |
| `EventsButton` | `Bits.tsx` | `count`, `onPress`. The round calendar button left of the initial on Today, with a red count badge (`badgeText`: "9+" past nine) ringed in the paper colour. Says "Events, 2 new events" to screen readers. |
| `BranchList`, `shortName` | `BranchList.tsx` | `value`, `onChange`, `findNearest?`. Choosing a branch. With `findNearest` (the first open and You, not Give or the staff pickers) it starts with a secondary "Find the nearest branch to me" button (NavigationArrow icon). Found: a "Nearest to you" card (tint label, short name, distance), the branch chosen, a success haptic and an announcement, then "Or choose another" and the list nearest first, each row's footnote ending " · About 3 km away". Refused or off: a centred ink2 footnote saying what happened and to use the list, with "Open settings" when Android won't ask again (T42). |
| `LanguageList` | `LanguageList.tsx` | `value`, `onChange`. The radio list of languages: the native name, then the English name and a note when the language is not fully translated. Used on the first-run language step and the Language page. |
| `PickField` | `StaffParts.tsx` | `label`, `value`, `placeholder`, `onPress`, `error?`, `icon?`, `onClear?`. A field that opens a picker (date, time, branch). Stack two vertically rather than side by side on phones. |
| `BranchSwitch` | `StaffParts.tsx` | `branches`, `branch`, `onChange`. Staff who look after more than one branch. |
| `RemoveRow` | `StaffParts.tsx` | `what`, `onRemove`, `busy?`, `footer?` ("Members will stop seeing it."). The red remove row at the end of an edit screen, with a confirmation. |
| `Problem` | `StaffParts.tsx` | `text`. An inline error block; renders nothing when empty. |
| `NotSignedIn`, `NoBranch` | `StaffParts.tsx` | Full-screen states for staff pages. |
| `StageTag`, `Words` | `PostParts.tsx` | A social post's stage label; the words for one platform with a copy button. |
| `Tag` | `WorkspaceParts.tsx` | `text`, `tone` (a palette name: `tint`, `red`, `success`, `ink2`). A small coloured dot and caption at the top of a workspace card: "No reply yet", "Overdue, was due Mon 8 Mar", "PDF, new to you". Tones come from `meetingTag` and `workTag` in `lib/workspace.js`. |
| `useWorkspaceItem` | `WorkspaceParts.tsx` | `(path)` returns `{ item, problem, loading, load, replace, setProblem }`. One meeting, piece of work or document, fetched each time its page comes into view; `replace` swaps in the answer to a step. |
| `DocumentBlocks` | `WorkspaceParts.tsx` | `blocks` from `previewOf`. A Word file in a card: headings in `title2` or `headline`, paragraphs in `body` (bold, italic, underline kept), list items with a bullet, tables with hairline rules, and "The rest of this document is on the dashboard." when cut short. |
| `NotInWorkspace` | `WorkspaceParts.tsx` | The full-screen state for staff whose role isn't in the workspace (content editors, finance admins, the media team). |
| `Emboss`, `VideoPicture`, `thumbUrl` | `Media.tsx` | The faint crest emboss on navy; a sermon's picture with the play mark. |
| `GiftStatusBadge`, `ReceiptCard`, `ReceiptActions`, `CancelConfirmCard` | `GivingParts.tsx` | Shared giving pieces: status dot with label (`success`, `tint`, `ink2`, `red`), the flat receipt card with crest and dashed rule, Share and Save picture buttons, and the inline confirmation card for cancelling a pending Mobile Money payment. |
| `HymnShelf`, `HymnBook` | `HymnShelf.tsx`, `HymnBookIcon.tsx` | The hymnbook shelf and the custom book-and-note icon. |
| `LiveStage` | `LiveStage.tsx` | The Go live camera screen (landscape, navy). Staff only. |
| `TabBar`, `TabButton`, `TABS` | `TabBar.tsx` | The four tabs: Today, Bible, Sermons and hymns, Give. Do not add a fifth. |
| `BibleProvider`, `useBible`, `chapterOf` | `src/state/bible.tsx` | `{ bibles, bible, place, go, chooseBible }`. The Bibles built into the app (`src/data/bible`) and where the member is reading. |
| `Crest`, `CrestMark` | `Crest.tsx` | The crest with or without the motto. |
| `CrashScreen` | `CrashScreen.tsx` | Shown when a screen throws. |
| Icons | `icons.ts`, `phosphor-icons.d.ts` | Phosphor icons, **filled** weight in the tab bar, regular elsewhere. To add one, export it from `icons.ts` **and** declare it in `phosphor-icons.d.ts`. |
| `ThemeProvider`, `useTheme` | `theme.tsx` | `{ scheme, c, pref, setPref, reduceMotion, appReduceMotion, setAppReduceMotion }`. |
| `LanguageProvider`, `useLanguage`, `useT` | `src/state/language.tsx` | `{ lang, chosen, choose, t }`. `useT()` returns a `t` that redraws the screen when the language changes. |

### 3.7 Navigation and screens

- **Four tabs** (`src/app/(tabs)/`): Today (`index.tsx`), Bible (`bible.tsx`), Sermons and hymns
  (`sermons.tsx`), Give (`give.tsx`). Each tab is a filled icon with its name underneath and
  a soft pill behind the current one; each tab is as wide as its name needs.
- **First run** (`welcome.tsx`): language, then hello, name and branch. The language step comes
  first so everything after it is in the member's language.
- **Today's top corner** holds two round buttons: the calendar (`EventsButton`, opens
  `events.tsx`, the Events page with a back button) and, to its right, the initial (opens You).
- **The Bible tab** reads one chapter at a time in `type.read`, verse numbers in `caption` and
  `ink3`, headings in `headline`. The book and chapter in the title open `bible-books.tsx`. Marked
  verses get the `sunken` colour behind them, and a floating bar (surface, hairline border,
  radius 18) with the reference, Share and clear sits above the tab bar.
- **You** (`you.tsx`) opens from the initial in the top corner of Today. It holds the profile,
  branch, language (`language.tsx`, the same `LanguageList`), appearance, reduce motion,
  reminders, the "From your branch" group (four `ToggleRow`s:
  live services with `Broadcast`, the daily message and verse with `SunHorizon`, new events with
  `CalendarDots`, notices with `Megaphone`; `pushNote` from `lib/push.js` is the footer),
  giving history, favourites, privacy, deleting your information and, for staff, the Staff rows.
- **Permission at the start**: Android's own notification question appears once, straight after
  the branch is chosen (`state/push.tsx`, `shouldAsk` in `lib/push.js`). There is no card of our
  own before it and no card on Today; any later change happens under You.
- **Detail pages** push on top: `sermon/[id]`, `message/[id]`, `hymnbook/[collection]`,
  `hymn/[collection]/[id]`, `notices`, `favourites`, `giving-history`, `gift/[token]`, `profile`,
  `events`, `bible-books`.
- **Event details** open as a form sheet over the list (`event/[id].tsx`).
- **Staff pages** live under `src/app/staff/` and register in `src/app/_layout.tsx`. Pattern: a
  list page (`notices`, `events`, `sermons`, `messages`, `posts`) and an edit page (`notice`,
  `event`, `sermon`, `message`, `post`, `post-edit`), plus `live` for going live.
- **The workspace** (T40, staff with `me.workspace`): `staff/workspace` is the overview (a `Group`
  of four rows with counts, "This week" meeting cards, the notifications as `Row`s with a `tint`
  dot for unread, "Mark all as read" as the `SectionHead` action). Lists with a `Segmented` on
  top: `meetings` (Coming up, Past), `work` (Yours to prepare, To check), `documents` (Shared
  with you, Yours, with a search `Field`). One-item pages: `meeting`, `work-item`, `document`.
  A meeting in a series (T43) shows its pattern with the Repeat icon in the card, a "Next
  meeting" `Group` row that opens it, and a `ToggleRow` "Same answer for the 3 after it" above
  the answer buttons; meeting lists add a Repeat line in `ink3`.
  Answers and decisions are full-width `Button`s stacked one above the other (the chosen answer
  is primary with a check), never side by side, so "Sending apologies" never wraps. Anything the
  app doesn't do (planning, uploading, sharing, PDFs and pictures) is a quiet "Open on the
  dashboard" or "Manage on the dashboard" button with a footnote saying so. Staff pages stay in
  English.
- First run: `welcome.tsx` (choose a branch), gated by `lib/gate.js`.

### 3.8 Page anatomy

```tsx
<Screen title="Notices" back onRefresh={refresh}>
  <Rise i={0}>
    <SectionHead title="This week" />
    <Card>...</Card>
  </Rise>
  <Rise i={1}>
    <Group title="Settings" footer="A short note under the group.">
      <Row icon={<Bell />} title="Reminders" onPress={open} />
    </Group>
  </Rise>
  <Button label="Save notice" onPress={save} busy={saving} />
</Screen>
```

Order on an edit page: fields, then the main button, then secondary actions, then `RemoveRow`
last.

### 3.9 States

| State | How it looks | Component |
| --- | --- | --- |
| Loading, first time | Calm placeholder space, no spinners on whole pages; the data layer serves the cached copy first | `useResource` in `src/state/` |
| Loading an action | The button shows a spinner and is disabled | `Button busy` |
| Empty | A title and one line of help, with an action if there is one | `Empty` |
| Error | A full sentence; a retry where it helps | `Problem`, `SavedNote onRetry` |
| Offline | The cached copy with a note when it was saved | `SavedNote` |
| Signed out (staff) | A page explaining how to sign in through the website | `NotSignedIn` |
| No branch (staff) | A page saying no branch is linked to this account | `NoBranch` |
| Saved | A brief `success` note or a haptic, never a pop-up | |

### 3.10 Platform pieces (`mobile/src/platform/`)

Native features sit behind small modules with a `.web.ts` twin so the web build (used for tests)
works: `reminders`, `calendar`, `pickers`, `postShare`, `secure`, `blobs`, `livePublisher`,
`haptics`, `share`, `links`, `photos`, `orientation`, `prefs`, `store`, `staffAuth`, `push`
(notification channels, the Firebase address, and opening a tapped message). In tests,
localStorage `test.upczPushToken` and `test.upczPermission` stand in for the phone. Use these
from screens; never import a native library directly in a screen.

### 3.11 Adding an app screen

1. Create the file under `src/app/` (a tab, a detail page or `staff/`).
2. If it is not a tab, register it in `src/app/_layout.tsx` (stack options, sheet if it is a
   form sheet).
3. Build it from `Screen`, `T`, `Card`, `Group`, `Button`, `Field` and the tokens.
4. Put logic that can be tested in `src/lib/*.js` (plain JavaScript) with a test in `tests/`.
5. Cover the states in 3.9, both themes, reduce motion and text at 1.6 times.
6. Add the screen to the emulator walk (`scripts/android_smoke.py`) if members reach it.
7. For a member screen, write every text through `t()`, `tn()` or `msg()` and run `npm run words`
   (see 2.2). Staff screens stay in English.

---

## 4. The public website (`presbyterian-web/`)

### 4.1 The idea

Warm and dignified. Cream paper, the crest's navy for headings and actions, red for small labels,
serif headings (Playfair Display) over a clean sans (Inter), generous space, and content that
rises gently into view. The top bar is the one translucent element.

There are two kinds of page:

- **National** (`app/(national)/`): the landing page (`page.js`), contact, find a branch, privacy.
  Classes start with `nat-`.
- **Branch** (`app/[branch]/`): each branch's home, about, projects and events, and sermons.
  Classes have no prefix (`.hero`, `.section-*`, `.sermon-*`, `.pa-*`, `.mybranch-*`).

All styles are in **`app/globals.css`** (about 3,400 lines, hand-written classes; Tailwind is
imported but rarely used). Add new styles to the right section of that file.

### 4.2 Colour tokens (`globals.css`, `:root`)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--navy` | `#182868` | | Banners, the verse block, the closing block |
| `--navy-deep` | `#0f1a44` | | The daily verse block |
| `--navy-soft` | `#24367f` | | Hover on navy |
| `--red` | `#c62828` | | Section labels, dates, small marks |
| `--red-warm`, `--red-soft` | | | Hover and tints of red |
| `--cream` | `#faf6ee` | `#0d121d` | The page |
| `--cream-warm`, `--sand`, `--warm-white` | `#f4eee2`, `#ece4d4` | | Alternate section bands |
| `--surface` | `#fff` | `#161e2f` | Cards |
| `--ink` | `#1a1a1a` | | Strongest text |
| `--text` | `#2d2d2d` | | Body text |
| `--text-soft`, `--muted` | | | Secondary and meta text |
| `--line`, `--line-soft` | `#e6ddcc` | | Borders and dividers |
| `--heading` | `#182868` | `#f2ebdc` | Headings |
| `--em` | `#33479e` | `#aab8ec` | Italic words in headings (lighter navy, never red or pink) |
| `--action` | `#182868` | `#2b3f9e` | Main buttons |
| `--status-ongoing`, `--status-done`, `--status-planned` | | | Project status chips |
| `--nav-bg`, `--nav-links-bg` | | | The top bar |

On navy backgrounds, italic words use `#c9d3f5` and the main button turns cream with navy text.

**Dark theme.** It follows the device unless the visitor sets it with the theme toggle, which
writes `data-theme` on `<html>` (`Utilities/theme.mjs` `themeScript` runs before React to avoid a
flash; `components/UniversalComponents/theme-toggle.js`). Every colour must be a token so the dark
values apply. A soft grain overlay sits over the page (`body::after`, opacity 0.025).

### 4.3 Type

Fonts ship with the site through `@fontsource` packages and `next/font/local` (`app/fonts.js`);
do not switch to `next/font/google` (its build-time download failed about 1 build in 6).

| Font | How to use it | Where |
| --- | --- | --- |
| Inter (variable 100 to 900) | Default on `body` (`inter.className`); elsewhere `font-family: var(--font-inter), system-ui, sans-serif;` | All body and interface text |
| Playfair Display (variable 400 to 900) | `font-family: var(--font-playfair), Georgia, serif;` | Headings, titles, big dates |
| Cormorant Garamond 400 to 700 | `font-family: var(--font-cormorant), Georgia, serif;` | The motto, the verse, the manifesto, theme descriptions |

**Always use the CSS variables.** The fonts are registered as `inter`, `playfair` and
`cormorant`, so a literal `'Inter'`, `'Playfair Display'` or `'Cormorant Garamond'` does not
match them and falls back to the browser's plain font. Until 2026-12-18 nine headings on the
national and sermon pages did exactly that. `tests/fonts.test.mjs` now fails on any literal font
name in `globals.css` or `dashboard.css`.

Key text styles:

- `.section-label`: uppercase, 0.7rem, red, with a 24 px rule before it.
- `.section-title`: `clamp(2rem, 4vw, 3.25rem)`, weight 700, `--heading`, `em` in `--em`.
  Branch pages set Playfair on it inline (`style={{ fontFamily: "var(--font-playfair)" }}`).
- `.section-desc`: the lead paragraph under a title.
- `.prose` / `.page-section`: a 720 px reading column at 1.0625rem / 1.7 (privacy and plain pages).
- The polish layer balances headings (`text-wrap: balance`), keeps body text from leaving one word
  on a line (`text-wrap: pretty`) and tightens large type.

### 4.4 Layout and sections

- `.section-inner`: max width 1400 px, side padding 2.5rem (less on phones).
- Breakpoints: `max-width: 640px` (phones), `max-width: 1024px` (tablets), `min-width: 900px`
  (wide layouts). Design phone first at 360 px.
- Sections of `globals.css`, in order (search for the `=====` heading): Navigation, Buttons,
  Home hero, Year theme, Section base, Daily verse, Devotion, Ministries, Schedule, Contact, Page
  banner, Sermons, Projects, About, Footer, Scroll reveal, Mobile drawer, Responsive, National
  landing (eyebrow, hero, arch motif, manifesto, branch index, closing, fellowships, nationwide
  events, contact, not found), Sermon player, Church locator, Announcements, Projects and
  activities (`pa-*`), Glimpse, Banner slides (`hero-carousel`), My branch (`mybranch-*`), Nearest
  (`loc-nearest`), **Polish layer**, **Crest palette**.
- **The polish layer and the crest palette come last**, in that order, and are tested to stay
  last (`tests/polish.test.mjs`, `tests/palette.test.mjs`). Put new section styles above them.

### 4.5 Motion and materials

- **Top bar** (`nav.nav`): translucent, `color-mix` at 72% with `blur(24px) saturate(180%)`; it
  turns solid under `prefers-reduced-transparency` and `prefers-contrast: more`.
- **Scroll reveal**: add `reveal` (and `reveal-delay-1` to `4`) to a block; `scroll-reveal.js`
  adds the visible class. It moves up 30 px over 0.8 s. The rest state is visible without scripts
  (`@media (scripting: none)`).
- **Press**: things scale to 0.97 the instant they are pressed (120 ms,
  `cubic-bezier(0.22, 1, 0.36, 1)`). Hover lifts only under `@media (hover: hover)`.
- **Banner words** arrive in order (`hero-rise` keyframes); project cards materialise
  (`pa-materialise`).
- **Reduced motion** turns these off (`prefers-reduced-motion: reduce`).
- No gradients, no glows, no box shadows on cards.

### 4.6 Classes and components

Buttons:

| Class | Look |
| --- | --- |
| `.btn-primary` | `--action` pill, cream text; hover turns red and lifts 2 px (hover devices only) |
| `.btn-ghost` | Transparent with a 1.5 px `--heading` border |
| On navy | The main button is cream with navy text (crest palette block) |

Components (`presbyterian-web/components/`):

| Component | File | What it is |
| --- | --- | --- |
| `NavClient` | `UniversalComponents/nav-client.js` | The top bar, with `brand` and `links`; a drawer on phones (the Mobile drawer section, `.drawer-*`) |
| `FooterClient` | `UniversalComponents/footer-client.js` | The footer, with the branch's Facebook, WhatsApp and YouTube links |
| `HeroCarousel` | `UniversalComponents/hero-carousel.js` | Branch banner slides (`Utilities/heroSlides.mjs`, `slideshow.mjs`) |
| `MyBranch` | `UniversalComponents/my-branch.js` | The glass "Is this your branch?" prompt (`mybranch-*`) |
| `ThemeToggle` | `UniversalComponents/theme-toggle.js` | Light, dark or device |
| `ScrollReveal` | `UniversalComponents/scroll-reveal.js` | Turns on `.reveal` blocks |
| `CrestLogo` | `UniversalComponents/crest-logo.js` | The crest with its motto; size with `--crest-h` |
| `RichText` | `UniversalComponents/rich-text.js` | Renders text written in the dashboard's page editor |
| `ContactForm` | `UniversalComponents/contact-form.js` | The contact form |
| `ChurchLocator`, `ChurchMap` | `LocatorComponents/` | Find a branch, nearest branch, the map (Leaflet, navy markers) |
| `BranchMap` | `AboutComponents/branch-map.js` | The map on a branch's about page |
| `ItemBoard` | `ProjectsComponents/item-board.js` | Projects and events with the photo dialog (`pa-*`) |
| Sermon player | `SermonsComponents/VideoPlayerComponents/` | The sermon page's video and details |
| `JsonLd` | `UniversalComponents/json-ld.js` | Structured data for search engines (T41); shows nothing on the page |
| Social card | `UniversalComponents/social-card.js` | The 1200 by 630 picture a shared link shows (T41): the page banner's navy to red sweep, the crest on a cream tile, the church's name in small capitals, the title in Cormorant Garamond 700 and one line under it |

Maps use `const NAVY = "#182868";` (tested).

### 4.7 Adding a website page or section

1. Add the route under `app/(national)/` or `app/[branch]/`. Read the Next.js docs in
   `node_modules/next/dist/docs/` first.
2. Use the existing structure: a `page-banner` or hero, then `<section>` blocks with
   `.section-inner`, `.section-label`, `.section-title` and `.section-desc`.
3. Headings in Playfair through `var(--font-playfair)`.
4. Styles go in `globals.css` above the polish layer, with dark-mode-safe tokens.
5. Add `reveal` to blocks that should rise in.
6. Check at 360 px, 768 px and 1440 px, light and dark, and with reduced motion.
7. Give it a title, a description and its canonical address (T41): `export const metadata` or
   `generateMetadata`, with `alternates: { canonical: "/the/address" }`. Write the title alone
   ("Contact us"): the layout adds " | Uniting Presbyterian Church In Zambia". A branch page uses
   `branchPageMeta()` from `Utilities/seo.mjs`. Don't set `openGraph` on a page unless it has its
   own picture (it would replace the shared one), and add the page to `sitemapEntries()` if it is
   public. Titles and descriptions follow the wording rules: sentence case, no dashes.

---

## 5. The staff dashboard (`presbyterian-web/app/dashboard/`)

### 5.1 The idea

A calm work tool: neutral surfaces, the church's navy for actions, **red only for danger**, one
typeface (Inter), a 4 px spacing scale and thin borders instead of shadows. Nothing decorative.
The grain overlay of the public site is hidden here.

All styles are in **`app/dashboard/dashboard.css`**, scoped under `.dash`. Use only `dash-*`
classes and the shared button classes as they are restyled inside `.dash`.

### 5.2 Tokens (`.dash` in `dashboard.css`)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--d-bg` | `#f5f4f1` | `#0f1218` | The page |
| `--d-surface` | `#fff` | `#171b23` | Panels, cards, the top bar |
| `--d-surface-2` | `#faf9f7` | | Hover, alternate rows |
| `--d-border`, `--d-border-strong` | `#e3e0da`, `#c9c4bb` | | Borders; strong for buttons and fields |
| `--d-text`, `--d-text-2`, `--d-text-3` | `#1b1f27`, `#4a5160`, `#737a86` | | Main, secondary, hints |
| `--d-brand`, `--d-brand-hover`, `--d-brand-tint` | `#182868`, `#0f1a44`, `#eef1f7` | `#9db8ec` | Actions, links, selected items |
| `--d-on-brand` | | | Text on brand |
| `--d-focus` | | | Focus ring |
| `--d-success`, `-bg`, `-border` | | | Saved, approved, posted |
| `--d-warning`, `-bg`, `-border` | | | Needs checking, waiting |
| `--d-danger`, `-bg`, `-border`, `--d-on-danger` | | | Delete, errors, live |
| `--d-neutral-bg` | | | Neutral badges |
| `--d-bg-glass` | | | The frosted phone top bar and save bar |
| `--d-radius`, `--d-radius-lg` | 8 px, 10 px | | Controls; panels |
| `--d-shadow` | | | Dialogs only |
| `--d-sidebar` | 15.5rem | | Sidebar width |

Base font size is 0.9375rem. Headings are Inter 600.

### 5.3 Layout

- **Shell** (`components/DashboardComponents/dashboard-shell.js`, `.dash-shell`): a sidebar on
  computers, a top bar with a menu button that slides the sidebar in as a sheet on phones
  (`.dash-topbar`, `.dash-menu-button`, `.dash-scrim`). The sidebar holds the brand, grouped links
  (`.dash-sidenav`, `.dash-sidenav-label`), the notification bell, the theme toggle and the
  account block (`.dash-sidebar-account`).
- **Sidebar links** come from the server: `Utilities/dashboardNav.mjs` (groups in order: Overview,
  Workspace, Content, People, Giving, Site; empty groups are dropped) and `Utilities/giving.mjs`. Each item is
  `{ href, label, icon }`; the icon key maps to a lucide icon in `ICONS` in the shell. To add a
  page to the sidebar, add the item there, with the right permission check, and add its icon to
  `ICONS`.
- **Page**: `.dash-main` (max width 62rem). A quiet "Back" link first if needed, then
  `.dash-heading`, `.dash-help` or `.dash-text`, then `.dash-toolbar`, then `.dash-panel`s.
- Phone padding 1.5rem 1rem; from 640 px, 2.25rem 2rem.

### 5.4 Motion

The dashboard's polish layer comes last in `dashboard.css` (tested by
`tests/dashboardPolish.test.mjs`): buttons, rows, cards and menu items respond on press; the phone
top bar and save bar are frosted with a solid fallback; the phone menu slides like a sheet while
the scrim fades; the confirm dialog materialises; numbers use tabular figures and headings
balance; reduced motion and increased contrast are honoured. Buttons themselves do not lift or
grow (`transform: none`).

### 5.5 Classes and components

**Buttons** (all 2.75rem tall, 8 px corners, 0.875rem, weight 500):

| Class | Use |
| --- | --- |
| `.btn-primary` | The one main action of a form or page (navy) |
| `.btn-ghost`, `.dash-quiet-button` | Secondary actions (surface with a strong border) |
| `.dash-danger-button` | Destructive actions (red text and border) |
| `.dash-danger-solid` | The confirm button inside a danger dialog |
| `.dash-link`, `.dash-link-button`, `.dash-link-danger` | Text actions |

**Page parts:** `.dash-heading`, `.dash-heading-spaced`, `.dash-subheading`, `.dash-text`,
`.dash-help`, `.dash-muted`, `.dash-links`, `.dash-toolbar`, `.dash-panel`, `.dash-panel-head`,
`.dash-details` (a `dl` grid), `.dash-page-list` (a list of links with chevrons), `.dash-tabs`,
`.dash-steps`, `.dash-pager`, `.dash-empty`.

**Notices and labels:** `.dash-notice` (success), `.dash-notice-ai` and `.dash-notice-warning`
(check this), `.dash-error` (hidden when empty), `.dash-badge` with `-neutral`, `-warning`,
`-success`, `-danger`, `-live`; `.dash-attention` with a dot.

**Forms:** `.dash-form` (a column, 1.125rem gaps), `.dash-field`, `.dash-field-error`,
`.dash-optional`, `.dash-check` (a checkbox field with `help` is wrapped in `.dash-check-group`, the help under it and linked with `aria-describedby`), `.dash-choice`, `.dash-submit`, `.dash-savebar` (sticky, with
`.dash-savebar-status`), `.dash-editor`, image fields (`.dash-image-*`), photo grids
(`.dash-photo-*`), the media library (`.dash-media-*`).

**Lists and tables:** `.dash-rows`, `.dash-row-title`, `.dash-row-meta`, `.dash-row-failed`,
`.dash-table`, `.dash-table-wrap` (scrolls sideways on phones), `.dash-sort`, `.dash-history`.

**Cards and overview:** `.dash-card-grid`, `.dash-card`, `.dash-card-link`, `.dash-card-title`,
`.dash-card-footer`, `.dash-stat` (`-figure`, `-title`, `-split`), `.dash-shortcuts`.
**Sign-in cards:** `.dash-card-crest` puts `CrestLogo` at 72 px with the motto (11 px, 0.1em
tracking) on two lines under it, so it is no wider than the crest (T42).

**Hand-overs and security:** `.dash-handover`, `.dash-codes`, `.dash-qr`, `.dash-secret`,
`.dash-copy`, `.dash-key`; two-step sign-in (T37): `.dash-other-ways` ("Use another way" under
the card), `.dash-resend` (send a new code), and on the two-step page `.dash-two-step-sections`,
`.dash-two-step-row` (a passkey), `.dash-two-step-remove`, `.dash-two-step-confirm` (the password
asked before removing or making new codes, in place of a dialog), `.dash-two-step-add`,
`.dash-two-step-codes`.

**Review:** `.dash-review`, `.dash-review-bar`, `.dash-review-when`, `.dash-review-actions`,
`.dash-preview` (`-kicker`, `-title`, `-verse`, `-text`, `-sign`).

**Social posts (T32):** `.so-*` classes for the post list, calendar and post page.

Components (`presbyterian-web/components/DashboardComponents/`):

| Component | File | Use |
| --- | --- | --- |
| `DashboardShell` | `dashboard-shell.js` | The frame of every staff page |
| `ConfirmDialog` | `confirm-dialog.js` | A native `<dialog>` question before anything hard to undo: `title`, `message`, `confirmLabel`, `danger`, `onAnswer`. Cancel has focus first. Never use `window.confirm`. With `alternative` (a label) it has a second answer button that resolves `"alternative"`, for "Cancel only this one" or "Cancel this and the 3 after it" (T43). |
| `UnsavedChanges` | `unsaved-changes.js` | Warns before leaving a form with changes |
| `ContentForm` | `content-form.js` | Notices, events, sermons and messages |
| `PageEditor` | `page-editor.js` | Editing a branch's pages (schema in `Utilities/pageSchema.json`) |
| `PostForm`, `PostParts` | `post-form.js`, `post-parts.js` | Social posts |
| `ImageField`, `ItemPhotos`, `MediaForm`, `MediaUpload`, `MinisterPhoto` | | Pictures |
| `MessageReview`, `RequestReview` | | Reviewing daily messages and access requests |
| `GoLiveSwitch`, `YoutubeCard` | | May go live, and connecting YouTube |
| `PersonForm`, `PersonActions`, `BranchAdminForm`, `BranchDetailsForm`, `PositionMap` | | People and branches |
| `LoginForm`, `TwoFactorSetupForm`, `CodeForm`, `PasswordForm`, `SetPasswordForm`, `RequestAccessForm`, `AppLinkForm`, `LinkMessage` | | Signing in, two-step login, the app hand-off |
| `EmailCodeStep`, `PasskeySignIn`, `TwoStepSettings` | `email-code-step.js`, `passkey-sign-in.js`, `two-step-settings.js` | The email and passkey steps of sign-in, and the two-step login page (T37). Passkey wording comes from `passkeyProblem` in `Utilities/twoStep.mjs` |

Workspace components (`components/WorkspaceComponents/`): meetings, attendees, documents and their
viewer, checklists, deliverables, the notification bell, the person picker, the written editor
and the calendar link.

Repeating meetings (T43) reuse these with a few small classes in `dashboard.css`: `.ws-repeat`
(the Repeats select and its preview line), `.ws-repeat-ends` (a `dash-choice` fieldset whose
radios hold "After [12] meetings" and "On [date]", inputs at their natural width,
`.ws-repeat-count` 4.5rem), `.ws-series-nav` ("Meeting 2 of 12" and the next meeting link, on one
baseline), `.ws-answer-scope` (the "Give the same answer for the 3 after it" checkbox under the
answers) and `.ws-row-repeat` (a quiet Repeat icon and "Repeats" on list rows, with the pattern
for screen readers). The Repeat icon marks a series everywhere. When a choice affects one meeting
or the ones after it, ask it in the form as two radios ("Only this meeting" first) or as the two
answers of the `ConfirmDialog`; never assume. Pattern words in a sentence lowercase only the first
letter (`inSentence`), so weekdays keep their capitals.

### 5.6 Dashboard patterns

- **Destructive actions** use `.dash-danger-button` and always go through `ConfirmDialog` with
  `danger`.
- **Forms**: labels above fields, a hint in `.dash-help`, the error in `.dash-field-error` under
  the field and a summary in `.dash-error`; the main button at the end; a sticky save bar for long
  editors.
- **Success** shows as a `.dash-notice` at the top of the page after a redirect, not a pop-up.
- **Permissions** are decided by the server. The page and the sidebar show only what a person
  may do; never show a control that will be refused.
- **Tables** sit inside `.dash-table-wrap` so they scroll on phones; for short lists on phones
  prefer `.dash-rows`.

---

## 6. Recipes

### A new colour?
Do not add one. Map the need to a token: identity is navy, small marks red, states
success/warning/danger (dashboard) or `success`/`red` (app). If something truly has no token,
stop and ask the owner.

### A new icon
- App: export it from `src/ui/icons.ts` and declare it in `src/ui/phosphor-icons.d.ts`.
- Dashboard: import from `lucide-react` (stroke 1.75, size 18 in the sidebar) and add it to
  `ICONS` if it is a sidebar icon.
- Website: an inline SVG or a lucide icon, `aria-hidden="true"`; brand logos come from
  `@icons-pack/react-simple-icons`.

### A list with nothing in it
App: `Empty` with a title and one line. Dashboard: `.dash-empty`. Website: hide the section
rather than show an empty one.

### A form that saves
App: `Field`s, then `<Button label="Save ..." busy={saving} />`, an error in `Problem`, a
`success` note or haptic after. Dashboard: `.dash-form`, `.btn-primary`, a notice after redirect.

### A date and time picker on a phone
Use two `PickField`s stacked vertically ("Day it goes out", "Time it goes out"); side by side they
cut the day short.

### Something that can be undone versus not
Undoable: do it at once and offer an undo. Not undoable: ask first (`RemoveRow` in the app,
`ConfirmDialog` on the dashboard).

---

## 7. Checking your work

### The app (`mobile/`)

```bash
cd mobile && npm run check
```

Runs the tests (`node --test tests/*.test.mjs`, including the wording check), `tsc --noEmit` and
`expo lint`. For a visual check, build the web version (`npm run build:web`) and take Playwright
screenshots at 360 px wide in light and dark. Every pushed APK is installed on an Android emulator
in CI and walked through by `scripts/android_smoke.py`; the build fails if the app closes.

### The website and dashboard (`presbyterian-web/`)

```bash
cd presbyterian-web && npm test
```

```bash
cd presbyterian-web && npm run lint && npm run build
```

The tests include the design guards: `palette.test.mjs` (crest palette), `polish.test.mjs` and
`dashboardPolish.test.mjs` (polish layers last, press, reduced motion), `noEmDashes.test.mjs`,
`crestLogo.test.mjs`, `footer.test.mjs`, `dashboardNav.test.mjs`. Take Playwright screenshots at
360 px and 1440 px, light and dark.

### Before you hand over

- Screenshots looked at, not just taken.
- Both themes, reduced motion, larger text, a narrow screen.
- Words read aloud once: plain, sentence case, no dashes, no exclamation marks.

---

## 8. Known inconsistencies

Fix these when you touch the area, and update this list.

1. **Inline font styles on branch pages.** `app/[branch]/page.js` and
   `projects-and-events/page.js` set Playfair and Cormorant with inline `style` props on each
   heading. A class rule (for example on `.section-title`) would be simpler; until then, new branch
   headings follow the same inline pattern so they match.
2. **The old plan describes Capacitor.** `MOBILE_APP_PLAN.md` was written for a Capacitor app;
   the app is now React Native with Expo. Its design notes are history; this guide and
   `mobile/DESIGN.md` are current.

---

## 9. Keeping this guide true

When a change adds a token, a component, a class family or a pattern, update the matching table
here in the same commit. When a task finishes, also update `FEATURES.md` (at the repository root).
