# T14: UI review, Tier 2, app (calmer motion, plainer type, Scripture blessings)

**Requested by:** the owner, 2026-12-11 · **Area:** app (`mobile/`) only · **Branch:** `task/T14` · **Depends on:** T12 (merged). It can run at the same time as T13, because they share no files.

## Background (read first)

This is Tier 2 of the three-reviewer UI review in `docs/ui-review/README.md`, app part. The original proposals are in `docs/ui-review/proposals-*.md`, but **where they differ from this file, this file wins.**

Ballot items covered (app parts): U-10, U-11, U-12, U-13, U-47, U-48, U-50, U-52, U-55, U-56 and U-60.

The app is already the best-looking surface. This task removes the few things that make it feel like a tech demo or a generated app:
- springy or decorative motion;
- tracked-capital labels;
- lavender dark-mode buttons;
- tiny text;
- invented "blessing" lines.

## Decisions (don't change them)

1. **Motion is for continuity, not decoration.**
   - No bounce on anything a person does many times a day.
   - No list rows animating in, no titles morphing between screens, no tilt.
2. **Labels (rubrics) are sentence case:** Libre Franklin 600, 13px, `letter-spacing: 0`, in `--rubric`. Never `text-transform: uppercase`.
3. **Smallest text is 13px.** The one exception is tab labels, at 12px.
4. **Dark mode primary buttons are warm ivory on navy text, not lavender.**
5. **Home blessings are Scripture, quoted exactly from the King James Version (confirmed by the owner, 2026-12-11), with a reference.** The full list is given below. Don't add, change or paraphrase lines.
6. No new dependencies.

## Part A: motion

1. **Tilt (U-50):**
   - Delete `src/lib/tilt.js`, and remove `useDeviceTilt` from `Opening.jsx` and `Hymns.jsx`.
   - Keep the hymn book's press state and the crest's draw-on.
2. **Title morphs (U-52):**
   - Delete every `layoutId` on titles: `Events.jsx`, `Announcements.jsx`, `Sermons.jsx`, `Hymns.jsx` (both), `Home.jsx`, `MessagePage.jsx`, `SermonPage.jsx`.
   - Remove the `titleLayoutId` prop from `Sheet.jsx` and its callers.
   - The tapped row keeps a `--brand-wash` pressed background until the sheet or page has finished opening, then clears it.
3. **List entrances (U-56):**
   - In `Events.jsx`, `Announcements.jsx`, `Sermons.jsx` and `Hymns.jsx`, rows are plain `<li>`, with no per-row `motion.li` and no delay.
   - The list container may fade in once, when its first data arrives: opacity 0 to 1 over 160 ms, ease-out. Never on a filter or search change.
   - In `design/app.css`, add `content-visibility: auto; contain-intrinsic-size: auto 3.75rem;` to `.list > li`.
4. **Springs (U-60), in `src/lib/motion.js`:**
   - `SPRING_TAB = { type: "spring", bounce: 0, duration: 0.28 }`.
   - `SPRING_SHEET = { type: "spring", bounce: 0, duration: 0.36 }`.
   - Add `SPRING_SHEET_FLICK = { type: "spring", bounce: 0.1, duration: 0.36 }`, used only when a sheet is released after an upward flick (velocity < -300).
   - **Tab change:** opacity only, 0 to 1 over 140 ms, with no `y`. Update `TAB_ENTER` and `TAB_ENTER_TRANSITION`.
5. **Launch (U-55), in `Opening.jsx` and `App.jsx`:**
   - The full crest drawing plays **only on the very first launch**. A tap anywhere skips it.
   - **Every later launch skips the Opening stage entirely,** going straight from loading to the app:
     - hide the native splash with `fadeOutDuration: 150` once the first tab has rendered;
     - the app shell fades in over 150 ms, ease-out.
   - Change the stage `AnimatePresence` from `mode="wait"` to the default, so stages cross-fade.
   - Test: with the opening already seen, the stage sequence never includes the opening.

## Part B: type and labels (U-11, U-47)

1. **`design/tokens.css`:** set `--t-micro: 0.8125rem` (13px). This is the smallest size used anywhere except tab labels.
2. **Tab labels:**
   - `.tab-label` is 0.75rem, weight 600, colour `--ink-2`;
   - the active label is 700 in `--brand`;
   - the labels still fit at 360px wide (check and report).
3. **Date stamp month** (`.date-stamp-month`): 0.75rem, 600.
4. **Full sentences:** any full sentence (such as the event sheet's calendar note, the favourites hint and the Settings explanations) is at least `--t-callout` (15px), and `--t-body` inside sheets.
5. **Rubrics:**
   - These classes become sentence case, Libre Franklin 600, 13px, `letter-spacing: 0`, colour `--rubric` (or their current colour if they aren't red), with no `text-transform`:
     - `.t-overline`, `.verse-ref`, `.teaser-ref`, `.row-ref`, `.sermon-facts dt`, `.new-mark`, `.hymnal-sub`, `.welcome-church`;
     - and any other class with `text-transform: uppercase`.
   - **Fix the source text** so it reads correctly in sentence case: "Today's verse", "Daily message", "Latest sermons", "Coming up", "Preacher", "New", "Uniting Presbyterian Church in Zambia".
   - **Scripture references** read "Isaiah 43:2", not "ISAIAH 43:2".
6. **Top bar** (`Chrome.jsx`): remove the "UPCZ" line above the branch name. The crest says it already.
7. **Test:** `tests/noUppercase.test.mjs` fails if any CSS file under `src/design/` contains `text-transform: uppercase`, or a `font-size` below `0.75rem`.

## Part C: dark mode colours (U-10)

1. **In `design/tokens.css`, dark theme:**

| Token | Value |
|---|---|
| `--brand` | `#ece8df` |
| `--brand-pressed` | `#d9d3c6` |
| `--on-brand` | `#121d4f` |
| `--brand-wash` | `rgba(236, 232, 223, 0.07)` |
| `--on-crest-2` | `#cfc9bd` |

2. **Light theme:** `--on-crest-2` becomes `#d8d3c8`.
3. **Selected and current states:** in dark mode, the active tab icon, links and selected states use `--ink`, and the red ribbon carries the accent.
4. **Check:** the existing token contrast tests still pass. Add pairs for `--on-brand` on `--brand` (dark) and `--on-crest-2` on the crest navy, both at least 4.5:1.

## Part D: dates and photos (U-12, U-13 app parts)

- **Time ranges:** no en dash or hyphen anywhere a time range is shown; use " to ". `grep -rn "–" src` must find nothing.
- **Event photos:** every `<img>` that shows an event or announcement photo (`Events.jsx` `.event-photo`, and others) gets `onError` that hides it, so a failed photo never shows the browser's broken-image icon.

## Part E: Scripture blessings (U-48)

In `src/lib/greeting.js`, every blessing becomes `{ text, ref }`.
- `ref` is the reference, or `null` for the two liturgical lines marked below.
- Replace the whole contents of `BLESSINGS`, `SUNDAY_BLESSINGS`, `SEASON_BLESSINGS` and the `blessing` of each `DAY_SALUTATIONS` entry with exactly these lines.
- Keep `SALUTATIONS`, `LOCAL_SALUTATIONS` and the `DAY_SALUTATIONS` texts as they are.

**early-morning**
- My voice shalt thou hear in the morning, O Lord. · Psalm 5:3
- They are new every morning: great is thy faithfulness. · Lamentations 3:23
- Weeping may endure for a night, but joy cometh in the morning. · Psalm 30:5
- Cause me to hear thy lovingkindness in the morning. · Psalm 143:8
- O satisfy us early with thy mercy. · Psalm 90:14
- I will sing aloud of thy mercy in the morning. · Psalm 59:16
- He wakeneth morning by morning, he wakeneth mine ear. · Isaiah 50:4
- O God, thou art my God; early will I seek thee. · Psalm 63:1

**morning**
- This is the day which the Lord hath made; we will rejoice and be glad in it. · Psalm 118:24
- Commit thy works unto the Lord, and thy thoughts shall be established. · Proverbs 16:3
- In all thy ways acknowledge him, and he shall direct thy paths. · Proverbs 3:6
- Be strong and of a good courage. · Joshua 1:9
- Seek ye first the kingdom of God, and his righteousness. · Matthew 6:33
- The joy of the Lord is your strength. · Nehemiah 8:10
- Let your light so shine before men. · Matthew 5:16
- Whatsoever ye do, do it heartily, as to the Lord. · Colossians 3:23

**afternoon**
- Come unto me, all ye that labour and are heavy laden, and I will give you rest. · Matthew 11:28
- They that wait upon the Lord shall renew their strength. · Isaiah 40:31
- The Lord is thy shade upon thy right hand. · Psalm 121:5
- Be still, and know that I am God. · Psalm 46:10
- My grace is sufficient for thee. · 2 Corinthians 12:9
- The Lord shall guide thee continually. · Isaiah 58:11
- He which hath begun a good work in you will perform it. · Philippians 1:6
- Casting all your care upon him; for he careth for you. · 1 Peter 5:7

**evening**
- Abide with us: for it is toward evening. · Luke 24:29
- Let not the sun go down upon your wrath. · Ephesians 4:26
- Peace be within thy walls. · Psalm 122:7
- Hitherto hath the Lord helped us. · 1 Samuel 7:12
- Let my prayer be set forth before thee as incense. · Psalm 141:2
- It is a good thing to give thanks unto the Lord. · Psalm 92:1
- To shew forth thy faithfulness every night. · Psalm 92:2
- Cast thy burden upon the Lord, and he shall sustain thee. · Psalm 55:22

**night**
- I will both lay me down in peace, and sleep. · Psalm 4:8
- He that keepeth thee will not slumber. · Psalm 121:3
- The darkness and the light are both alike to thee. · Psalm 139:12
- What time I am afraid, I will trust in thee. · Psalm 56:3
- The Lord bless thee, and keep thee. · Numbers 6:24
- Take therefore no thought for the morrow. · Matthew 6:34
- In the multitude of my thoughts within me thy comforts delight my soul. · Psalm 94:19
- When thou liest down, thou shalt not be afraid. · Proverbs 3:24

**SUNDAY_BLESSINGS**
- I was glad when they said unto me, Let us go into the house of the Lord. · Psalm 122:1
- Enter into his gates with thanksgiving, and into his courts with praise. · Psalm 100:4
- O come, let us worship and bow down. · Psalm 95:6
- Not forsaking the assembling of ourselves together. · Hebrews 10:25
- Thy word is a lamp unto my feet, and a light unto my path. · Psalm 119:105
- Serve the Lord with gladness. · Psalm 100:2

**SEASON_BLESSINGS**
- **advent:**
  - Prepare ye the way of the Lord. · Isaiah 40:3
  - The people that walked in darkness have seen a great light. · Isaiah 9:2
  - Behold, a virgin shall conceive, and bear a son. · Isaiah 7:14
  - Thy kingdom come. · Matthew 6:10
- **christmas:**
  - The Word was made flesh, and dwelt among us. · John 1:14
  - Glory to God in the highest, and on earth peace. · Luke 2:14
  - They shall call his name Emmanuel. · Matthew 1:23
  - Unto us a child is born, unto us a son is given. · Isaiah 9:6
- **lent:**
  - Turn ye even to me with all your heart. · Joel 2:12
  - Create in me a clean heart, O God. · Psalm 51:10
  - Man shall not live by bread alone. · Matthew 4:4
  - Draw nigh to God, and he will draw nigh to you. · James 4:8
- **holy-week:**
  - He stedfastly set his face to go to Jerusalem. · Luke 9:51
  - Watch and pray, that ye enter not into temptation. · Matthew 26:41
  - He was wounded for our transgressions. · Isaiah 53:5
- **easter:**
  - He is not here: for he is risen. · Matthew 28:6
  - O death, where is thy sting? · 1 Corinthians 15:55
  - Because I live, ye shall live also. · John 14:19
  - Why seek ye the living among the dead? · Luke 24:5
- **pentecost:**
  - They were all filled with the Holy Ghost. · Acts 2:4
- **epiphany and ordinary:** empty, as now.

**DAY_SALUTATIONS blessings**
- Christmas Day: Unto us a child is born, unto us a son is given. · Isaiah 9:6
- Easter Day: The Lord is risen indeed. · Luke 24:34
- New Year's Day: Thou crownest the year with thy goodness. · Psalm 65:11
- Good Friday: With his stripes we are healed. · Isaiah 53:5
- Pentecost: Come, Holy Spirit. · `null` (liturgy)
- Palm Sunday: Blessed is he that cometh in the name of the Lord. · Matthew 21:9

**Display and tests:**
- **Home** (`Home.jsx`): the blessing text, then its reference on the next line in the caption style, for example "Psalm 5:3". No reference line when `ref` is null.
- **Settings, About:** add one line, "Scripture quotations are from the King James Version."
- **`tests/greeting.test.mjs`:**
  - each part has **at least 8** blessings (was 12), with no repeats;
  - every line is still at most 80 characters, with no em dash and no exclamation mark;
  - every `ref` is null or matches `/^(\d )?[A-Z][a-z]+( [A-Z][a-z]+)* \d+:\d+$/`;
  - every test that reads `.blessing` as a string reads `.blessing.text` instead.

## Acceptance checks

1. **Always-run checks** for `mobile/`: `npm test`, `npm run lint` and `npm run build`, with no warnings.
2. **Greps** (paste each output; each must find nothing):
   ```bash
   grep -rn "layoutId" mobile/src
   grep -rn "useDeviceTilt\|lib/tilt" mobile/src
   grep -rn "text-transform: uppercase" mobile/src/design
   grep -rn "–" mobile/src
   grep -rn "motion.li" mobile/src
   ```
3. **In a browser at 412 × 839, if you can:**
   - a second launch goes straight to Home;
   - switching tabs has no bounce and no rise;
   - Home shows the Scripture line with its reference;
   - in dark mode, Continue and Add to calendar are ivory buttons with navy text.
   - If you can't run a browser, say so; Claude will check.

## Out of scope

- The website and dashboard (T13).
- Tier 3 and Tier 4 items: the snackbar, pull-to-refresh, hymn number search, and the Add to calendar progress.
- The local-language salutations: the owner is having a speaker check them.
