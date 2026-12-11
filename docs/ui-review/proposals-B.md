# Proposals from Designer B (motion, interaction, states, accessibility of interaction)

Lens weighting used: app = Jakub primary, Emil secondary (mobile app); dashboard = Emil primary (productivity); website = Jakub primary, Emil for nav and forms. Audience constraint applied throughout: low-end Android, costly data, older members.

### B-1. Make bottom sheets scroll, and drag only from the handle
- Surface: app
- Where: `mobile/src/components/Sheet.jsx:44-75`, `mobile/src/design/app.css:224-243` (`.sheet`, `.sheet-body`); used for event, announcement and saved-verse details in `mobile/src/App.jsx:421-434`
- Problem: `.sheet` has `max-height: 88%; overflow: hidden; touch-action: none` and `.sheet-body` has no overflow rule, while the whole `<motion.section>` has `drag="y"`. An event with a long description and the photo row, or a long announcement, is cut off at 88% and cannot be scrolled at all: every vertical finger movement drags the sheet instead. Under reduce motion `drag` is off, and there is still no scroll, so the bottom of the content is unreachable.
- Change: Make `.sheet` `display:flex; flex-direction:column`. Give `.sheet-body` `flex:1; min-height:0; overflow-y:auto; overscroll-behavior:contain; touch-action:pan-y; padding-bottom: calc(var(--safe-bottom) + var(--s-6))`. Remove `touch-action:none` from `.sheet` and put it only on a new header block (grip + title). Use `useDragControls()` with `dragListener={false}` and start the drag from `onPointerDown` on the header. Also start the drag from the body when `body.scrollTop === 0` and the finger moves down (check in `onPointerMove`), so pulling down at the top of the content still closes it, as on Android. Keep the existing `sheetShouldClose` momentum rule.
- Why: apple-design / motion cookbook "momentum-based dismissal" only works if scroll and drag don't fight; currently content is lost, which is a functional failure, not polish.
- Effort: M

### B-2. Stop hiding website content behind scroll reveal
- Surface: website
- Where: `presbyterian-web/components/UniversalComponents/scroll-reveal.js:4-29`, `presbyterian-web/app/globals.css:1911-1922`; used in `app/[branch]/page.js`, `app/(national)/page.js`, `app/[branch]/sermons/page.js`, `app/[branch]/about/page.js`, `app/(national)/contact/page.js`
- Problem: Every `.reveal` block starts at `opacity:0; translateY(30px)` and only appears when an IntersectionObserver fires after hydration, over 0.8 s, with up to 0.4 s extra delay. In the full-page capture `web/phone-chilanga.png` the "Words to carry through your day" and "We'd love to hear from you" sections are blank areas. On a slow 3G phone the text is invisible until the JS bundle arrives. There is no `prefers-reduced-motion` rule for `.reveal` (the reduce blocks at 3301 and 2937 skip it). This is the "uniform fade-in on every element" and "motion on mount for static content" slop pattern.
- Change: Make content visible by default. Delete the hide-by-default CSS; only hide when the script has run and marked the page: `html[data-reveal] .reveal:not(.visible) { opacity:0; transform:translateY(12px) }`, set `data-reveal` in a tiny inline script only when `matchMedia('(prefers-reduced-motion: no-preference)')` matches, and only for blocks whose top is below the first viewport at load. Transition `opacity 320ms cubic-bezier(0.22,1,0.36,1), transform 320ms same`; remove `reveal-delay-*`. Better still: remove `ScrollReveal` from text sections (announcements, devotion, contact) entirely and keep it on at most one image-led block per page.
- Why: motion anti-checklist (uniform fade-in, motion on mount for text); hallmark floor 7 (content visible with scripting off and reduced-motion fallback); low-bandwidth audience.
- Effort: S

### B-3. Remove the shared-title morphs between lists and detail views
- Surface: app
- Where: `mobile/src/screens/Events.jsx:215`, `Announcements.jsx:369`, `Sermons.jsx:195`, `Hymns.jsx:105` and `:149`, `Home.jsx:141`, `MessagePage.jsx:45`, `SermonPage.jsx:124`, `Sheet.jsx:541-545`
- Problem: Titles carry `layoutId`, so while the detail is open the list row's title is removed. In `app/light-06-event-sheet.png` the "Coming up" row behind the scrim shows a date stamp and a caption with no title; same in `light-14-announcement-body.png`. The morph is also between different fonts and sizes (Libre Franklin 16px/600 in the row, Newsreader 24-32px in the sheet or page), which motion scales as a bitmap-like stretch, and on pages the title flies on its own path while the page slides in from the right, so two motions disagree.
- Change: Delete every `layoutId` on titles. The sheet and page own their titles statically; the sheet's slide up and the page's slide in carry the continuity. If a link between row and detail is wanted, give the tapped row a `--brand-wash` pressed background that stays until the sheet is fully open (about 400 ms) and then clears.
- Why: Jakub "shared layout only when the element is truly the same"; Emil "should this animate at all"; current result is a visible bug.
- Effort: S

### B-4. Make the in-app "Reduce motion" switch actually reduce motion
- Surface: app
- Where: `mobile/src/App.jsx:114-121`, `mobile/src/lib/useSettings.js`, every `useReducedMotion()` call (`Sheet.jsx:12`, `Page.jsx:8`, `FirstRun.jsx:11`, `Crest.jsx:26`, `Opening.jsx:12`, `Hymns.jsx:38`, `App.jsx:57,197`), `mobile/src/design/base.css:268-271`
- Problem: The switch only sets `<MotionConfig reducedMotion="always">`. `useReducedMotion()` reads the phone's setting, not MotionConfig, so Sheet, Page, FirstRun and Crest keep their movement variants (motion then snaps the transforms, giving jumps instead of the promised "gentle fades"). CSS keeps its transitions, the skeleton pulse and the spinner, and the gyroscope tilt on Hymns stays on.
- Change: Replace each `useReducedMotion()` with `useReducedMotionConfig()` from motion/react (it honours MotionConfig). In `useReduceMotion`, also write `document.documentElement.dataset.motion = on ? "reduce" : ""`. In `base.css`, repeat the existing reduce rules under `:root[data-motion="reduce"]` as well as inside the media query. Pass the combined flag to `useDeviceTilt`.
- Why: motion skill "Accessibility is NOT optional"; a setting that does not do what it says breaks trust.
- Effort: S

### B-5. Stop skeletons and spinners flickering under reduced motion
- Surface: app
- Where: `mobile/src/design/base.css:268-269`, `mobile/src/design/app.css:398-399` (`.spin`), `:610-611` (`.skeleton` `sk-pulse`)
- Problem: The reduce rule sets `animation-duration: 1ms !important` but keeps `infinite`. A 1 ms infinite opacity loop is sampled at a random phase every frame, so skeletons flicker between 100% and 50% opacity: rapid flashing for exactly the people who asked for less motion.
- Change: In the reduce block (and `:root[data-motion="reduce"]` from B-4) add `.skeleton, .spin { animation: none !important; }`. Skeletons stay a still `--surface-sunk` block. The refresh button, when refreshing, shows the caption "Updating…" next to it instead of a turning icon.
- Why: motion skill accessibility reference (vestibular and flash safety).
- Effort: S

### B-6. Cut the launch ceremony to nothing on repeat launches
- Surface: app
- Where: `mobile/src/screens/Opening.jsx:6-17`, `mobile/src/App.jsx:217,352-368`
- Problem: Every launch after the first runs the native splash fade (200 ms), then `Opening` in "quick" mode for 650 ms, then its 350 ms exit, then (because of `AnimatePresence mode="wait"`) the app's 250 ms fade-in. That is about 1.4 s of waiting before any content, on every open, on phones that are already slow. The crest is already on the native splash.
- Change: Show the full crest drawing only on the very first launch (and make a tap anywhere skip it). On later launches skip the `Opening` stage entirely: go straight from `loading` to `app`, hide the native splash with `fadeOutDuration: 150` once the first tab has rendered, and give the app shell `opacity 0 to 1, 150 ms, ease-out`. Replace `mode="wait"` with the default mode so stages cross-fade instead of queueing.
- Why: frequency gate (a daily action gets subtle, fast motion; the delightful version is for the rare first time); perceived speed on low-end phones.
- Effort: S

### B-7. Remove per-row entrance animation from every list
- Surface: app
- Where: `Events.jsx:210-211`, `Announcements.jsx:360-361`, `Sermons.jsx:267-268`, `Hymns.jsx:100-101`
- Problem: Four lists stagger each row in with a spring (`delay: i * 0.04`). The hymn collection can hold hundreds of hymns, so hundreds of `motion.li` springs mount at once on a low-end phone. Because rows are keyed and filtered, each keystroke in the hymn search remounts rows and replays the rise, so results jitter while typing a number. Stagger on two or more lists in one app is the "stagger-spam" tell.
- Change: Render plain `<li>`. If anything moves, fade the whole list container once on first data arrival: `opacity 0 to 1, 160 ms, ease-out`, never on filter changes. For long hymn lists add `content-visibility: auto; contain-intrinsic-size: auto 3.75rem` to `.list > li`.
- Why: anti-checklist "stagger-spam-on-every-list"; Emil for utility lists; performance on low-end phones.
- Effort: S

### B-8. Make the off-canvas menus keyboard and screen-reader safe
- Surface: website, dashboard
- Where: `presbyterian-web/components/UniversalComponents/nav-client.js:94-129`, `app/globals.css:1925-1960`; `components/DashboardComponents/dashboard-shell.js:43-97`, `app/dashboard/dashboard.css:267-283`
- Problem: Both menus are only moved off screen with `translateX(-100%)` when closed, so their links stay in the tab order and in the screen-reader tree; a keyboard user tabs into invisible links. Neither moves focus into the menu on open, traps it, closes on Escape, or returns focus to the button. The website toggle has no `aria-expanded`/`aria-controls`, and the drawer slides in from the left although its button is on the right.
- Change: When closed, add `inert` and `visibility:hidden` (transition: `visibility 0s linear 340ms` on close, `0s` on open so the slide-out still shows). On open, focus the first link; on Escape or scrim tap, close and focus the toggle. Add `aria-expanded` and `aria-controls` to the website toggle and `aria-current="page"` to the active link. Slide the website drawer from the right (`right:0; translateX(100%)`, radius on the left side) to match the button, with `transform 300ms cubic-bezier(0.32,0.72,0,1)`; close at 220 ms (exits faster than entrances).
- Why: hallmark floor 6 (focus-visible and reachable controls); motion cookbook "origin-aware animations"; Jakub "exits subtler than entrances".
- Effort: M

### B-9. Give the app's sheet a close button and a real focus trap
- Surface: app
- Where: `mobile/src/components/Sheet.jsx:12-25,40-46`
- Problem: The sheet is `aria-modal` but Tab can leave it into the inert-looking tabs underneath (only the page stack uses `inert`, sheets don't). Focus lands on the whole panel, so TalkBack reads everything at once. There is no visible way to close it except dragging the grip or tapping the dim area; with reduce motion, dragging is off. Older members don't know the grip is a handle.
- Change: Add a 48 px close button (Phosphor `X`, `aria-label="Close"`) at the top right of the header. Focus the title (`tabIndex=-1`) on open. While open, set `inert` on `.tabs-layer` and any open `.page`. Keep Escape and Android back as now. Keep the grip as a visual affordance.
- Why: every action needs a visible, accessible path; reduce-motion users must not lose a function.
- Effort: S

### B-10. Move focus into pages when they open and back when they close
- Surface: app
- Where: `mobile/src/screens/Page.jsx:7-26`, `mobile/src/App.jsx:370-375`
- Problem: Opening Profile, Settings, a message, sermon or hymn makes `.tabs-layer` inert, which drops focus to `<body>`. TalkBack users hear nothing and have to explore to find the page. Closing does not return focus to the row they opened.
- Change: In `Page`, on mount focus the `h1.page-bar-title` (`tabIndex={-1}`, `preventScroll: true`) after the enter animation starts; remember `document.activeElement` before opening and restore it on unmount if it is still connected (same pattern as `Sheet.jsx:17-24`).
- Why: focus and keyboard behaviour is part of interaction design; consistency with Sheet.
- Effort: S

### B-11. Rebuild pull to refresh as a real gesture, and use it on every content tab
- Surface: app
- Where: `mobile/src/App.jsx:58-82,98-102`, `mobile/src/design/app.css:388-397`, `mobile/src/lib/gestures.js:10` (unused `rubberband`)
- Problem: `setPull` runs on every `touchmove`, re-rendering the whole tab screen per frame on low-end phones. The indicator follows linearly with no resistance, animates `height` (layout), gives no sign when the pull has gone far enough, and nothing says the refresh finished or failed. It exists only on Home.
- Change: Hold the pull in a `useMotionValue`, apply `rubberband(delta, 160)`, and render the indicator with `transform: translateY` and `opacity` only. At 64 px of travel, play `tap()` once and rotate the arrow 180° over 120 ms to say "release to refresh". On release past the threshold, spring the indicator to 48 px (`SPRING_SNAPPY`) and hold it while refreshing; then spring it back to 0 and show a 2 s caption under the heading: "Updated just now" or "Couldn't refresh. Showing what was saved on this phone." Enable it on Events, Sermons and Announcements too, refreshing their resources.
- Why: apple-design fluid gestures (1:1 follow, rubber band, threshold feedback); feedback on every action; performance on low-end phones.
- Effort: M

### B-12. Take the bounce out of utility motion and calm the tab change
- Surface: app
- Where: `mobile/src/lib/motion.js:4-14`, `components/Chrome.jsx:86`, `components/Sheet.jsx:28`, `App.jsx:94-96`
- Problem: The tab ribbon uses `bounce: 0.18` and the sheet open `bounce: 0.12`. Tabs are the most frequent action in the app; a wobble 100 times a week reads as playful, not calm. Each tab switch also replays a fade-and-rise (8 px, 240 ms) on content the user has already seen.
- Change: `SPRING_TAB = { type:"spring", bounce:0, duration:0.28 }`. Sheet opens with `bounce:0, duration:0.36`; keep a 0.1 bounce only when the sheet is released after a flick upward (velocity < -300). Tab change: opacity only, 0 to 1 over 140 ms, no `y`.
- Why: anti-checklist "bouncy springs on utility actions"; frequency gate; the brief's "respectful and calm".
- Effort: S

### B-13. One calm app-wide snackbar, with Undo for removing favourites
- Surface: app
- Where: `mobile/src/screens/Pages.jsx:132-146` (Favourites rows), `components/HeartButton.jsx:9-29`, share states in `Home.jsx:41-55`, `MessagePage.jsx:22-32`, `SermonPage.jsx:97-107`
- Problem: Tapping the heart in Favourites removes the row instantly with no way back; a mis-tap loses a saved hymn. Turning a heart off elsewhere gives no feedback at all. Share feedback is done three different ways, by swapping label text inside the button (layout shifts), and a failed share is silent.
- Change: Add one `Snackbar` above the tab bar (`bottom: calc(var(--tab-bar-h) + var(--safe-bottom) + 8px)`), `role="status"`, enter `y 16px to 0 + opacity, 200 ms ease-out`, exit `opacity, 150 ms`, auto-hide after 4 s (6 s when it has an action), one at a time. Use it for: "Removed from Favourites" with an "Undo" button (re-adds at the same position); "Saved to Favourites" (first time only, then the heart alone is enough); "Copied" / "Couldn't share. Try again." In Favourites, removed rows fade out over 150 ms before the list closes up.
- Why: feedback on every action, forgiveness for destructive taps; consistency across screens.
- Effort: M

### B-14. Show progress and a clear result for "Add to calendar"
- Surface: app
- Where: `mobile/src/screens/Events.jsx:53-70,103-119`
- Problem: While the calendar and notification permission prompts and writes run, the button only gets `disabled` with no visual change, so people tap again or think it failed. The added state reads "Added. Tap to remove", which makes the main button a remove button. Removing has no confirmation and no success signal.
- Change: Busy: label "Adding to your calendar…" with the 16 px spinner, `aria-busy`. Success: `tap()` haptic; button becomes a quiet, non-interactive line with a check, "In your calendar"; below it a small text button "Remove from my events". The status sentence below goes in `role="status"`. Removing shows the snackbar "Removed from your events" with "Undo" (B-13).
- Why: feedback on every action; one control, one meaning.
- Effort: S

### B-15. Fix the event sheet's icons breaking onto their own lines
- Surface: app
- Where: `mobile/src/screens/Events.jsx:79-82`, `mobile/src/design/base.css:162` (`img, svg { display:block }`), `app.css:637`
- Problem: The clock and pin icons are `display:block` from the base reset, so in `app/light-06-event-sheet.png` each icon sits alone on a line, the text drops below it and a trailing "·" dangles after the time.
- Change: Render the when and where as two rows: `<p class="sheet-fact">` with `display:flex; gap:var(--s-2); align-items:flex-start`, icon 16 px `flex:none; margin-top:2px`, then text. Drop the middle dots. Add `.inline-icon { display:inline-block }` for any other inline use.
- Why: a visible layout bug on a key screen.
- Effort: S

### B-16. Replace the website's lift-everything hover with one quiet rule
- Surface: website
- Where: `presbyterian-web/app/globals.css:130,199,307-345,812-833,864-873,1180-1187,1210-1220,1300-1308,1422-1432,1781-1786,1871-1894,1983-1987`
- Problem: Ministry, schedule, archive, project, activity and contact cards lift 6-8 px with heavy shadows and images zoom 1.08 over 0.4-0.6 s; buttons lift 2 px; footer links slide 4 px; drawer links pad-shift. All use `transition: all`, none is guarded by `(hover: hover)` (so taps leave cards stuck raised on phones), and none has a reduced-motion rule. This is the "hover-scale-on-everything" tell and makes the site feel templated.
- Change: Replace every `transition: all` with named properties. Inside `@media (hover:hover)` only: linked cards lift `translateY(-2px)` with `border-color` change, 180 ms `cubic-bezier(0.22,1,0.36,1)`; card photos `scale(1.03)` over 300 ms; buttons change colour only (press scale from the existing rule at 3255 stays). Remove lift from cards that are not links (schedule, activity if not linked), and the translate on footer and drawer links (use colour or underline). Under reduced motion, no transforms.
- Why: anti-checklist hover-scale; hallmark floor 2 (never `transition: all`); taste skill "linked card lifts 2px, photo zooms 1.02-1.03".
- Effort: S

### B-17. Stop the pulsing "live" dot
- Surface: website
- Where: `presbyterian-web/app/globals.css:1144-1155` (`.live-dot`, `@keyframes pulse`)
- Problem: An infinite opacity pulse on the live indicator, with no reduced-motion rule. Pulsing indicators are the first item on the AI-slop list, and constant blinking is restless on a church page.
- Change: Static 8 px red dot beside the words "Live now". If any motion is kept, one soft opacity pulse 3 times (1.2 s each) when the card first appears, then still; none under reduced motion.
- Why: anti-checklist "pulsing indicators: flag any instance".
- Effort: S

### B-18. Simplify the banner carousel's text entrance
- Surface: website
- Where: `presbyterian-web/app/globals.css:3271-3274` (`hero-rise`), `2971-2981` (`hero-drift`), `3277-3278` (`pa-materialise`)
- Problem: Each slide change (every few seconds) replays a 0.9 s blur(6px) plus 22 px rise on the title, text and buttons, staggered. Blurring large text is expensive on low-end phones and makes the words unreadable for about a second on every slide; the photo also drifts for 10 s. The photo dialog uses blur as well.
- Change: First slide on page load: title and text `opacity 0 to 1 + translateY(8px to 0)`, 360 ms, ease-out, 60 ms apart, no blur. Later slide changes: a 400 ms cross-fade of the whole slide only, no text re-entrance. Keep `hero-drift` but at `scale(1.03)` over 8 s, and only on the first slide. Dialog: drop the `filter`, keep opacity + 8 px over 220 ms.
- Why: anti-checklist "blur-everywhere entrances"; perceived speed on low-end phones.
- Effort: S

### B-19. Animate project progress with transform, once
- Surface: website
- Where: `presbyterian-web/components/UniversalComponents/scroll-reveal.js:32-51`, `app/globals.css:1409-1414`
- Problem: The progress fill is reset to `0%` by script and then animated with `width` over 1.5 s. Width animation is layout work (hallmark floor 2); with JS late, the bar briefly shows 0% and a screenshot or screen reader sees the wrong value; no reduced-motion rule.
- Change: Keep the real width in the HTML. Animate a `transform: scaleX(0 to 1)` with `transform-origin: left`, 700 ms `cubic-bezier(0.22,1,0.36,1)`, triggered once by the observer; none under reduced motion. Put the percentage as text next to the bar and give the bar `role="progressbar"` with `aria-valuenow`.
- Why: hallmark floor 2; performance; accessibility.
- Effort: S

### B-20. Calm, accessible feedback on the contact form
- Surface: website
- Where: `presbyterian-web/components/UniversalComponents/contact-form.js:6-10,24,62-69`
- Problem: Success reads "Message Sent Successfully! Thank You." (exclamation mark and title case break the owner's rules). The status `div` has no live region, so screen-reader users never hear the result; focus stays on the button. Pending text is "Submitting...".
- Change: Pending: "Sending your message…". Success: replace the form with a panel (`role="status"`, `tabIndex=-1`, focused) reading "Thank you. Your message has reached the church office." with a quiet "Send another message" button; fade in 200 ms. Error: `role="alert"`, keep what was typed, focus the first invalid field. Labels to sentence case ("Full name", "Phone number", "Email address").
- Why: owner's copy rules; feedback on every action; accessible status.
- Effort: S

### B-21. Make the first tap on a lazy page respond at once
- Surface: app
- Where: `mobile/src/App.jsx:11-28,369`
- Problem: Pages and sheet bodies are lazy chunks with `<Suspense fallback={null}>`. On a slow phone the first tap on a sermon, message, hymn or Settings does nothing visible for a few hundred ms (chunk parse), which reads as a missed tap, so people tap twice.
- Change: After the app stage is shown, preload the chunks in `requestIdleCallback` (fallback `setTimeout 1500`): `import("./screens/Pages.jsx")`, `MessagePage`, `SermonPage`, `Hymns`, `Events`, `Announcements`. Change the fallback for pages to a page shell (the `page-bar` with Back and the title) so the slide starts at once and content fills in.
- Why: perceived speed on low-end phones; immediate feedback on touch.
- Effort: S

### B-22. Staged progress for uploads in the dashboard
- Surface: dashboard
- Where: `presbyterian-web/components/DashboardComponents/media-upload.js:29-55,86-89`; same pattern in `sermon-upload.js`, `image-field.js`, `item-photos.js`
- Problem: The only feedback while a photo is shrunk and up to 4 MB is sent over a slow connection is the button saying "Adding…". On mobile data this can take a minute with no sign of life, and volunteers re-submit or leave.
- Change: Show staged text in the existing `role="status"` line: "Making the photo smaller…", then "Sending the file (2.1 MB). On a slow connection this can take a minute.", and after 20 s "Still sending. Please keep this page open." Show the chosen file's name and size under the input as soon as it is picked. Disable the file input while busy.
- Why: feedback on every action, honest waiting states for non-technical staff on costly data.
- Effort: S

### B-23. A proper confirmation for "Delete my information"
- Surface: app
- Where: `mobile/src/screens/Pages.jsx:283-295`, `mobile/src/App.jsx:323-339`
- Problem: The first tap arms the row ("Tap again to erase everything on this phone") and it never disarms, so a later stray tap, even minutes later, wipes everything. After the wipe the person lands on the welcome screen with no word that it worked.
- Change: Replace the double tap with the existing Sheet: title "Delete everything on this phone?", the same list of what goes, a red "Delete" button and a quiet "Keep my information" button (focused by default). After the wipe, the welcome screen shows a notice at the top: "Your information has been removed from this phone."
- Why: destructive actions need an explicit, reversible-until-confirmed step and a result.
- Effort: S

### B-24. Larger tab labels for older members
- Surface: app
- Where: `mobile/src/design/app.css:133-139` (`.tab-label` uses `--t-micro` 11 px), `tokens.css:53`
- Problem: Tab labels are 11 px in grey `--ink-3`. They are the app's main navigation and the audience includes older people on small, dim phones.
- Change: `.tab-label { font-size: 0.75rem; font-weight: 600 }`, active 700 in `--brand`. Inactive colour `--ink-2`. Keep `minmax(3.5rem, max-content)` columns; at 360 px "Announcements" still fits at 12 px.
- Why: touch and legibility for the stated audience.
- Effort: S

### B-25. Number-first hymn search with the right keyboard
- Surface: app
- Where: `mobile/src/screens/Hymns.jsx:83-88`, `mobile/src/lib/hymns.js`
- Problem: In church people are told a number. The search is `type="search"` with the letter keyboard, and typing "212" still needs a tap on the row.
- Change: Above the search add a "Hymn number" field with `inputMode="numeric"`, `enterKeyHint="go"`, 56 px tall serif digits. On Enter, if an exact number exists, open that hymn directly; if not, show "There is no hymn 212 in this book." Keep the title search below. Also add `enterKeyHint="next"` to the first-run name and branch fields and `"done"` to email in `FirstRun.jsx:238-254`.
- Why: interaction fitted to the real task; fewer steps for the most common action.
- Effort: S

### B-26. One way of saying "saved copy" across all tabs
- Surface: app
- Where: `mobile/src/screens/Announcements.jsx:350`, `components/SavedNote.jsx`, `screens/Home.jsx:21-38`
- Problem: Announcements prints its own "You're offline. Showing what was saved on this phone." while other tabs use `SavedNote`; only Home says how old the saved copy is. People can't tell whether an announcement list is from today or last month.
- Change: Use `SavedNote` everywhere and extend it: when `source === "cache"`, add the age from `fetchedAt` using `timeAgo`: "Couldn't reach the church's server. Showing what was saved on this phone 3 hours ago." with a "Try again" text button. Announcements passes its full entry.
- Why: consistent offline states; honest freshness for an offline-first app.
- Effort: S

### B-27. Swipe between months in the events calendar
- Surface: app
- Where: `mobile/src/screens/Events.jsx:126-172`
- Problem: Changing month needs the small arrow buttons and the grid swaps with no sense of direction. On a phone the expected gesture is a horizontal swipe.
- Change: Wrap the grid in `motion.div drag="x"` with `dragConstraints={{left:0,right:0}}`, `dragElastic: 0.2`. On release, if `|offset.x + project(velocity.x)| > 80`, change month. Animate the new grid in from the swipe side: `x: ±24px to 0, opacity 0 to 1, 180 ms ease-out`; the arrow buttons use the same direction. Reduced motion: no drag translation, 120 ms cross-fade, arrows only.
- Why: apple-design velocity-based gestures; spatial consistency.
- Effort: M
