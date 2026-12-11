# Designer A: proposals (typography, colour, layout, imagery, copy, AI tells)

Overall read: the Android app already has a voice of its own ("a well-made church book": warm paper, Newsreader, red rubrics, a hymnal ribbon on the active tab). The public website is the weak surface: it is the textbook 2024 AI church template (cream ground, navy hero with nothing in it, red tracked-caps eyebrow with a hairline, a serif heading with one coloured italic word, cards that fade in on scroll, "Come as you are" copy). The dashboard is plain and mostly sound. Most proposals below pull the website toward the app's system so the three surfaces read as one church.

### A-1. Fix the serif that silently falls back to Times
- Surface: website
- Where: `presbyterian-web/app/globals.css` lines 2087, 2219, 2232, 2264, 2328, 2352, 2484, 2514, 2532 (and `font-family: 'Inter'` at 100 and 174); screens `web/desk-chilanga_sermons_dQw4w9WgXc0.png` ("Walking in faith", "More Sermons", "About This Sermon"), `web/desk-nope-not-a-branch.png` ("We couldn't find that page.")
- Problem: fonts are loaded with `next/font/local` (`app/fonts.js`), which registers generated family names, but these rules ask for the literal names `'Playfair Display'` and `'Cormorant Garamond'`. The browser cannot find them and renders Times New Roman. The sermon page and the 404 are visibly in a different, cheaper face from the rest of the site.
- Change: replace every literal family with the variables: `font-family: var(--font-playfair), Georgia, serif;` (or the new serif from A-2) and `var(--font-cormorant)`. Replace `'Inter', sans-serif` with nothing (body already gets `inter.className`) or a `--font-sans` variable. Add a lint rule or a grep test that fails on `font-family: '` in `globals.css`.
- Why: one system, one heading scale with its faces actually loaded (taste `system.md`, "heading-scale, font-load"; Hallmark Floor 1: every font through a token).
- Effort: S

### A-2. One type system for all three surfaces: the app's Newsreader and Libre Franklin
- Surface: all
- Where: `presbyterian-web/app/fonts.js`, `app/layout.js`, `app/globals.css`, `app/dashboard/dashboard.css`; app tokens in `mobile/src/design/tokens.css`
- Problem: the website uses three families (Inter, Playfair Display, Cormorant Garamond for the motto), the dashboard uses Inter only, the app uses Newsreader and Libre Franklin. A member who opens the app and then the website sees two different churches. Playfair Display at weight 700 with tight tracking is the most common "elegant" AI-template serif; Inter is the default model sans.
- Change: on the website load Newsreader (variable, opsz axis, latin subset only, about 60 KB) and Libre Franklin (variable, latin, about 40 KB) via `@fontsource-variable` and `next/font/local`, exported as `--font-serif` and `--font-sans`. Headings: Newsreader 500, `font-optical-sizing: auto`, letter-spacing -0.015em at display sizes; body and UI: Libre Franklin 400/600, 17px body on the public site. Drop Playfair and Inter. Keep Cormorant only if the crest motto needs it, else set the motto in Newsreader small caps via `font-variant-caps: all-small-caps` inside the crest component only. Dashboard: switch Inter to Libre Franklin and set only `.dash-heading` (page h1) in Newsreader 500, so staff tools carry the family resemblance without becoming decorative. Net font bytes on the website drop (three families to two).
- Why: one strict system per product (taste `system.md`); the owner's goal of "not generic": the app's pairing is the strongest, least templated choice already made; consistency across surfaces is a brief priority.
- Effort: M

### A-3. Stop the coloured italic word in every heading
- Surface: website (and dashboard page editor help text)
- Where: `Utilities/pageSchema.json` (every `*word*` default: "One family. *Many houses.*", "Every generation, *every season*", "Gather *together*", "News from *our church*", "Teaching that *transforms*", "Faith in *action*", "Making a *difference*", "We'd love to *hear* from you", "Moments *we have shared*" and more); CSS `.section-title em`, `.nat-h2 em`, `.hero-slide-title em`, `.hero h1 em` in `globals.css`; screens `web/desk-home.png`, `web/desk-chilanga*.png`
- Problem: every single heading on the site has one word set in italic and in a second colour (lavender `--em #33479e` / `#aab8ec`). This is the single most recognisable AI-landing-page tell, and here it appears 15+ times. On the phone it breaks headings into odd shapes ("We'd love to / *hear* from you").
- Change: (1) remove the `*...*` markers from every heading default in `pageSchema.json`; (2) in CSS set heading `em` to `font-style: italic; color: inherit;` so any staff-typed emphasis stays a plain italic in the heading's own colour, never a second colour; (3) reserve italic for scripture quotations and hymn choruses, as the app already does (`Chorus line`, the verse on the message page).
- Why: Hallmark Floor 3 ("never one italic word inside a roman heading"); taste `system.md` "highlight by contrast, never by colour; colour inside a word once a page at most"; heads one weight and one colour.
- Effort: S

### A-4. Rewrite the website's default copy in plain church English
- Surface: website
- Where: `presbyterian-web/Utilities/pageSchema.json` (defaults), mirrored backend copy
- Problem: the defaults are model-written stock lines. Examples: "Empowering young hearts to live boldly for Christ through worship, discipleship, and fellowship that transforms lives", "purpose-driven discipleship", "authentic community", "Teaching that transforms", "Faith in action", "Making a difference", "Faith is not a building you visit on a Sunday. It is a family you belong to every day" (contrast frame), "Come as you are. Leave as family." (two-fragment heading), "We'd love to hear from you" used twice, "Walking in Faith, Living in Love", "We envision a vibrant, Christ-centered church where every believer is equipped...". Also a factual error for a Presbyterian church: `minister_role: "Lead Pastor"`.
- Change: replace with plain, specific defaults that name things (taste: a noun in every heading). Proposed set:
  - National hero: title "Uniting Presbyterian Church in Zambia", text "Congregations across Zambia, worshipping every Sunday. Find the one nearest you.", button "Find a congregation".
  - welcome_text: "We are a Reformed church with congregations in towns and villages across Zambia. Every congregation meets on Sunday, and visitors are welcome at any of them."
  - fellowships_title: "Fellowships"; youth_text "For young people aged 13 to 35: Bible study, choir and service in the community." (staff fill real ages and days); same shape for children, men, women: who it is for, when it meets, what it does. Keep the verse references, they are real.
  - events_title: "Events across the church"; events_text: "Conferences, assemblies and celebrations from every congregation."
  - closing_title: "Visit a congregation this Sunday"; closing_text: "Services start between 08:00 and 10:00. Each congregation's page has its times and address."
  - Branch tagline: "{branch} congregation"; welcome_text: "Sunday service at {time}, {address}. Everyone is welcome." (filled from service times, see A-8).
  - About: banner_title "About {branch}"; minister_role "Minister"; drop the "We envision a vibrant..." vision default and leave the vision empty until staff write one.
  - Sermons: banner_title "Sermons"; banner_text "Sermons preached at {branch}, newest first."
  - Projects: banner_title "Projects and events"; projects_title "Projects"; activities_title "Coming up"; past_title "Past events".
  - Contact: banner_title "Contact the national office"; form_text "Send a question or a prayer request. The office replies by email."
  - Footer text: "Uniting Presbyterian Church in Zambia." Nothing else.
- Why: taste `copy-tells.md` (slop words empower/transform, contrast frames, two-fragment headings, the footer sign-off, virtue words); copy should state the one hard fact a visitor needs (where and when). The brief: plain English, calm.
- Effort: M

### A-5. Never hide content behind scroll reveals
- Surface: website
- Where: `components/UniversalComponents/scroll-reveal.js`, 40 uses across `app/(national)/page.js`, `app/[branch]/*`; CSS `.reveal` at `globals.css` 1911-1922; screens `web/desk-home.png` (Fellowships section is a 600px empty band), `web/desk-chilanga.png` (Daily devotion, Contact sections empty), `web/desk-chilanga_about.png` (a whole empty screen), `web/phone-*.png`
- Problem: every card, row and paragraph starts at `opacity: 0` and waits for an IntersectionObserver. In every full-page screenshot large sections are blank. The same happens to real visitors on slow phones while JavaScript is still loading, to "print page", to reader modes and to search previews. The stagger delays (`reveal-delay-1..4`) are pure decoration.
- Change: delete `ScrollReveal` usage from cards, rows and text (replace with the plain children). If one moment of motion is wanted, keep a single entrance on the hero title only (`opacity 0 to 1, translateY 8px to 0, 400ms, ease-out`, once on load, disabled under `prefers-reduced-motion`). Remove `.reveal*` CSS and `useProgressObserver`.
- Why: taste "Never: a card, row or tile that fades in on scroll; a fade-in on every section"; Hallmark Floor 7 (content visible without scripting); motion anti-checklist "stagger spam on every list"; low-end phones.
- Effort: S

### A-6. Replace the floating "Which branch are you from?" card with an inline strip
- Surface: website
- Where: `components/UniversalComponents/my-branch.js` and its CSS; screens `web/desk-home.png`, `web/desk-contact.png` (card covers the Phone contact card), `web/phone-chilanga.png` (covers today's verse), `web/desk-chilanga_sermons*.png`, `web/desk-chilanga_about.png` (covers the Vision list)
- Problem: a centred card floats over the page at the fold on every page and hides real content (the phone number on Contact, the verse, the mission text). There is also a second, permanent "Set as my branch / Church-wide site" band above the footer, so the same question is asked twice.
- Change: remove the floating card. Put the question in one 48px strip directly under the hero, full width, in the page's own ground with a top and bottom hairline: national site: "Choose your congregation and we'll open it first next time" plus a select and a "Save" button; branch site: "Is {branch} your congregation?" with "Yes, open it first" (primary) and "No" (text button). After an answer the strip collapses to nothing and the footer band keeps "Change my congregation". Never overlay content.
- Why: taste layout rules (nothing lies on anything else, nothing under a fixed bar); one main action per screen; respect for older users who do not know how to dismiss overlays.
- Effort: M

### A-7. Fix the footer: dead links, repeated "Home", wrong copyright
- Surface: website
- Where: `components/UniversalComponents/footer-client.js` lines 23, 28, 48-60, 67; screens `web/desk-chilanga_4.png` crop of `desk-chilanga.png`, `web/phone-chilanga.png`
- Problem: Facebook, YouTube, Give, bottom Privacy and Terms all link to `#`. "Home" appears in two columns. Branch footers read "Copyright © 2026 Chilanga. All rights reserved." (Chilanga is not the legal owner). Column heads "NAVIGATE / CHURCH / CONNECT" are tracked caps. On a phone the footer is about 900px tall, longer than most page sections.
- Change: render a link only when it has a real target (hide Facebook/YouTube/Give until the branch or national settings hold a URL; point bottom Privacy to `/privacy`, drop Terms until a page exists). One link list: the page links, then "Find a congregation", "Privacy", "Contact". Remove the column headings. Legal row: "© 2026 Uniting Presbyterian Church in Zambia". On phones lay the links in a two-column grid (min-height 44px each) so the footer is about 400px.
- Why: taste checklist "every link lands"; `copy-tells.md` footer sign-off; respect for costly data (no dead taps).
- Effort: S

### A-8. Give the hero a real subject: a photograph or the one fact people come for
- Surface: website
- Where: `components/UniversalComponents/hero-carousel.js`, `globals.css` `.hero-slide` (2964-2990), `Utilities/heroSlides.mjs`; screens `web/desk-home.png`, `web/desk-chilanga.png`, `web/phone-home.png`
- Problem: without a photo the hero is an 88vh flat navy field with a red glow (`radial-gradient ... rgba(200,16,46,.42)`, `#2a1838` purple stop) and the right 60% empty. On a phone the text ends halfway and the second half is blank navy. The branch hero gives no service time or address: the one thing a visitor needs.
- Change: (1) cap the hero at `min-height: min(72vh, 40rem)` desktop and `auto` with 48px bottom padding on phones, so it ends with its content. (2) When there is no photo, fill the right column (desktop) or the area under the text (phone) with a fact card in the same flat navy, hairline border `rgba(255,255,255,.18)`, no glow: on a branch "Sunday service / 09:00 / Chilanga Road, Chilanga / Get directions"; on the national page "Today's verse" with reference. (3) Ask each branch for one real photograph of its building or congregation in the dashboard (Pages > Home > Banner photo, with guidance "a wide photo of your church or a Sunday service, taken in daylight"), served as AVIF/WebP at 800w and 1600w. (4) Remove the red radial glow and the purple `#2a1838` stop; flat `--navy` only. (5) Remove the 10 s `hero-drift` zoom.
- Why: taste "show the real thing on every screen", "one hard fact on the first screen", "a remote place: its region's landscape"; no gradient glows outside tech; low data cost (one optimised photo, none when absent).
- Effort: M

### A-9. Make the website header opaque and drop the pill nav
- Surface: website
- Where: `globals.css` `.nav` (120-133), `.nav-links` (176-200), `--nav-bg`; screens every `web/desk-*.png` (lavender header band over navy hero)
- Problem: the header is `rgba(250,246,238,.85)` with `backdrop-filter: blur(20px)` over a navy hero, which reads as a lavender band. The links sit in a rounded pill container with a shadowed navy active pill: the generic SaaS nav. It also uses `transition: all 0.4s` (17 instances of `transition: all` in `globals.css`). Backdrop blur on a fixed bar costs real frames on low-end Android.
- Change: `.nav { background: var(--cream); backdrop-filter: none; border-bottom: 1px solid var(--line); }` (dark: `--cream` dark value). Remove the pill container: links are plain 15px Libre Franklin 500 in `--text-soft`, the active one in `--heading` with a 2px `--red` underline 6px below the baseline (mirrors the app's red ribbon on the active tab). Replace every `transition: all` with the named properties (`color, background-color, border-color 150ms ease-out`).
- Why: taste `system.md` Nav (opaque ground, hairline, no blur, no floating pill); Hallmark Floor 2 (never `transition: all`); violet drift; performance on low-end phones.
- Effort: S

### A-10. Remove the lavender and violet drift in dark mode and accents
- Surface: all
- Where: app `mobile/src/design/tokens.css` dark `--brand: #b3c3f2`, `--brand-pressed`, `--on-crest-2`; web `--em: #aab8ec`, `.hero-slide-title em #f58a96`, `.hero-slide` gradient `#2a1838`, live-stream card glow, `.daily-verse` navy-to-red gradient (`globals.css` 616-620); screens `app/dark-03-firstrun-filled.png`, `app/dark-06-event-sheet.png`, `app/dark-09-sermon-page.png` (periwinkle "Continue", "Add to calendar", "Watch on YouTube"), `web/phone-dark-chilanga_sermons.png` (purple glow)
- Problem: in dark mode the app's primary buttons are pale periwinkle with black text; on the web the italic words and glows drift to lavender and purple. None of these colours are in the crest. Lavender is a strong AI-palette tell and cheapens the navy and red identity.
- Change: app dark mode: `--brand: #ece8df` (the warm ivory already used for text), `--on-brand: #121d4f` (crest navy, 10.8:1), `--brand-pressed: #d9d3c6`, `--brand-wash: rgba(236,232,223,.07)`; active tab icon and links use `--ink` with the red ribbon carrying the accent. Web: delete the purple and red gradients (flat `--navy`), and after A-3 there is no `--em` colour to tune. Keep red only for rubrics, the ribbon, "Overdue" and destructive actions.
- Why: taste `system.md` "never violet or lavender"; "one accent at most, from the client" (the crest red); consistency between app and web dark modes.
- Effort: S

### A-11. Retire the tracked-capitals eyebrow everywhere
- Surface: all
- Where: web `.section-label`, `.nat-eyebrow`, banner pills ("ABOUT US", "SERMONS & MESSAGES"), footer heads, `.nav-title span` ("CHURCH"); app `.t-overline`, `.brand-name` ("UPCZ"), `.verse-ref`, `.teaser-ref`, `.row-ref` ("JOHN 10:11"), `.sermon-facts dt`, `.new-mark`, `.hymnal-sub`, `.welcome-church`; dashboard sidebar group labels ("WORKSPACE", "CONTENT"); screens `web/desk-chilanga.png`, `app/light-04-home.png`, `app/light-09-sermon-page.png`
- Problem: almost every section on every surface opens with a small red label in tracked capitals, on the web also with a hairline dash before it. The web eyebrow repeats the heading under it ("EVENTS / Gather together", "ANNOUNCEMENTS / News from our church"). It is the section template tell, and 11px tracked caps are hard to read for older members.
- Change: web: delete the eyebrows and the banner pills; the h2 alone names the section (after A-4 the headings are nouns). App: keep the red rubric idea (it is the service-book voice) but set it in sentence case, Libre Franklin 600, 13px, letter-spacing 0, `--rubric`: "Today's verse", "Daily message", "Latest sermons", "Coming up". Scripture references in sentence case with a thin space ("John 10:11"), not caps. Remove "UPCZ" above the branch name in the top bar (the crest already says it). Dashboard: sidebar group labels 13px sentence case `--muted`.
- Why: Hallmark Floor 9 (never a label in tracked capitals, never an eyebrow); taste `system.md` (labels 13px/500, never tracked caps; nothing under 13px); `copy-tells.md` section template.
- Effort: S

### A-12. Raise the app's smallest text to 13px
- Surface: app
- Where: `mobile/src/design/tokens.css` `--t-micro: 0.6875rem` (11px), `app.css` `.date-stamp-month` 0.625rem (10px), `.hymnal-sub` 0.625rem, tab labels, `.row-ref`, `.sermon-facts dt`; `--t-caption` 13px used for running text such as the event sheet note and favourites hint
- Problem: tab labels, date stamp months, rubrics and references are 10 to 11px. Many members are older and use mid-range phones at default font scale. Captions at 13px are also used for sentences people must read ("Adding it puts it in your phone's calendar...").
- Change: `--t-micro: 0.8125rem` (13px) and use it as the floor everywhere; tab labels 12.5-13px with `Announcements` shortened to "News" so five labels fit at 412dp; date stamp month 12px 600; any full sentence uses `--t-callout` (15px) minimum, `--t-body` (16px) in sheets. Keep sizes in rem so Android font scaling still works.
- Why: taste `system.md` "nothing under 13px; text people read is 16px or more"; audience (older members, low-end screens).
- Effort: S

### A-13. One shape for events on web and app: date-led rows, no empty picture boxes
- Surface: website (aligning to app)
- Where: `components/ProjectsComponents/item-board.js`, branch home "Life in our church" glimpse, `.pa-card`, `.pa-media` CSS; screens `web/desk-chilanga.png` (Women's guild meeting card is 200px of beige with a calendar icon), `web/desk-chilanga_projects-and-events.png` (broken image on Harvest thanksgiving), `app/light-05-events.png` (good pattern)
- Problem: an event without a photo renders as a large placeholder panel with a faint calendar glyph: an empty visual. A failed image shows the browser's broken-image icon (web and app sheet `app/light-07-event-past-sheet.png`). The app already has a better pattern: a date stamp, title, "Thursday 17 December · 09:00 · Vestry", chevron.
- Change: on the web render events as the app's row: 56px date stamp (day in Newsreader 24px, month 12px red), title 18px 600, meta line 15px `--text-soft` written as "Thursday 17 December, 09:00, Vestry" (commas, no middle dots), hairline between rows, the whole row a link. Show a photo only when one exists, as a 4:3 thumbnail at the row's right (96px phone, 160px desktop). Add `onError` that removes a failed `<img>` (web `item-board.js`, app `Events.jsx` `.event-photo`). Projects keep cards only when they have photos.
- Why: taste "every visual renders, never an empty ground"; cross-surface consistency; fewer bytes.
- Effort: M

### A-14. One date and time format, en-GB, everywhere
- Surface: all
- Where: web `app/[branch]/sermons/*` ("December 7, 2026", "November 30, 2026"), event meta ("9:00 AM – 11:00 AM" with spaced en dash), announcements ("7 December 2026"); app `Sermons.jsx` ("7 December 2026"), `SermonPage.jsx` ("Monday, 7 December 2026"), Home ("Monday 7 December"), `Events.jsx` ("09:00–11:00"); dashboard ("Tue 15 Dec, 17:05 to 19:05"), `datetime-local` showing "mm/dd/yyyy" in `desk-dashboard_content_chilanga_sermons_new.png`
- Problem: at least five formats across three surfaces, including US month-first dates and AM/PM, and a spaced en dash that reads as an em dash (the owner bans em dashes).
- Change: one helper per codebase (`Utilities/dates.mjs`, `mobile/src/lib/dates.js`) using `Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lusaka" })`. Formats: long "Thursday 17 December" (add year only when not this year), short "17 Dec", time 24h "09:00", ranges "09:00 to 11:00" (word "to", as the dashboard already does). Set `<html lang="en-GB">` on the web and dashboard so native date inputs show dd/mm/yyyy.
- Why: one fact, one wording (taste checklist "fact-agree"); local convention for Zambia; owner's no-dash rule.
- Effort: S

### A-15. Fix the app event sheet's broken meta line
- Surface: app
- Where: `mobile/src/screens/Events.jsx` lines 79-82, `design/app.css` line 637 `.sheet-para .inline-icon`; screens `app/light-06-event-sheet.png`, `app/light-07-event-past-sheet.png`
- Problem: the clock and pin icons render as blocks on their own lines (a global `svg { display: block }` wins), so the sheet reads: icon / "Thursday 17 December · 09:00-11:00 ·" / icon / "Vestry", with a dangling middle dot.
- Change: replace the run-on paragraph with a two-row list: `<dl class="sheet-facts">` rows of `[icon 18px][text]` in a 24px/1fr grid, gap 8px 12px, text 16px `--ink`: row 1 "Thursday 17 December, 09:00 to 11:00", row 2 "Vestry". No middle dots. Same component for sermons ("Preached by Rev Mwale").
- Why: hierarchy and legibility for the one fact the sheet exists to give; Hallmark Floor 10 (no middle-dot-joined meta strings).
- Effort: S

### A-16. Let the home blessing be Scripture, with its reference
- Surface: app
- Where: `mobile/src/lib/greeting.js` `BLESSINGS`, `SUNDAY_BLESSINGS`; Home under the greeting (`app/light-04-home.png`: "Halfway through the day, and still held by grace.")
- Problem: the list mixes real verses with invented literary lines in a model's house voice: "Halfway through the day, and still held by grace.", "Before the house wakes, a quiet moment with God.", "Still awake? You are not alone in the quiet." (question answered at once), "A new day, and grace enough for all of it.", "Come as you are. There is a place for you." These are the lines that make the app sound generated, under a greeting that is otherwise warm and specific (the local-language salutations are excellent).
- Change: keep only lines that are Scripture or established liturgy, and show the reference after each in the caption style: "Come to Me, all who are weary, and I will give you rest. Matthew 11:28". Use one translation consistently (name it in Settings > About). Remove the invented lines; 6 to 8 verses per part of day is enough. Keep DAY_SALUTATIONS and LOCAL_SALUTATIONS.
- Why: taste `copy-tells.md` (house voice, invented specifics, the reveal); the church's own words carry more weight than a model's; a reference is a real fact.
- Effort: S

### A-17. One name for things: congregation, "in Zambia", the branch's title
- Surface: all
- Where: web metadata and nav ("Uniting Presbyterian Church In Zambia" with capital "In", `app/layout.js`, `nav-client.js`, footer); branch nav "Chilanga / CHURCH"; app first run "Your branch" over "Search for your congregation" (`FirstRun.jsx`, `BranchPicker.jsx`); app top bar "UPCZ / Chilanga"; dashboard "Branch content", "Choose your branch"
- Problem: the church's name is miscapitalised on every web page; the same unit is called branch, congregation and church, sometimes in one field ("Your branch" / "Search for your congregation").
- Change: name "Uniting Presbyterian Church in Zambia" everywhere. Pick "congregation" for members (website and app: "Your congregation", "Find a congregation", "Set as my congregation") and keep "branch" only inside the dashboard where staff already use it, or use "congregation" there too; the owner decides, but one word per audience. Branch identity: "Chilanga congregation" in the web header, in Newsreader 18px, no caps subline.
- Why: plain English, one wording per fact (taste copy rules); trust: getting the church's own name right.
- Effort: S

### A-18. Rebuild the dashboard Hymns list in the dashboard's own patterns
- Surface: dashboard
- Where: `app/dashboard/(staff)/hymns/hymns-admin.js` lines 96-127, 175; screen `dash/desk-dashboard_hymns.png`
- Problem: the page looks unfinished next to Meetings or Pages: filter "tabs" are bare links, the search box has no border, each hymn row is 100px tall with a stray hairline and "Edit Delete" as adjacent plain words, the row text uses an em dash ("English Hymns 1 — Sample hymn", also line 175 "number — existing ones"), and delete uses `window.confirm`.
- Change: use the Deliverables tab strip (`Yours to prepare / Handed in to you` style) for All / Tumbuka / Chewa / English; a bordered search input 44px on its own row; a compact list like Pages (`desk-dashboard_pages.png`): row = number in tabular figures 48px column, title 16px, "2 verses and chorus" 14px muted, Edit as a quiet button and Delete as an icon button with label, rows 56px. Copy: "English Hymns 1: Sample hymn". Use the existing `confirm-dialog.js` for delete with "Delete hymn 1, Sample hymn? Members' phones lose it at their next update."
- Why: one system (taste `system.md`); owner's no-em-dash rule; staff are not technical and need consistent controls.
- Effort: M

### A-19. Write the change history as sentences with people's names
- Surface: dashboard
- Where: `Utilities/staffAdmin.mjs` `ACTION_WORDS`, `changeSummary` (lines 125-138); screens `dash/desk-dashboard.png`, `dash/phone-dashboard.png` ("t08admin bulk_import the hymn “30 hymns (30 new, 0 updated)”", "t08admin create the hymn")
- Problem: raw action codes and usernames leak into the first screen staff see.
- Change: map every backend action: `create` "added", `update`/`changed` "changed", `delete` "deleted", `bulk_import` "imported", `publish` "published"; special-case bulk import to "imported 30 hymns (30 new)". Show the person's full name when known ("Grace Banda added the hymn English Hymns 900"), username only as fallback. Page names in words: "the Chilanga home page" not "the page “home”". Add a test that fails when an action has no entry in `ACTION_WORDS`.
- Why: microcopy left unwritten is a tell (`copy-tells.md`); staff audience.
- Effort: S

### A-20. Give "Needs your attention" words, not coloured dots
- Surface: dashboard
- Where: `app/dashboard/(staff)/page.js` attention list, `dashboard.css`; screen `dash/desk-dashboard.png`
- Problem: priority is shown only by a red, amber, grey or navy dot. Colour-only meaning fails colour-blind staff and is the "decorative status dot" tell. Elsewhere the dashboard already has good word chips ("Overdue", "To do", "No reply yet").
- Change: replace the dot with the same chip component at the end of the line: "Overdue" (red tint), "Reply needed" (amber tint), "Due Mon 14 Dec" (neutral), "Next meeting" (neutral), "No message for tomorrow" (neutral). Sort overdue first. Keep the chevron.
- Why: Hallmark Floor 10 (no decorative status dots); WCAG 1.4.1 use of colour; one chip style across the dashboard.
- Effort: S

### A-21. Keep the sticky save bar off the last field
- Surface: dashboard
- Where: `dashboard.css` sticky form footer; screens `dash/desk-dashboard_content_chilanga_sermons_new.png` (bar covers "Hide this sermon from the website"), `dash/desk-dashboard_content_chilanga_details.png` (bar over the map)
- Problem: the floating "Add sermon / Cancel" and "Save changes" bar overlaps the form's final checkbox and the map controls; it also floats with a gap at its left, detached from the card.
- Change: give the form `padding-bottom: calc(var(--savebar-h, 72px) + 16px)`; make the bar full width of the main column with an opaque `--surface` ground and a top hairline, buttons left-aligned to the card's content edge.
- Why: taste checklist "nothing lies on anything else or under a fixed bar"; equal edges.
- Effort: S

### A-22. Quiet the "No Live Stream Currently" banner
- Surface: website
- Where: `app/[branch]/sermons/page.js` live block, `.live-cta` CSS, `pageSchema.json` offline_*; screens `web/desk-chilanga_sermons.png`, `web/phone-dark-chilanga_sermons.png` (title wraps to three lines at 40px)
- Problem: the absence of a stream gets the largest, boldest element on the page (Inter 700, Title Case, navy panel with purple-red glow, shadow), and "Browse Archive" scrolls to an archive that sits directly below.
- Change: when offline, render one line above the archive list, 16px `--text-soft`, with a small grey dot-free icon: "Sunday services are streamed live on YouTube at 09:00." (time from service times; omit the sentence if the branch has no channel). When live, show the big panel: "Live now: Sunday service" with "Watch live" primary button, flat navy, no glow. Remove `offline_button`.
- Why: hierarchy follows importance; no gradient glows; sentence case; fewer words.
- Effort: S

### A-23. Lay out About as reading, not as two mismatched cards
- Surface: website
- Where: `app/[branch]/about/page.js`, mission/vision CSS; screens `web/desk-chilanga_about.png`, `web/phone-chilanga_about.png`
- Problem: Mission is a filled navy card with a glow blob, Vision a white card with a shadow and red bullets: two card styles side by side for two paragraphs of text, with a 400px-tall navy block on phones.
- Change: one text column (max 62ch) on `--cream`: h2 "Our mission" then the paragraph at 19px Newsreader; h2 "Our vision" then the paragraph and the list as plain lines separated by hairlines, no bullets. Then the minister with a real photo (square, 240px) beside name and role. No cards, no shadows.
- Why: taste "one card style", "card is barely there"; a page about words carries type (Hallmark Shape, words material).
- Effort: S

### A-24. Remove the grain overlay and the decorative quote mark
- Surface: website
- Where: `globals.css` `body::after` (feTurbulence SVG, fixed, z-index 9999), `.daily-verse::before` (20rem quote glyph), `.hero-slide-photo` drift
- Problem: a full-screen fixed noise layer composited over every frame costs scroll performance on low-end Android and adds an "AI texture" look; the giant faint quote mark is another stock flourish.
- Change: delete `body::after` and `.daily-verse::before`; delete `hero-drift`. Flat grounds only.
- Why: taste "other kinds get flat grounds; no grain, print or gradient"; audience on low-end phones.
- Effort: S

### A-25. Sentence case for every label, button and heading
- Surface: all
- Where: web: "Find a Branch" (nav, footer), "Projects & Events", "Email Us", "Join Us This Sunday", "Browse Archive", "Back to Sermons", "More Sermons", "About This Sermon", "Past Sermons", "No Live Stream Currently", "Our Mission"; app is already mostly sentence case
- Problem: web mixes Title Case and sentence case; the app and dashboard use sentence case. The ampersand in "Projects & Events" reads as a template label.
- Change: "Find a congregation", "Projects and events", "Email us", "Sunday service times", "Back to sermons", "More sermons", "About this sermon", "Past sermons". Update `pageSchema.json` defaults and hard-coded strings in `nav-client.js`, `footer-client.js`, sermon components.
- Why: taste `system.md` "sentence case everywhere"; consistency with app and dashboard.
- Effort: S

### A-26. Collapse the app's Favourites empty state into one message
- Surface: app
- Where: `mobile/src/screens/Pages.jsx` (Favourites); screens `app/light-16-favourites.png`
- Problem: four section headings, each with a boxed card saying "Tap the heart on ... to keep it here": four repetitions of the same instruction, a wall of boxes on an empty screen.
- Change: when nothing is saved show one block: a 32px outline heart, "Nothing kept yet" (Newsreader 22px), and "Tap the heart on a verse, message, sermon or hymn to keep it here. Favourites stay on this phone." (16px). Show section headings only for kinds that have items.
- Why: empty states as designed moments, not filler (Hallmark patterns: states); fewer words per screen.
- Effort: S

### A-27. Drop the gyroscope tilt on the crest and hymn books
- Surface: app
- Where: `mobile/src/lib/tilt.js`, `screens/Opening.jsx` line 13, `screens/Hymns.jsx` line 39
- Problem: the crest and hymnbook covers rotate with the phone's orientation sensor. It reads as a tech demo in a church book, keeps a sensor listener running, and can unsettle motion-sensitive users (it is not tied to the in-app Reduce motion toggle shown in `app/light-18-settings.png`, only to the OS setting).
- Change: remove `useDeviceTilt` from both screens; keep the hymnbook press state (scale 0.98, 110ms) and the crest draw-on at opening. If kept at all, gate it on the app's own Reduce motion setting as well as the OS one.
- Why: taste house rule 5 "no tilt"; motion frequency gate (Emil: should this animate at all?); battery on low-end phones.
- Effort: S

### A-28. Use the app's muted ink on the web: fix low-contrast meta text
- Surface: website
- Where: `globals.css` `--muted: #7a7a7a` (light), used for dates, event meta, nav subtitle; screens `web/desk-chilanga.png` ("5 December 2026", "Thursday · 9:00 AM"), `web/desk-chilanga_sermons_dQw4w9WgXc0.png`
- Problem: `#7a7a7a` on `--cream #faf6ee` is 3.98:1, below WCAG AA for small text. Dates and times are exactly what members need to read.
- Change: `--muted: #5f5a52` (warm grey, 6.3:1 on cream) and keep `--text-soft #4a4a4a` for secondary paragraphs; meta text 15px minimum. Dark value `#979189` passes (6.0:1) and can stay.
- Why: taste `system.md` contrast rules (muted 4.5:1 at least; on a place every text 4.5:1); older readers outdoors on phone screens.
- Effort: S
