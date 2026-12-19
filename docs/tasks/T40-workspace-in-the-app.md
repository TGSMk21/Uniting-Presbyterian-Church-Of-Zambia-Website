# T40: the workspace in the app

Asked for by the owner on 19 December 2026, after T39: "When that is done we will then go to the
workspace". The plan's Task 8.7 and the feature list's idea "The workspace in the app: meeting
invitations, the day before a meeting, work due".

The shared workspace (meetings, work to prepare, documents and notifications) was built for the
website's dashboard in Phase 8. T40 puts the everyday part of it on the phone, and adds the two
reminders the plan described.

## Who sees it

Staff signed in on the app whose role is in the workspace: ministers, elders, superusers and
anyone holding an office (Session Clerk, Treasurer, Moderator, Clerk). The server says so in the
app's "who am I" answer (`workspace: true`). Content editors, finance admins and the media team
don't see it; if they open a workspace page from a link, it says "The workspace isn't part of
your role".

## What staff see

**You, Staff**: a **Workspace** row ("Meetings, work to prepare and documents") opens:

**The overview**
- Four rows with counts: Meetings ("2 to answer"), Work to prepare ("2 open"), To check ("1 handed
  in to you") and Documents ("2 not opened yet").
- This week's meetings as cards, each with the person's answer ("No reply yet", "Attending",
  "Sending apologies"), when and where.
- The notifications, newest first, with a dot on new ones and "Mark all as read". Opening one marks
  it read and opens its page: a meeting, work or a document in the app; anything else (giving, for
  example) on the dashboard.

**Meetings**: Coming up and Past, the meetings the person is invited to. A meeting's page has:
- when ("Tomorrow, 10:00 to 12:00") and where ("Church hall, Kabwata" or "Online"), who called it;
- **Join the video call** for an online meeting;
- **Attending** and **Sending apologies**, one above the other, until the meeting starts; the
  chosen one is filled with a check. The organiser sees the answer straight away;
- the agenda, what each person is bringing and where it stands, the meeting's documents, and
  who's invited with their answers ("5 attending, 1 sending apologies, 2 no reply yet.");
- for organisers, **Manage on the dashboard**: changing the meeting, adding work and recording
  who came stay on the website.

**Work to prepare**: two lists.
- **Yours to prepare**: "Due tomorrow", "Overdue, was due Mon 8 Mar", "Sent back for changes".
  Opening one shows its notes and meeting, and the minister's note if it was sent back. **Hand it
  in** with a note and, if they like, one of their own documents (chosen from a list). The
  document is then shared with the meeting's people, and the organiser is told.
- **To check**: work handed in for meetings the person organises. **Accept**, or **Send back**
  with a note saying what to change (the note is needed). Nobody checks their own work.

**Documents**: Shared with you (new ones marked "new to you") and Yours, with a search by title.
- Written documents, Word files and text files are shown in the app: Word keeps its headings,
  bold, italic and underline, list items and tables.
- PDFs, pictures, Excel and PowerPoint files say they open on the website's dashboard, with a
  button. (The app would need the file downloaded with the person's sign-in and a viewer for each
  kind; the dashboard already has both.)
- Opening a document in the app tells its owner it was seen, as the dashboard does.

Adding a document, sharing it and planning a meeting are only on the dashboard. A quiet button
at the bottom of the overview opens it.

Staff pages stay in English, like the rest of the staff app (T38).

## Reminders on the phone

Two new messages, made by the regular call cron-job.org already makes every 10 minutes
(`/api/tasks/sync-youtube/`), so the owner sets up nothing new:

- **The evening before a meeting**, between 17:00 and 21:00 Zambia time: "Tomorrow: Session
  meeting", "10:00, Church hall, Kabwata". To everyone invited who hasn't sent apologies. Not
  for cancelled meetings.
- **Each morning**, between 07:00 and 20:00: one message to each person with work due within a
  week or overdue. One thing: "Minutes for Session meeting is due by Fri 12 Mar." More: "2
  things due this week, 1 overdue." Work for cancelled meetings doesn't count.

Each goes once (a `ReminderSent` row per person, reminder and day), only to people signed in on
the app on a phone. Someone who isn't signed in when the call runs isn't noted, so they still get
it if they sign in later that evening or morning. Outside those hours nothing is sent, so nothing
stale arrives. Tapping one opens the meeting or the work in the app. Like every push message, they
reach phones once Firebase is set up (T35).

## How it's built

- **Server**
  - `workspace/reminders.py`: `send_reminders(now)` returns `{"meetings": n, "work": n}`.
    `meeting_reminders` and `work_reminders` use `queue_for_person` from `content/push.py`.
  - `ReminderSent` (migration `0010`): person, key (`meeting:<id>` or `work`) and day, unique
    together.
  - `api/views.py` `sync_youtube` runs it before sending the push outbox, inside its own
    try/except, so a failure there is logged and never stops the rest.
  - `AppStaffMeView` adds `workspace` (`scopes.is_member`).
- **App**
  - `src/lib/workspace.js`: addresses, times in Zambia (UTC+2), labels, the bodies sent, the
    preview made safe, `workspaceRoute` for dashboard links. Tested in `tests/workspace.test.mjs`.
  - `src/ui/WorkspaceParts.tsx`: `Tag`, `useWorkspaceItem`, `DocumentBlocks`, `NotInWorkspace`.
  - Pages under `src/app/staff/`: `workspace`, `meetings`, `meeting`, `work`, `work-item`,
    `documents`, `document`.
  - `lib/push.js` `routeForPush` sends workspace links to these pages. Older versions of the app
    still open the dashboard, as before.
  - Uses the same `/api/workspace/...` addresses and rules as the dashboard, with the app's own
    staff session (T27).

## What is not in the app

Planning, changing or cancelling meetings; inviting people; recording who came; adding work to a
meeting; uploading, writing, sharing or versioning documents; the church structure; checklists;
the calendar link. All of these stay on the dashboard. Handing in a new file from the phone would
need a file picker (`expo-document-picker`) and is left for later: for now the person adds the
file on the dashboard, then hands the work in from the phone.
