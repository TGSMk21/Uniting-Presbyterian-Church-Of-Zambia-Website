# UPCZ features: what is built and what is still to come

Everything the Uniting Presbyterian Church in Zambia system does, by surface, with what is still
to be made at the end. **Last updated 19 December 2026, after T43.**

This is a living document. After every task, update the rows it touched, move finished items out
of "Still to be made", and change the date above. How things look is described separately in
`docs/design/UI-UX.md`.

| Surface | Who it is for | Where |
| --- | --- | --- |
| **The app** | Members; staff after signing in | Android, `mobile/` |
| **The public website** | Anyone | `/` (national) and `/<branch>` (for example `/chilanga`), `presbyterian-web/` |
| **The staff dashboard** | Ministers, content editors, media teams, finance admins, elders, office bearers, superusers | `/dashboard`, `presbyterian-web/app/dashboard` |
| **The server** | Everything above | Django API on Render, `backend/` |

**Status words:** **Live** (on master and deployed), **Built** (finished, waiting for an owner's
check or release step), **Planned** (designed, with a task number), **Idea** (mentioned, not yet
designed), **On hold** (paused by the owner).

The "Task" column names where it was built: `T01` to `T43` are in `docs/tasks/` (T12 to T18
were never used); "Phase n" and "Task n.n" are in `AGENT_EXECUTION_PLAN.md` (the website and
dashboard, built before the task files).

---

## 1. The app, for members

The app opens to the member's own branch and works offline from what it last saved.

### Getting started

| Feature | Status | Task |
| --- | --- | --- |
| Opening animation: the crest draws itself in on every start (a simple fade with reduce motion) | Live | T25, T26 |
| Choose your language first: English, Chitumbuka, Chichewa, Chinyanja, then Ichibemba, Chitonga, Silozi, Kikaonde, Chilunda and Luvale. Choosing one changes the page at once; members who started before T38 are not asked | Live | T38 |
| Welcome: choose your branch and give your name, in a few taps | Live | T25 |
| "Find the nearest branch to me" on the branch step and in You: asks for the phone's location only on that tap and only while the app is open, chooses the nearest branch, and sorts the list nearest first with "About 3 km away". The location is never sent or saved; with location refused or off, a plain note and the list | Live | T42 |
| Change branch at any time from You | Live | T25 |

### Today (tab 1)

| Feature | Status | Task |
| --- | --- | --- |
| A greeting that changes with the time of day and the church season | Live | T25 |
| The verse of the day, which can be kept in favourites | Live | T25 |
| Today's daily message from the branch's minister, with a link to read it all | Live | T07, T25 |
| A live card when the branch is streaming a service now | Live | T25, T31 |
| Coming up: the next events; recent ones when nothing is planned | Live | T07 |
| A calendar button left of the initial opens Events, with a red badge counting coming events not yet seen; opening Events or the event clears it | Live | T39 |
| Latest sermons | Live | T25 |
| From your branch: current notices | Live | T25 |
| Follow your branch: its Facebook page, WhatsApp channel and YouTube channel | Live | T33 |
| A Give card | Live | T22 |
| Asks for the phone's permission to show notifications as soon as the branch is chosen (and once on the first open after the update); allowed, every kind below is on | Built; on once Firebase is set up | T35 |

### Bible (tab 2)

| Feature | Status | Task |
| --- | --- | --- |
| The Bible in English, Chichewa and Chitumbuka, kept in the app so it reads without the internet | Built; waiting for the texts from the owner (the tab says "The Bible is on its way" until then) | T39 |
| One chapter at a time in paragraphs, with headings and verse numbers; opens where you left off | Built | T39 |
| Books: Old and New Testament, "Find a book" (own or English names), a grid of chapters | Built | T39 |
| Previous and Next chapter, across books | Built | T39 |
| A switch between the Bibles in the app; with no choice yet, the one in the app's language (Nyanja readers get Chichewa) | Built | T39 |
| Mark verses and share them with the reference and the Bible's short name | Built | T39 |

### Sermons and hymns (tab 3)

| Feature | Status | Task |
| --- | --- | --- |
| Sermon videos from the branch's YouTube channel, with title, verse and description; watch on YouTube; share the video | Live | T25, T29 |
| Daily messages, past and present, to read and share | Live | T07, T25 |
| Hymnbooks on a shelf, each opening to its list of hymns | Live | T08, T25 |
| The hymn reader, with its own text size remembered on the phone | Live | T08, T25 |
| Keep any sermon, message, hymn or verse in favourites | Live | T06 |

### Events (from the calendar button on Today)

| Feature | Status | Task |
| --- | --- | --- |
| Opens from Today's calendar button (it was a tab until T39) | Live | T39 |
| Coming up (soonest first) and Earlier (most recent first) | Live | T07 |
| Event details in a sheet: when, where, details and photo | Live | T25 |
| Add to the phone's calendar | Live | T03 |
| Reminders the day before and on the day, made on the phone (work offline); tapping one opens the event | Live | T04 |

### Give (tab 4)

| Feature | Status | Task |
| --- | --- | --- |
| Give a tithe, an offering or to one of the branch's projects | Live | T22 |
| Amounts K20, K50, K100, K200 or your own; the giver sees Lipila's fee before paying | Live | T22 |
| Mobile Money on Airtel, MTN or Zamtel; the network is worked out from the number | Live | T19, T22 |
| "Check your phone and enter your PIN", with a retry if the prompt does not arrive | Live | T22 |
| Cancel an unfinished payment from the app (checks Lipila first so a completed payment is never marked cancelled) | Built, on the working branch | Give updates |
| Giving history saved on this phone (with offline receipts, total received, and live status refresh for pending gifts; cleared by "Delete my information") | Built, on the working branch | Give updates |
| A receipt to save as a picture or share | Live | T22 |
| Remember the number on this phone (optional) | Live | T22 |
| Clear messages that say what happened and whether money was taken | Live | T24 |

### You (from the initial on Today)

| Feature | Status | Task |
| --- | --- | --- |
| Your details and your branch | Live | T25 |
| Favourites and notices | Live | T06, T25 |
| Language: change it at any time; the whole app changes at once. Kept when "Delete my information" is used | Live | T38 |
| Appearance: light, dark or follow the phone | Live | T25 |
| Reduce motion (as well as the phone's own setting) | Live | T25 |
| Event reminders on or off, with a plain explanation before Android asks | Live | T04 |
| **From your branch**: "When a service is live", "Daily message and verse", "New events" and "New notices" switches. The phone tells the server only its notification address, the branch and these four choices; with all four off, the server forgets the phone | Built; on once Firebase is set up | T35 |
| Messages from the church: "Alpha is live now" (opens Today); the daily message with its verse at 06:00 (opens the message); a new event (opens the event); new notices (open the notice). Events and notices wait until 07:00 at night; a live message is dropped once the service ends or after 2 hours | Built; on once Firebase is set up | T35 |
| Privacy policy | Live | T09, T23 |
| Delete my information: removes everything the app saved and every reminder, and the server forgets the phone | Live; the server part from T35 | T09, T35 |
| The Staff section for staff who have signed in (see section 2) | Live | T27 |

### Throughout the app

| Feature | Status | Task |
| --- | --- | --- |
| Shows what it saved straight away, then refreshes; works offline with a note of when it was saved | Live | T05 |
| Photos in the right size for each screen | Live | T11 |
| Text grows with the phone's text size; works with TalkBack | Live | T25 |
| Every APK is walked through on an Android emulator in CI | Live | T26 |
| In the member's language: every member screen, the tabs, the greeting, dates (our own month and day names) and error messages. Tumbuka, Chewa and Nyanja are complete drafts for a native speaker to check; Bemba is started; Tonga, Lozi, Kaonde, Lunda and Luvale show in English until translated, and say so. What the branch writes, server messages and the staff screens stay as written | Live; drafts to check | T38 |

---

## 2. The app, for staff

Staff sign in once through the website and then work from their phone. Each person sees only what
their role allows, for their own branch (superusers: any branch, and national posts).

| Feature | Who | Status | Task |
| --- | --- | --- | --- |
| Sign in through the website: a one-time pass hands over to the app; the app keeps its own session | All staff | Live | T27 |
| Sign out on the phone, or end a phone's session from the dashboard's Phones page | All staff | Live | T27 |
| **Notices**: write, pin to the top, choose the first and last day, remove | Minister, content editor | Live | T28 |
| Send a new notice to members' phones (ticked by default); the notice then says whether it was sent, to how many phones, or when it goes | Minister, content editor | Built; on once Firebase is set up | T35 |
| **Events**: add with day, start and end, place, details and a photo (take or choose) | Minister, content editor | Live | T28 |
| **Sermons**: add by pasting a YouTube link (title and date filled in), change the words, hide from members | Minister, content editor | Live | T29 |
| **Daily messages**: write one, check an AI draft, publish or turn it down | Minister, content editor | Live | T29 |
| **Go live**: stream a service to the branch's YouTube channel from the phone, with title, quality, who can watch, front or back camera; continue a stream on this phone; end it | Minister, media team, if the branch may go live | Live | T30, T31 |
| **Social posts**: drafts, Waiting, Approved and Posted lists; write or change a post; approve or send back with a note | Writers; ministers approve | Live | T33 |
| **Post to WhatsApp** and **Post to Facebook**: the picture and words go straight to the app (Facebook gets the picture, the words are copied to paste) | Planner | Live; owner's phone check pending | T33 |
| A reminder on the phone when a post you planned is due; tapping it opens the post | Planner | Live; owner's phone check pending | T33 |
| Mark where a post went, and undo a mark | Planner | Live | T33 |
| When Facebook posts it by itself: the post says when, Post to Facebook and marking Facebook go away, and it links to the post once Facebook has posted it; a post Facebook refused says to share it from the phone; reminders are for WhatsApp only | Planner | Built; on once Meta approves the app | T34 |
| Told on the phone about posts: a post to approve (ministers; superusers for national posts and branches with no minister), your post sent back or approved, and Facebook trouble; tapping opens the post | Staff signed in on the app | Built; on once Firebase is set up | T35 |
| Told on the phone about a daily message to check (the branch's minister and content editors); tapping opens Daily messages | Minister, content editor | Built; on once Firebase is set up | T35 |
| Told on the phone about everything else under the dashboard's bell: meetings, things to prepare or review, shared documents, giving. Meetings, work and documents open in the app (T40); the rest opens that dashboard page. Staff messages wait until 06:00 at night | Staff signed in on the app | Built; on once Firebase is set up | T35, T40 |
| **Workspace**: what needs you now (meetings to answer, work open, work to check, documents not yet opened), this week's meetings, and your notifications; opening a notification marks it read and opens its page | Ministers, elders, office bearers | Live | T40 |
| **Meetings**: Coming up and Past; the meeting page with when and where, the video call, the agenda, what people are bringing, its documents and who's invited; answer Attending or Sending apologies until it starts | Ministers, elders, office bearers | Live | T40 |
| Repeating meetings: lists show "Repeats" and how; the meeting page shows "Meeting 2 of 12" and the next meeting, which opens it; a switch gives the same answer for the rest of the series | Ministers, elders, office bearers | Built, on the working branch | T43 |
| **Work to prepare**: hand it in with a note and, if you like, one of your documents (which is then shared with the meeting); **To check**: accept work handed in to you, or send it back with a note | Ministers, elders, office bearers | Live | T40 |
| **Documents**: Shared with you (new ones marked) and Yours, with search; written documents, Word and text files read in the app, which tells the owner you opened it; PDFs, pictures, Excel and PowerPoint open on the dashboard | Ministers, elders, office bearers | Live | T40 |
| Reminders on the phone: "Tomorrow: <meeting>" the evening before (17:00 to 21:00, not if you sent apologies), and one message each morning when work is due within a week or overdue. Each is sent once, only to people signed in on the app | Ministers, elders, office bearers | Built; on once Firebase is set up | T40 |
| Open the dashboard | All staff | Live | T27 |

---

## 3. The public website

### National site (`/`)

| Feature | Status | Task |
| --- | --- | --- |
| Welcome page: the church's welcome, manifesto, fellowships, branch index and events from across the church | Live | Task 1.2 |
| Banner slides edited in the dashboard | Live | Phase 5 |
| "My branch": choose your branch once; the main link then goes straight to it; switch or go back from a small chip | Live | Phase 7 |
| Find a branch (`/find-a-branch`): a map of every branch; "Find the nearest branch to me" | Live | Phase 7 |
| Contact (`/contact`): a form that emails the church | Live | Task 1.1 |
| Privacy (`/privacy`): covers the app, giving and staff sign-in | Live | T09, T23 |
| Privacy section on connecting a branch's Facebook page | Built | T34 |
| Facebook data deletion (`/facebook-data-deletion`): what UPCZ keeps, how to remove it, and the state of a request by its confirmation code (Meta sends people here) | Built | T34 |
| The "Which branch are you from?" question stays off the privacy and data deletion pages | Built | T34 |

### Each branch's site (`/<branch>`)

| Feature | Status | Task |
| --- | --- | --- |
| Home: welcome, banner slides, the year's theme, today's daily message and verse, notices, a glimpse of projects and events | Live | Phase 1, 5 |
| About: the branch's story, ministers with photos, service times and a map | Live | Phase 5 |
| Sermons: videos brought in from the branch's YouTube channel, each on its own page with verses and related sermons | Live | Task 0.4 |
| Projects and events: photos, a gallery and a slideshow, with progress for projects (the old "Projects & Activities" address redirects) | Live | Phase 5 |
| Contact form that goes to the branch's own email | Live | Task 1.1 |
| The branch's Facebook, WhatsApp and YouTube links in the footer | Live | T32 |

### Search engines and link previews

| Feature | Status | Task |
| --- | --- | --- |
| Every public page has its own title ("Sermons at Kabwata Presbyterian Church \| Uniting Presbyterian Church In Zambia"), a description of up to 160 characters and its canonical address | Built, on the working branch | T41 |
| `/sitemap.xml`: the national pages, each active branch's four pages and up to 100 sermons per branch, rebuilt at most once an hour; `/robots.txt` keeps search engines out of the dashboard and the private calendar files | Built, on the working branch | T41 |
| Structured data Google reads: the church (Organization) and the website on the home page; each branch as a Church with its address, map point, contacts, service times and Facebook and YouTube pages; each sermon as a video; upcoming events with their times and place; the trail Home, branch, page | Built, on the working branch | T41 |
| Link previews on WhatsApp, Facebook and in messages: a picture for the church and one for each branch with its name and address; a sermon shows its YouTube picture | Built, on the working branch | T41 |
| A web app manifest (name, short name UPCZ, icons, colours) for adding the site to a phone's home screen | Built, on the working branch | T41 |
| The Google Search Console check tag, from `GOOGLE_SITE_VERIFICATION` in Vercel; the site's address from `NEXT_PUBLIC_SITE_URL` when the church has its own domain | Built; waiting on the owner | T41 |
| Staff dashboard pages say "... \| UPCZ" and stay out of search results | Built, on the working branch | T41 |

### Look and feel

| Feature | Status | Task |
| --- | --- | --- |
| The crest palette (navy, with red as a small accent, no gradients) and the crest with its motto on every page | Live | Phase 7 |
| Light and dark themes, following the device unless chosen | Live | Phase 7 |
| Phone first, checked at phone and computer widths; reduced motion, transparency and contrast respected | Live | Phase 7 |
| Headings in Playfair and Cormorant everywhere (the national and sermon headings had fallen back to a plain serif) | Built, on the working branch | Fix, 2026-12-18 |

---

## 4. The staff dashboard

### Signing in and accounts

| Feature | Status | Task |
| --- | --- | --- |
| Secure sign-in with lockout after repeated wrong passwords | Live | Task 5.1 |
| Two-step login with a code by email (the default: nothing to set up), a passkey or an authenticator app, plus 10 recovery codes with a passkey or the app; required for superusers, branch admins and finance admins; sign-in starts with the way chosen first, the others under "Use another way" | Built; codes by email on once Resend's domain and key are in Render | Task 5.1, T37 |
| The two-step login page: choose the way asked for first, send a test code, add, name and remove passkeys, set up or remove the app, make new recovery codes (removing and new codes ask for the password) | Live | T37 |
| The Django admin's sign-in takes a code by email ("Email me a code"), an app code or a recovery code | Built; on with codes by email | T37 |
| Temporary passwords changed at first sign-in; changing your password ends your other sessions | Live | Task 5.1 |
| Ask for access; the minister or a superuser approves, chooses the role, and the person sets a password from a one-time link | Live | Task 7.2 |
| Hand over to the app (`/dashboard/app-link`) and see your signed-in phones (`/dashboard/phones`) | Live | T27 |
| The sign-in cards (sign in, ask for access, set a password, the app hand-over) show the crest with the motto on two short lines under it, no wider than the crest | Live | T42 |

### Roles

| Role | What they can do |
| --- | --- |
| **Superuser** | Everything: every branch, national content and posts, staff, branches, presbyteries, wallets, checklists, the change history |
| **Branch admin (minister)** | Their branch's content, pages and posts; approves posts; adds and suspends their branch's editors and elders; names the media team; appoints the Session Clerk and Treasurer |
| **Content editor** | Their branch's content and posts (not approving) |
| **Media team** | Going live and posts for their branch (named by the minister) |
| **Finance admin** | Their branch's giving only |
| **Elder or office bearer** | The shared workspace only |

Every page and API address checks the person's role and branch; nobody sees another branch's data.

### Overview

| Feature | Status | Task |
| --- | --- | --- |
| A greeting and "Needs your attention", most urgent first: overdue work, work to check, meetings to answer, new documents, access requests, AI drafts to check, a missing message for tomorrow | Live | Task 7.3, Phase 8 |
| Shortcuts, recent changes and a notification bell | Live | Task 7.3 |

### Website content (ministers, content editors, superusers)

| Feature | Status | Task |
| --- | --- | --- |
| Pages: edit the wording and images of every national and branch page in labelled fields | Live | Task 5.2 |
| Daily messages: write, schedule and publish per minister | Live | Task 4.5 |
| AI daily message drafts (Google Gemini) from the minister's own written sermons, for ministers who turn it on; always checked by staff | Live | Phase 4 |
| Written sermons: paste or upload many Word, PDF or text files; private | Live | Task 4.1 |
| Announcements, sermons (edits survive the YouTube sync), projects and events with photos | Live | Task 5.3 |
| "Send to members' phones" on a new announcement (ticked by default, with a note on night-time waiting); the announcement's page then says whether it was sent, to how many phones, or when it goes | Built; on once Firebase is set up | T35 |
| Add a sermon by its YouTube link, or hide one | Live | T29 |
| Ministers with photos and order; service times | Live | Task 5.3 |
| Branch details: email, phone, address, map pin, Facebook page and WhatsApp channel | Live | Task 5.3, T32 |
| Media library: private photos and documents, checked by their contents, cleaned of hidden data | Live | Phase 3 |
| CSV export of every section, limited to what the person can see | Live | Task 5.4 |
| Photos resized automatically for every screen | Live | T11 |

### Social posts

| Feature | Status | Task |
| --- | --- | --- |
| Drafts made automatically from notices, events, sermons and daily messages | Live | T32 |
| Write and change posts, with separate words for Facebook and WhatsApp and a picture | Live | T32 |
| The minister approves or sends back; a changed approved post needs approving again | Live | T32 |
| A calendar of planned posts | Live | T32 |
| Copy the words and download the picture, for posting from a computer; mark where it went | Live | T32 |
| National posts for the superuser | Live | T32 |
| **Facebook page card**: the minister (or a national admin, also for the national page) connects the page once by signing in with Facebook, choosing among several pages if needed; connect again; disconnect (posts planned there are taken back first) | Built; on once Meta approves the app | T34 |
| Approved posts with a day and time go to Facebook by themselves, through Facebook's own scheduling; ones planned in the next few minutes go at once, ones more than 28 days away wait | Built; on once Meta approves the app | T34 |
| A change to the Facebook words, link, picture or time, sending back or deleting takes the post back from Facebook first; if Facebook doesn't answer, the change is refused so the old post can't go out | Built | T34 |
| A post Facebook refused, or didn't post, goes back to sharing from the phone: counted on the Social posts page, noted on its row, and the planner and whoever connected the page are told | Built | T34 |
| Facebook page connections in the change history | Built | T34 |

### YouTube and going live

| Feature | Status | Task |
| --- | --- | --- |
| Connect a branch's YouTube channel by signing in with Google | Live | T30 |
| The "May go live" switch for each branch, and naming the media team | Live | T31 |

### Giving (finance admins for their branch; superusers for all)

| Feature | Status | Task |
| --- | --- | --- |
| A branch's Giving page: totals by week, month and year, split by tithe, offering, project, app and cash or bank; giving by month | Live | T21 |
| Every gift and payout, including those waiting, held or with the payer | Live | T21 |
| Cash and bank giving entered by hand; a wrong record is voided with a reason, never deleted | Live | T21 |
| The projects members can give to | Live | T21 |
| Branch wallets (superusers): a fresh authenticator app code for every change (codes by email and passkeys don't approve money); a new number waits 24 hours and must receive a K1 check | Live | T20 |

### People and branches

| Feature | Status | Task |
| --- | --- | --- |
| Staff: add, change and suspend accounts | Live | Task 5.4 |
| Requests for access: approve or decline | Live | Task 7.2 |
| Branches (superusers): add branches and place each in its presbytery | Live | Phase 2 |
| Hymns: add and edit hymnbooks and hymns | Live | T08 |
| Change history (superusers): who changed what, and when | Live | Task 5.4 |

---

## 5. The shared workspace (ministers, elders and office bearers)

One place for the church at branch, presbytery and synod level to plan meetings, track what each
person must bring, and share documents only with the people who should see them. Built in Phase 8.

### Church structure

- Three levels: branch, presbytery and synod. The four presbyteries (Copperbelt, Eastern Zambia,
  M'chinga, Munali) are set up; superusers can add more (for example DR Congo).
- Offices: at a branch, Session Clerk and Treasurer; at a presbytery and the synod, Moderator,
  Clerk and Treasurer. Offices are data, so more can be added.
- Appointments: a minister appoints their branch's office bearers; the superuser appoints
  presbytery and synod office bearers. A new holder ends the previous term and takes over
  unfinished work.
- The Church structure page shows who holds which office at your branch, presbytery and the synod.

### Meetings and the calendar

- Who can plan: at a branch, the minister and the Session Clerk; at a presbytery or the synod, the
  Moderator and the Clerk; the superuser anywhere.
- Inviting with ready-made groups (for example "Session Clerks in Munali Presbytery") or by name;
  everyone invited is notified.
- Views: Coming up, Month (a grid on computers, dots and a list on phones) and Past.
- The meeting page: when and where, a video call link, the agenda, who is coming, what to bring and
  the meeting's documents.
- Answering: Attending or Sending apologies; the organiser sees the counts.
- Organiser tools: change details (everyone is told of a new time or place), cancel, invite or
  remove people, record who came, plan the next one with the same people and agenda.
- A private link adds your meetings to your phone's own calendar; a new link stops the old one.
- Repeating meetings (T43): every week, every two weeks, every month (on a date, or the first,
  second, third, fourth or last weekday), or every three months; ending after a number of meetings
  or on a date, up to 52 meetings or a year. A preview lists the dates before planning. Each date
  is its own meeting with the same people, agenda and checklist; everyone invited gets one message
  for the whole series.
- In a series, changes, cancelling, inviting and removing people can be for "only this meeting" or
  "this meeting and the ones after it"; moving the day moves the later ones too, keeping the
  pattern. People can give the same answer for the rest. Meeting pages show "Meeting 2 of 12"
  with a link to the next one, and lists mark repeating meetings.

### Deliverables

- Each meeting has a "To bring" list; each item has one person and a due date.
- Checklists for each kind of meeting (Session: minutes, financial report, minister's report;
  Presbytery and Synod: minutes, treasurer's report, moderator's report), asked of each office
  holder automatically. The superuser edits them on the Checklists page.
- Handing in a file with a note; the organiser accepts it or sends it back with a reason; nobody
  accepts their own work.
- Tracking on the meeting and on the Deliverables page ("Yours to prepare", "Handed in to you");
  due and overdue work on the Overview.

### Documents

- Upload a file (PDF, Word, Excel, PowerPoint, text or a picture, up to 4 MB) or write it in the
  dashboard. Private until shared.
- Share with one person, a meeting's people, your branch, your presbytery or the whole synod (synod
  office bearers only); stop sharing at any time.
- Viewer: Word as a readable page, PDFs and pictures in the dashboard, text as text, everything
  downloadable.
- Versions: every save is a new version; old ones can be viewed and brought back. The author sees
  who has opened each version.
- The Documents page: "Shared with you" (new ones marked) and "Yours", with search.

### Notifications

- For invitations, changed or cancelled meetings, work assigned, handed in, accepted or sent back,
  and documents shared. Opening one marks it read and goes to the right page.
- The same notifications reach the phone of anyone signed in on the app (T35), and open the
  meeting, work or document in the app (T40), with reminders the evening before a meeting and
  when work is due.

### In the app (T40)

- Everything above except planning, uploading and sharing is on the phone too: see section 2.
- Repeating meetings show how they repeat, "Meeting 2 of 12" and the next meeting, with a switch
  to give the same answer for the rest (T43).

---

## 6. Behind the scenes

| Feature | Status | Task |
| --- | --- | --- |
| Scheduled jobs, called by cron-job.org (Render's free plan has no cron): import new YouTube sermons, write tomorrow's AI drafts, the nightly backup to private storage (30 days kept), giving status checks, the daily payouts to branch wallets | Live | Phase 4, 6, T19, T20 |
| Lipila payments: the webhook, status checks, duplicate guards, "no answer" after 30 minutes with a late success still counted | Live | T19, T20 |
| The app's own API (`/api/app/...`) open to the app for public reads only; staff addresses closed to it | Live | T01, T02 |
| Staff app sessions with their own tokens, listed and ended on the dashboard | Live | T27 |
| YouTube broadcasts created and ended by the server; the stream key never stored or logged | Live | T30, T31 |
| Workspace reminders on the phone, made by the regular 10-minute call so no new scheduled job is needed: the evening before a meeting and each morning for work due, each noted so it goes once | Built; on once Firebase is set up | T40 |
| Push notifications through Firebase Cloud Messaging: an outbox where each message is sent once, in the background as soon as it is saved and again by the regular call; daily messages, events and drafts to check queued whenever they are saved, however that happens; quiet at night (live services excepted); stale messages dropped; phones Google says are gone forgotten; phones unseen for 90 days removed. The key is in Render only and never logged | Built; on once Firebase is set up | T35 |
| Strict security headers, API rate limits, private files only after an access check, uploads checked by contents | Live | Phase 6 |
| Clear error messages everywhere: what happened, what is safe, what to do | Live | T24 |
| Tests: 1,410 backend (including an access matrix that tries every staff address as every role), 441 website, 291 app, an end-to-end run for each staff task and the Android emulator walk-through | Live | All |
| Hosting: website on Vercel; API on Render; database on Supabase (PostgreSQL); files on Cloudflare R2; email through Resend | Live | Phase 1 |

---

## 7. Waiting on the owner

| What | Why it matters |
| --- | --- |
| A phone check of T33: Post to WhatsApp (picture and words arrive together), Post to Facebook (picture, then paste the words), a planned reminder that opens the post | Confirms the sharing works on a real phone |
| The smoothness check on the lowest-end phone (`MOBILE_APP_PLAN.md`, Phase 0) | Confirms animations run well on cheap phones |
| Play Store: internal testing, then a closed beta with a few branches, then a staged release from 20%. In the data safety form, answer location as "not collected" (T42) (`mobile/RELEASE.md`) | Gets the app to members through the store |
| Meta Business Verification, the Meta app, App Review, and the app's ID and secret in Render (`docs/tasks/T34-facebook-posting.md`, "For the owner") | Turns on T34's Facebook posting; runs on Meta's time |
| Whether every branch has its own Facebook page and WhatsApp channel | Branch links and posts need them |
| Email for sign-in codes: verify a domain in Resend, then put `RESEND_API_KEY` and `EMAIL_FROM` in Render, and give every minister, branch admin and finance admin an email address (`docs/tasks/T37-two-step-choices.md`, "For the owner") | Turns on T37's codes by email |
| The Bible: English, Chichewa and Chitumbuka texts (USFM files from the Bible society, or a spreadsheet with one verse per row), with written permission to publish each in the app, and which English translation to use (`docs/tasks/T39-bible-and-events.md`, "For the owner") | Fills the Bible tab, which says "The Bible is on its way" until then |
| Translations: a native speaker reads the Tumbuka, Chewa and Nyanja drafts, and translators fill Bemba, Tonga, Lozi, Kaonde, Lunda and Luvale, all in the sheet `docs/translations/app-words.csv` (`docs/tasks/T38-app-languages.md`, "For the owner") | Members read words that sound right; the other six languages fill in |
| Search engines: add the site to Google Search Console, put the check code in Vercel as `GOOGLE_SITE_VERIFICATION`, redeploy, verify and submit `sitemap.xml`; then import it into Bing Webmaster Tools. If the church gets its own domain, set `NEXT_PUBLIC_SITE_URL` in Vercel. Give every branch its address, map point and service times on the dashboard, and claim a free Google Business Profile for each branch (`docs/tasks/T41-seo.md`, "For the owner") | People searching "Presbyterian church near me" or a branch's name find it, with its times and directions |
| Firebase: create the project, add the Android app, put `google-services.json` in the GitHub secret `UPCZ_GOOGLE_SERVICES` and the service account key in Render as `FCM_SERVICE_ACCOUNT`, then go live once to check (`docs/tasks/T35-push-notifications.md`, "For the owner") | Turns on T35's push notifications |

---

## 8. Still to be made

### Planned (designed, with a task)

| Feature | Surface | Task | Needs first |
| --- | --- | --- | --- |
| **Comments and numbers**: read and answer comments on the branches' Facebook posts; reach, reactions and shares per post | Dashboard | T36 (Stage 3) | A second App Review; decided after T34 is in use |

### On hold

| Feature | Notes |
| --- | --- |
| **Live on Facebook as well as YouTube** | Put on hold by the owner on 2026-12-18. Options are written in `docs/design/STAFF-APP.md` ("Also live on Facebook"); the cheapest (a Facebook post with the YouTube link when a service starts) works with T34: going live makes a draft post with the link, and once the minister approves it with a time, Facebook posts it by itself. |

### Ideas (mentioned, not yet designed)

| Feature | Surface | Where it was raised |
| --- | --- | --- |
| Hand in a new file for work from the phone (a file picker), and read PDFs and pictures in the app | App | T40 |
| Email reminders for meetings and work | Workspace | Phase 8 |
| Comparing two versions of a document | Workspace | Phase 8 |
| Help writing the giving reports taken to presbytery and synod meetings | Dashboard | `docs/design/GIVING.md` |
| The app in languages other than English | App | `MOBILE_APP_PLAN.md` |
| The app on iPhone (Expo can build it; not planned) | App | `MOBILE_APP_PLAN.md` |
