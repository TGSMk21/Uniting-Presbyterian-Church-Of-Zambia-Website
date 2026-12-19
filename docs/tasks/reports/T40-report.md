# T40 report: the workspace in the app

## Result

- **A Workspace row under You, Staff** for ministers, elders and office bearers. It opens an
  overview of what needs them now, this week's meetings and their notifications.
- **Meetings**: Coming up and Past. A meeting's page has when and where, the video call, the
  agenda, what people are bringing, its documents and who's invited. They answer **Attending** or
  **Sending apologies** from the phone.
- **Work to prepare**: hand work in with a note and one of your documents. Organisers **accept**
  work handed in to them, or **send it back** with a note.
- **Documents**: shared with you and yours, with search. Written documents, Word and text files
  read in the app; PDFs, pictures, Excel and PowerPoint open on the dashboard.
- **Notifications** about meetings, work and documents now open these pages in the app instead
  of the website.
- **Two reminders on the phone**:
  - "Tomorrow: <meeting>" the evening before a meeting;
  - one message each morning when work is due within a week or overdue.

  They are made by the regular 10-minute call, so the owner sets up nothing new. They reach
  phones once Firebase is set up (T35).
- Planning meetings, uploading and sharing documents stay on the dashboard.

## Tests

- **Backend**: all 1,385 tests pass, 14 of them new in `workspace/tests/test_reminders.py`. They
  cover:
  - the evening window (not before 17:00, not from 21:00, not on the day itself);
  - only tomorrow's scheduled meetings;
  - apologies and cancelled meetings left out;
  - once only;
  - someone who signs in later that evening still getting it;
  - online meetings, and a meeting just after midnight;
  - the work window, a week ahead plus overdue, with work handed in or accepted left out;
  - work sent back counting, and cancelled meetings left out;
  - the wording for one thing and for several;
  - the regular call reporting the reminders, and a failure there not stopping the push sending;
  - the app's "who am I" saying who uses the workspace (an elder and a minister yes, a content
    editor no).

  One older test of the regular call's answer was updated for the new `reminders` part.
- **App checks** (`npm run check`): 281 tests pass (13 new, plus 4 new checks in the push test),
  the type check is clean and lint is clean. The new tests cover:
  - the addresses, and that only numbers make an id;
  - meeting times in Zambia, with Today and Tomorrow;
  - where a meeting is, and only https video links opening;
  - answers and tags;
  - where work stands ("Due tomorrow", "Overdue, was due Mon 8 Mar");
  - what is sent when handing in and checking (never accepting by mistake);
  - document kinds, and the Word preview made safe;
  - which dashboard links open in the app (giving stays on the website);
  - the overview's lines;
  - every problem reading as a sentence.
- No new words for members, so the translation catalogs are unchanged (345 texts).

## End-to-end test

Built the app for the web against the real API (Django on Postgres, seeded with:
- a branch, a minister, two elders and a content editor;
- three meetings (tomorrow, next week online, and one held);
- three pieces of work;
- a Word file, a PDF and a written document;
- three notifications).

Drove it in Chromium at phone size. **62 checks, all passing.**

**The elder:**
- You shows the Workspace row.
- The overview shows "2 to answer", "2 open", "2 not opened yet" and "Nothing handed in to you",
  this week's two meetings marked "No reply yet", and "Notifications, 3 new".
- Tapping the invitation opens the meeting in the app and marks it read. The meeting shows:
  - "Tomorrow, 10:00 to 12:00", the hall, who called it and the agenda;
  - what people are bringing, with Grace's report "Handed in";
  - the Word document;
  - "2 attending, 1 no reply yet.".
- **Attending** is saved, and the count becomes "3 attending.". Changing to **Sending
  apologies** is saved too.
- The Word document shows its heading (as a heading), bold text, list items and the table, and
  the owner can see it was opened.
- Documents marks the PDF "new to you". Searching "budget" narrows the list. The PDF says it
  opens on the dashboard, with a button. Yours shows their own written minutes "by you".
- Work shows the minutes and the overdue treasurer's figures. Handing in the minutes with a note
  and their written document:
  - saves both;
  - shares the document with the meeting;
  - tells the minister;
  - shows "Handed in".
- The online meeting offers **Join the video call**.
- No sideways scrolling at 360 px, light or dark. No page errors.

**The minister:**
- Sees "2 handed in to you".
- Sending Grace's report back needs a note, and saves it.
- Accepting the elder's minutes is saved.
- The organiser's **Manage on the dashboard** shows.

**Others:**
- Grace sees her report "Sent back for changes" with the note, and can hand it in again.
- The content editor has no Workspace row, and the page itself says the workspace isn't part of
  their role.
- With the workspace addresses cut off, a meeting page says "You're offline. Pull down to try
  again when you're back online.".
- Signed out, the page asks to sign in as staff first.

**Looks:** I looked at screenshots of:
- the overview, meeting, document, work and hand-in pages at 412 px;
- the meeting at 360 px;
- the overview and the Word document in dark.

## Fixed on the way

- Word headings showed as plain text: the words inside took the body style. They now keep the
  heading's type.
- The overview's section titles sat outside the page margin.
- "Sending apologies" wrapped onto two lines at 360 px beside "Attending". The two answers now
  stack, as other decisions in the staff app do.
- A page that couldn't load offline said "Nothing changed", which is for actions. It now says how
  to try again.
- Work due tomorrow said the date; it now says "Due tomorrow".

## Not done

- Handing in a new file from the phone needs a file picker (`expo-document-picker`, not in the
  app yet). For now the file is added on the dashboard and the work handed in from the phone.
  This is listed under Ideas in FEATURES.md.
- PDFs and pictures open on the dashboard rather than in the app.
- The reminders and notification taps were tested on the server and in the web build. On a phone
  they need Firebase (T35, waiting on the owner).
