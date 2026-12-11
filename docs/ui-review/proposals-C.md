# Designer C proposals (IA, flows, forms, states, system, accessibility)

### C-1. Stop hiding website content behind the scroll reveal
- Surface: website
- Where: `presbyterian-web/components/UniversalComponents/scroll-reveal.js`, `app/globals.css` lines 1911-1922 and 3289, used on `app/(national)/page.js`, `app/(national)/contact/page.js`, `app/[branch]/page.js`, `about/page.js`, `sermons/page.js`
- Problem: `.reveal` starts at `opacity: 0; translateY(30px)` and only appears when an IntersectionObserver fires. The full-page screenshots show this as large blank sections: `web/desk-home.png` ("Welcome home" and "Every generation" sections are empty), `web/desk-chilanga.png` (daily devotion and "get in touch" empty), `web/phone-chilanga_sermons.png` (the whole archive grid is missing), `web/phone-contact.png` (contact form missing). On a slow phone, during hydration, in print, in "find in page", and in any crawler or preview, that content does not exist. There is no `prefers-reduced-motion` rule for `.reveal`, and it uses the browser `ease`. `useProgressObserver` also animates `width` on project bars.
- Change: make content visible by default. Add the hidden state only under `html.js-reveal` (set by a tiny inline script) and only inside `@media (prefers-reduced-motion: no-preference)`. Reduce to an 8px rise and 0.4s with `cubic-bezier(0.2, 0, 0, 1)`, never on archive cards or form sections (keep it to at most one section head per page). Replace the progress-bar width animation with `transform: scaleX()` from `transform-origin: left`.
- Why: hallmark Floor 7 and 62 (content visible without script, reduced-motion fallback), Floor 2 (never animate width); craft.md § 5 "one reveal per page, visible by default". For members on costly data and slow phones, invisible content reads as a broken page.
- Effort: S

### C-2. Rebuild the Hymns admin on the dashboard's own patterns
- Surface: dashboard
- Where: `app/dashboard/(staff)/hymns/hymns-admin.js`; screenshot `dash/desk-dashboard_hymns.png`
- Problem: this page looks like a different product. Each row is tiny grey meta text (`dash-row-meta`) reused from the history list, with "Edit Delete" as two bare links on a second line and a stray rule; the list is 30 rows of identical boxes with no title weight. Row text uses an em dash (`{hymn.number} — {hymn.title}`, line 118), breaking the owner's rule, and so does the import help. Delete uses `window.confirm` (line 87) while every other page uses `confirm-dialog.js`. The edit form opens below the whole list, off screen. Bulk import asks volunteers to paste a JSON array.
- Change: render the list as the same row component used by Sermons and Announcements (title in body weight, "English Hymns 901" and "2 verses" as meta, the whole row a link to `/dashboard/hymns/[id]`), paginate or virtualise at 50, and move edit and new into their own routes with the standard form layout and sticky save bar. Collection filter as the standard tab row with counts. Delete through `useConfirm` and only on the edit page. Replace JSON import with "Paste hymns as text" (number and title on the first line, a blank line between verses, "Chorus:" prefix) parsed on the server, plus a preview table before applying. Remove every em dash.
- Why: hallmark flow.md § App screens, "the shell is the project's own" and one container recipe; craft.md § 9 (delete takes a secondary style, tables before cards). Staff are not technical: JSON is a wall.
- Effort: M

### C-3. Let the organiser answer their own invitation
- Surface: dashboard
- Where: `app/dashboard/(staff)/meetings/[id]/page.js` line 61; `components/WorkspaceComponents/meeting-panel.js` (`MyAnswer`)
- Problem: the overview says "1 meeting invitation to answer" and the meetings list shows an "Answer needed" badge (`dash/desk-dashboard_meetings.png`), but on the meeting page (`desk-dashboard_meetings_1.png`) there is no way to answer: `MyAnswer` is hidden when `meeting.is_organiser`. The person is sent to a dead end, and "Who's coming" shows them as "No reply yet" forever.
- Change: either count the organiser as attending automatically (server side, and drop them from the "to answer" counts), or render `MyAnswer` for organisers too. Prefer auto-attending with a small "You're attending. Change" link, since the planner almost always attends.
- Why: hallmark flow.md § App screens (every state has a way forward); every alert on the overview must lead somewhere actionable.
- Effort: S

### C-4. Move the "Which branch are you from?" prompt out of the content
- Surface: website
- Where: `components/UniversalComponents/my-branch.js`, `.mybranch-prompt` in `app/globals.css`; screenshots `web/phone-contact.png`, `web/phone-chilanga_sermons.png`, `web/phone-chilanga_projects-and-events.png`, `web/desk-home.png`, `web/desk-chilanga.png`
- Problem: the prompt floats over the hero seam on every page. On phones it covers the first card: the email card on Contact, the "No Live Stream" card on Sermons, the event date card on Projects. On branch pages the same question is asked twice (floating card and the "Set as my branch" strip above the footer).
- Change: on the national home only, render it as an inline row in normal flow directly under the hero ("Your branch: [select] Open"), never positioned over content. On branch pages drop the floating card and keep only the footer strip, reworded "Make Chilanga my branch". After a choice, replace the strip with "Your branch: Chilanga. Change". Do not show it on Contact, Privacy or the 404.
- Why: hallmark Floor 12/44b (nothing covering the hero's content), flow.md (a modal or overlay is the last answer, after inline). Older members on small screens should not have to dismiss things to read.
- Effort: M

### C-5. One branch hub instead of "Branch content" plus "Pages"
- Surface: dashboard
- Where: `Utilities/dashboardNav.mjs`, `app/dashboard/(staff)/content/page.js`, `app/dashboard/(staff)/pages/page.js`; screenshots `desk-dashboard_content.png`, `desk-dashboard_pages.png`
- Problem: a minister who wants to change something on their branch's website must guess between "Branch content" (announcements, sermons, events, ministers, contact) and "Pages" (the wording of Home, About, Sermons). For a superuser the Branch content page repeats the same 10-card grid once per branch (2 branches already make a 1550px page; 20 branches will make it unusable), and "Pages" repeats the same four links per branch. The cards' descriptions also leak "AI draft settings" and "Find a Branch pin" jargon.
- Change: make `/dashboard/branch/[slug]` the single hub, with a branch switcher (a select at the top, remembered in the URL) for people with more than one branch. Hub sections: "On your website" (Announcements, Sermons, Events and projects, Ministers, Service times, Contact and map, Page wording), "Daily messages" (Daily messages, Written sermons), "Private" (Media library). The sidebar shows one "Your branch" item for branch staff and "Branches" for superusers (list, then hub). National pages get their own "National site" item. Show a count or status on each card ("2 showing", "No message for tomorrow") so the hub doubles as a to-do list.
- Why: IA by the user's mental model (their church, then the thing to change), not by data type; hallmark flow.md § App screens, "standard patterns beat invented ones", density over repeated grids.
- Effort: L

### C-6. Fix muted-text contrast on all three surfaces
- Surface: all
- Where: `app/dashboard/dashboard.css` `--d-text-3: #737a86`; `app/globals.css` `--muted: #7a7a7a`; `mobile/src/design/tokens.css` `--ink-3: #64686f`
- Problem: `--d-text-3` is 3.93:1 on the dashboard background `#f5f4f1` and 4.32:1 on white, and it carries all help text, meta rows and sidebar group labels at 11 to 13px (`desk-dashboard_content_chilanga_sermons_new.png` help lines, "Chilanga · 10 Dec, 23:47"). Website `--muted` is 3.98:1 on `--cream`. These are the lines that tell non-technical staff what to type.
- Change: set `--d-text-3: #5f6672` (about 5.5:1 on `#f5f4f1`) and website `--muted: #66625b` (warm, about 5.6:1 on cream); keep `--ink-3` in the app but check it on `--paper-deep`. Raise dashboard help and meta text from 0.8125rem to 0.875rem. Add a contrast check for these token pairs to the test suite.
- Why: craft.md § 2 (body 4.5:1, target 7:1); older staff and members.
- Effort: S

### C-7. One label voice across the surfaces: red rubrics in sentence case, no tracked capitals
- Surface: all
- Where: website `.section-label`, `.page-banner-label`, footer column heads, `.pa-card-kind` (`app/globals.css`); dashboard `.dash-sidenav-label` (dashboard.css line 293) and the "ON YOUR WEBSITE", "PRESBYTERY", "BRANCH MEETINGS" group labels; app `.home` section labels, `.welcome-church`, `.sermon-facts dt`, `.new-mark`, `.verse-ref` (`mobile/src/design/app.css` lines 414, 458, 482, 790, 820, 857, 863, 868)
- Problem: all three surfaces lean on small uppercase tracked labels: "WELCOME HOME", "OUR FELLOWSHIPS", "FIND A BRANCH" pills on the web; "WORKSPACE / CONTENT / PEOPLE / SITE" in the sidebar; "DAILY MESSAGE", "LATEST SERMONS", "COMING UP", "PREACHER" in the app. It is the single most common generated-UI tell, and at 10 to 11px it is hard for older eyes.
- Change: keep the app's lovely idea (red rubrics, as a service book prints them) but set them the way a service book does: Newsreader italic, sentence case, `--rubric` colour, one step above caption size, no letter spacing ("Daily message", "Coming up", "Preacher"). Use the same rubric class on the website for any section opener that survives C-8, and drop the pill and the red dash. In the dashboard, set sidebar group labels and card-group labels in the body face, sentence case, `--d-text-2`, untracked. Remove the "FIND A BRANCH", "CONTACT US", "PROJECTS & EVENTS" pills from page banners entirely, since the nav already says where you are.
- Why: hallmark Floor 9 and gate 67 (no tracked caps labels), craft.md § 7 (open a section with nothing, or with a fact). The rubric keeps identity and makes it specific to a church.
- Effort: M

### C-8. Retire the "one italic coloured word" headings and the generic headline copy
- Surface: website
- Where: `RichText` titles from `Utilities/pageContent.mjs` defaults and `--em` in `app/globals.css`; screenshots `web/desk-home.png` ("One family. *Many houses.*", "Every generation, *every season*", "Gather *together*", "Come as you are. *Leave as family.*"), `web/desk-find-a-branch.png` ("for you *near you*"), `web/desk-chilanga.png` ("A place of *grace,*", "News from *our church*", "Life in *our church*", "We'd love to *hear* from you"), `web/phone-chilanga_projects-and-events.png` ("Faith in *action*", "Making a *difference*", "Moments *we have shared*"), 404 ("find *that page.*")
- Problem: every heading on the site uses the same move: a roman serif line with one word set in a lighter italic navy. Repeated 15+ times it reads as a template, and the copy behind it is interchangeable with any church site ("Teaching that transforms", "Faith in action", "Making a difference"). "There's a place for you near you" says "you" twice.
- Change: set every heading in one style (Newsreader or the chosen serif, one weight, `--heading`). Drop `--em` styling from `RichText` headings (keep italics only for book and hymn titles). Rewrite default heads as plain statements of what is below, for example: Find a Branch "Find a branch near you"; Sermons "Sermons from Chilanga"; Projects "Events and projects at Chilanga"; branch home sections "Announcements", "Today's message", "Coming up at Chilanga"; national hero "One church, many branches across Zambia". Owners can still edit wording in Pages.
- Why: hallmark Floor 3 and gate 38iii (the accented word), craft.md § 6 swap test (a head that fits any church is rewritten with a noun only this church has).
- Effort: M

### C-9. Give the website the app's typefaces
- Surface: website, dashboard
- Where: `presbyterian-web/app/fonts.js` (Inter, Playfair Display, Cormorant Garamond), `app/layout.js`; `app/dashboard/dashboard.css`; app tokens in `mobile/src/design/tokens.css`
- Problem: the app is set in Newsreader and Libre Franklin and feels like a church book; the website uses Playfair Display plus Inter (the most common generated pairing) plus Cormorant as a third family; the dashboard uses Inter. The three surfaces of one church do not look related, and the 404 heading (`web/desk-nope-not-a-branch.png`) even renders in a different serif.
- Change: self-host Newsreader (variable, latin subset, roman plus italic) and Libre Franklin (variable) on the website through `next/font/local`, as the app already ships them; map `--font-playfair` usages to `--font-serif` and body to `--font-sans`; delete Cormorant and Playfair. In the dashboard use Libre Franklin as the one family (Newsreader only for the "UPCZ Staff" wordmark). Net font weight drops because one family is removed.
- Why: hallmark gate 1 (Inter as display) and 37 (three families); cross-surface consistency so a member moving from the app to the website recognises it.
- Effort: M

### C-10. Lead the Sermons page with the latest sermon, not "No Live Stream"
- Surface: website
- Where: `app/[branch]/sermons/page.js` lines 28-70 and 98; `.live-card-offline` in `globals.css`; screenshot `web/phone-chilanga_sermons.png`
- Problem: when nothing is live (almost always) the first thing on the page is a big gradient card announcing an absence: "No Live Stream Currently" in Title Case with a "Browse Archive" button that scrolls down. The card's navy-to-red gradient renders as purple. "Past Sermons" switches to a sans heading. Dates are formatted `en-US` ("Dec 7, 2026") while the rest of the site says "7 December 2026".
- Change: when not live, render the newest sermon as a feature (thumbnail, title, date, preacher, "Watch" button) in that slot, and start the grid from the second. When live, show the live card on a flat `--navy` panel with no gradient. Heading "Earlier sermons" in the page's serif. Format dates with the shared en-GB formatter (see C-12).
- Why: hallmark gate 2a (purple gradient), craft.md § 6 empty states (say what is there, not what is missing); the job of the page is "watch a sermon".
- Effort: S

### C-11. Put the Find a Branch search on the first screen
- Surface: website
- Where: `app/(national)/find-a-branch/page.js`, `components/LocatorComponents/church-locator.js`; screenshots `web/desk-find-a-branch.png`, `web/phone-find-a-branch.png`
- Problem: the banner (pill, two-line 96px heading with very loose leading, one sentence) fills the whole first screen; the search box starts at y 640 on desktop and below the fold on phones. Results cards show the placeholder phone "0000" as if real, and "Visit this branch" and "Directions" are red text links beside an outlined "Set as my branch" button, three actions of three styles.
- Change: reduce the banner to a title line and one sentence (about 200px), with the search input and "Find the nearest to me" inside the banner. On phones show the list first and the map behind a "Show map" toggle (saves data). On cards: branch name as the link to the branch, one "Directions" text link, and "Make this my branch" as a quiet text button; hide phone and address lines when empty or placeholder.
- Why: hallmark Floor 12 (headline, sentence and primary action visible at 1280x800), craft.md § 9 (one primary style); the audience's main task is finding a church.
- Effort: M

### C-12. One date and time format everywhere, without dashes
- Surface: all
- Where: `presbyterian-web/Utilities/DateFormatter.js` (en-US), `app/(national)/page.js` line 19, sermons page line 98, `send-email.js` line 42; website event meta "9:00 AM – 11:00 AM" (`web/phone-chilanga_projects-and-events.png`); app `mobile/src/screens/Events.jsx` line 75 ("09:00–11:00"); dashboard "17:05 to 19:05"
- Problem: the website shows 12-hour times with an en dash, the app 24-hour with an en dash, the dashboard 24-hour with "to"; sermon dates are US order. Zambia uses day-month order, and the owner bans dashes.
- Change: one shared formatter per codebase (`en-GB`, 24-hour): dates "Thursday 17 December" (add the year only when not this year), times "09:00 to 11:00". Replace every `'en-US'` call. In the app change the template on Events.jsx line 75 to use " to ".
- Why: consistency across surfaces; owner's no-dash rule; craft.md § 6 punctuation.
- Effort: S

### C-13. Make change history read like a sentence about a person
- Surface: dashboard
- Where: `Utilities/staffAdmin.mjs` `changeSummary` and `ACTION_WORDS`; `app/dashboard/(staff)/page.js` "Recent changes"; `history/page.js`; screenshots `desk-dashboard.png`, `desk-dashboard_history.png`
- Problem: rows read "t08admin bulk_import the hymn “30 hymns (30 new, 0 updated)”" and "t08admin create the hymn …": raw action codes fall through because `ACTION_WORDS` lacks them, and the actor is a username rather than a name. The same edit shows twice in a row ("changed the page home" twice). The filter asks for a "Username".
- Change: add every server action to `ACTION_WORDS` ("added", "imported", "deleted", "hid", "showed") and fall back to "changed", never the code. Show the person's full name (username only on hover/title). Collapse consecutive identical entries ("changed the Chilanga home page (2 times)"). Rename the filter "Person" with a name picker.
- Why: hallmark craft.md § 6 (write as the owner would say it); staff are not technical.
- Effort: S

### C-14. Church structure as one table, not five tall cards
- Surface: dashboard
- Where: `app/dashboard/(staff)/structure/page.js`, `components/WorkspaceComponents/office-list.js`, `add-presbytery.js`; screenshot `desk-dashboard_structure.png`
- Problem: the page is a single 415px column of five identical cards, 2400px tall, with 15 "Appoint" buttons and the right half of a 1440 screen empty. The warning that branches are not in a presbytery sits at the very bottom, and the fix lives on a different page (Branches).
- Change: one full-width table: rows are the synod then each presbytery; columns Moderator, Clerk, Treasurer, Branches. An empty office cell shows "Not appointed" with an "Appoint" text button inline; a filled cell shows the name with "Change". Put the "Not in a presbytery yet: Chilanga, Kanyama" notice at the top with a select per branch to place it right there. "Add a presbytery" as a small form under the table. On phones restack each row as a labelled block.
- Why: hallmark flow.md § App screens "tables before cards", "density is the design"; craft.md § 9 tables.
- Effort: M

### C-15. One primary button per view in the dashboard
- Surface: dashboard
- Where: `components/WorkspaceComponents/deliverable-panel.js` ("Hand it in"), `checklist-editor.js` (three "Save"), branch content list pages; screenshots `desk-dashboard_meetings_1.png`, `desk-dashboard_checklists.png`
- Problem: the meeting page shows a filled navy "Hand it in" under every deliverable plus the outlined header actions; Checklists shows three filled "Save" buttons. When everything is primary, nothing is, and the eye cannot find the next step.
- Change: in deliverable rows, make "Hand it in" a secondary (outlined) button and promote only the most urgent (overdue first) to primary, or move the action to the row's right edge beside the status chip. In Checklists, one form with one sticky "Save checklists" bar, shown only when something changed (reuse `unsaved-changes.js`).
- Why: craft.md § 9 (one filled primary per page, F4).
- Effort: S

### C-16. Standardise the dashboard page header, back link and form shell
- Surface: dashboard
- Where: `app/dashboard/dashboard.css`, all `(staff)/**/new` and `[id]` pages; screenshots `desk-dashboard_meetings_new.png`, `desk-dashboard_documents_new.png`, `desk-dashboard_content_chilanga_sermons_new.png`, `desk-dashboard_staff_new.png`
- Problem: forms are built three ways. Meetings and Documents "new" use a narrower centred column starting at x 524 with no panel and a grey "Meetings" crumb; Sermons, Staff and Branch forms use the full column starting at x 380 inside a white panel with a "← All sermons" crumb and a sticky save bar. "Optional" is written "(optional)" in some forms and "optional" in others. Filter submits are "Apply" on content lists and "Show" on Staff, History and Media. The sticky save bar on long forms overlaps the map and checkbox (`desk-dashboard_content_chilanga_details.png`, `..._sermons_new.png`).
- Change: build a `PageHeader` (back link with an arrow icon, branch name as a quiet line, title, one sentence, actions right) and a `FormPage` shell (one max width, 44rem, left-aligned with the page header, no outer panel; fieldsets separated by hairlines; sticky save bar with bottom padding equal to its height so nothing sits underneath). One optional marker, "(optional)". One filter verb, or none (C-17).
- Why: hallmark F15 page invariants (one container width, one primary style), flow.md "one container recipe".
- Effort: M

### C-17. Filters apply themselves
- Surface: dashboard
- Where: Sort on content lists (`desk-dashboard_content_chilanga_sermons.png`, `..._announcements.png`), Staff branch filter, History filters, Media filters
- Problem: every select needs a separate "Apply" or "Show" button press, a pattern from server forms that staff often miss (they change the select and nothing happens).
- Change: submit the GET form on `change` (and on input debounce for the search field) with a `<noscript>` submit button kept for no-JS. Keep state in the URL as now.
- Why: flow.md § App screens (state lives in the URL, motion is state); fewer steps for non-technical users.
- Effort: S

### C-18. Show progress when the dashboard is loading on a slow connection
- Surface: dashboard
- Where: no `loading.js` exists anywhere under `app/dashboard/`; sidebar links use `prefetch={false}` (`components/DashboardComponents/dashboard-shell.js`)
- Problem: on a 3G connection a click on a sidebar link or a list row gives no feedback for several seconds; staff click again or think it is broken.
- Change: add `loading.js` to `(staff)` and to the heavier routes (meetings, content lists, history) rendering a skeleton in the shape of the page header and three list rows. In the sidebar, use `useLinkStatus` (or `useTransition` + router) to show the clicked item as current with a small inline spinner after 300ms.
- Why: flow.md § App screens (every region that loads data has loading, empty, error and full); craft.md § 6 loading timing.
- Effort: M

### C-19. Empty states that say what to do next
- Surface: dashboard
- Where: Documents (`desk-dashboard_documents.png`), Notifications (`desk-dashboard_notifications.png`), Media library ("There are no files yet."), Ministers, Church structure ("None placed here yet"), meeting Documents panel
- Problem: empty states are a centred sentence in a dashed box with no action; Media library puts a large upload form above a one-line "There are no files yet." and filters for an empty list. Notifications prints "You're up to date." and then a second empty box.
- Change: one `EmptyState` component: left-aligned, what belongs here in one line, and the one action that fills it ("Add a document", "Share a document with this meeting", "Upload the first photo"). Hide filters and search while the list is empty. In Media, show the list (or empty state) first and the upload as a button that opens the form. Notifications: one line only.
- Why: craft.md § 6 empty states ("what is empty, why it matters, one action"); flow.md four states.
- Effort: S

### C-20. Add-someone: names first, username suggested
- Surface: dashboard
- Where: `components/DashboardComponents/person-form.js`; screenshot `desk-dashboard_staff_new.png`
- Problem: the first field is a required Username with technical rules ("Small letters, numbers and . _ - only; it can't be changed later"), while first and last name are optional. Staff then appear as "t08admin" across the dashboard. Role options read "Content Editor" in Title Case.
- Change: order Full name (required), Phone (for the WhatsApp link the subtitle promises), Email (optional), Branch, Role, then Username prefilled from the name ("grace.banda") with "You can change this now, not later". Role labels in sentence case with one line each describing what they can do, as radio cards rather than a select.
- Why: forms follow the user's order of thought; craft.md § 9 inputs; consistency with the request-access form which already asks for full name first.
- Effort: S

### C-21. Replace "Order 0" with move up and down
- Surface: dashboard
- Where: `Utilities/branchContent.mjs` line 9 (`order` number field) and line 371 (`Order ${row.order}` meta); screenshot `desk-dashboard_content_chilanga_ministers.png`
- Problem: list rows show "Order 0 · No photo yet" and the form asks for a number from 0 to 999 to control "the first minister shown on your About page". A database field is exposed as the interface.
- Change: drop the number from the form; on the list give each row "Move up" and "Move down" icon buttons (with labels for screen readers) and mark the first one "Shown on the About page". Meta becomes "Has a photo" or "No photo yet. Add one".
- Why: plain-English tools for volunteers; hallmark craft.md § 6.
- Effort: S

### C-22. Fix copy that points at things that are not there
- Surface: dashboard
- Where: `components/WorkspaceComponents/attendee-chooser.js` line 64; Staff and History subtitles (`staff/page.js` line 32, `history/page.js` line 41, `staff/[id]/page.js` line 72); notifications route
- Problem: "Nobody chosen yet. Tap a group above" shows when there are no groups above (`desk-dashboard_meetings_new.png`). Staff and History tell ministers that things are "managed in the Django admin". On `/dashboard/notifications` the sidebar highlights "Overview" (`desk-dashboard_notifications.png`), so you cannot tell where you are.
- Change: only mention groups when `groups.length > 0` ("Find people by name to invite them." otherwise). Replace "Django admin" with "by the national office" (and show the sentence only to superusers). Mark the bell as current (`aria-current="page"`, filled style) on the notifications route and leave Overview unselected.
- Why: copy must match the screen; flow.md (state and location always visible).
- Effort: S

### C-23. App event sheet: icon and text on the same line, no dangling separators
- Surface: app
- Where: `mobile/src/screens/Events.jsx` lines 75-80, `design/app.css` line 637; screenshot `app/light-06-event-sheet.png`
- Problem: in the event sheet the clock icon sits on its own line, then "Thursday 17 December · 09:00–11:00 ·" with a trailing dot, then the pin icon alone, then "Vestry". It looks broken, and it uses an en dash.
- Change: render when and where as a two-row definition list like `.sermon-facts`: each row a flex line with the icon (`flex-shrink: 0`) and the text. "Thursday 17 December, 09:00 to 11:00" and "Vestry". No middle dots.
- Why: hallmark Floor 10 (no middle-dot joined meta), owner's no-dash rule; consistency with the sermon page in the same app.
- Effort: S

### C-24. Say "branch" everywhere, never "congregation"
- Surface: app
- Where: `mobile/src/components/BranchPicker.jsx` placeholder, `screens/FirstRun.jsx`; screenshots `app/light-02-firstrun.png`, `app/light-17-profile.png`
- Problem: the field is labelled "Your branch" but the search says "Search for your congregation", and the intro says "your congregation". The website and dashboard say "branch" throughout ("Find a Branch", "Set as my branch").
- Change: placeholder "Search for your branch", intro "Tell us your name and your branch". Also cap the inline branch list at about 6 visible rows with the rest found by search, so the Continue button stays on screen when there are 60 branches.
- Why: one vocabulary across surfaces; first-run must fit one screen on a low-end phone.
- Effort: S

### C-25. Tidy the website footer
- Surface: website
- Where: `components/UniversalComponents/footer-client.js`; screenshots `web/desk-home.png`, `web/phone-contact.png`
- Problem: three tracked-caps columns ("NAVIGATE", "CHURCH", "CONNECT") repeat the nav, list "Home" twice and "Find a Branch" twice, and on phones the footer is 900px of links. "Privacy" appears in two places. Title Case "Email Us".
- Change: two groups in sentence case: "This site" (the nav links once) and "Get in touch" (email, Facebook, YouTube, Give). Legal row: copyright, Privacy, Terms. On phones show the groups side by side in two columns.
- Why: craft.md § 9, hallmark gate 67; less scroll on phones.
- Effort: S

### C-26. Label the theme switch on the website
- Surface: website
- Where: `components/UniversalComponents/theme-toggle.js`, nav; screenshots `web/desk-home.png`, `web/phone-chilanga.png`
- Problem: the only control in the top right is a round button with a computer-monitor icon (meaning "follow device"). Most visitors will not know what it does, and on phones it competes with the menu button.
- Change: move the theme choice into the menu and footer as a labelled three-way control ("Appearance: Phone, Light, Dark"), matching the app's Settings wording (`app/light-18-settings.png`). Use the freed spot on desktop for nothing, or for "Find a branch" on branch sites.
- Why: consistency with the app; icon-only controls fail older users.
- Effort: S

### C-27. A staff dashboard home that leads with today's work
- Surface: dashboard
- Where: `app/dashboard/(staff)/page.js`; screenshots `desk-dashboard.png`, `phone-dashboard.png`
- Problem: "Needs your attention" is good, but its rows use colour dots alone to signal urgency (red, amber, grey, navy) with no words, and the page then spends half its height on "Recent changes" by a username and a "Your account" panel that repeats the sidebar footer. On phones the account panel is a long tail.
- Change: replace dots with a short status word chip ("Overdue", "Answer", "Due Mon", "Tomorrow"), matching the chips used on Deliverables. Group by "Overdue", "This week", "Website". Move "Your account" to the change-password page (rename it "Your account") and drop it from the overview, keeping only a notice when two-step login is off. Keep "Recent changes" for superusers only.
- Why: hallmark Floor 10 (no decorative status dots), craft.md § 2 (red and green never the only signal); the signature of this tool is the queue, so give it the screen.
- Effort: S
