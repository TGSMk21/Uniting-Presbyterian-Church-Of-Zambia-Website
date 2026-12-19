# T43: repeating meetings

The owner asked (19 December 2026) for meetings that repeat, in the workspace on the dashboard
and in the app.

## The idea

A repeating meeting is a **series**: a pattern (the rule), the first date, and one real meeting
for each date. Each meeting keeps its own answers, attendance, checklist, documents and
cancellation, so everything already built for one meeting works for each date unchanged.

**Server** (`backend/church_erp/workspace/`):

- `recurrence.py` holds the rules, their words and their dates. No other code works out dates.
- `MeetingSeries` (`rule`, `first_on`, `created_by`) and `Meeting.series` (migration `0011`).
  Deleting a series never deletes its meetings.

## The rules

| Rule | Words (first meeting Tuesday 5 January 2027) |
| --- | --- |
| `weekly` | Every Tuesday |
| `fortnightly` | Every two weeks on Tuesday |
| `monthly_day` | Every month on the 5th (days 1 to 28 only) |
| `monthly_nth` | Every month on the first Tuesday (first to fourth) |
| `monthly_last` | Every month on the last Tuesday (only when the date is the last one) |
| `quarterly_nth` | Every three months on the first Tuesday |
| `quarterly_last` | Every three months on the last Tuesday |

The choices offered depend on the date chosen, so a pattern that doesn't fit is never offered.
The server checks anyway:

- "There isn't a fifth Tuesday every month. Choose the last Tuesday instead."
- "This date isn't the last Tuesday of its month."
- "Not every month has this date. Choose a weekday instead, such as the last Friday."

A series ends after a number of meetings (2 to 52) or on a date, and runs for up to a year
(366 days from the first to the last):

- "Say how many meetings there will be, or the date of the last one."
- "The last meeting must be after the first."
- "A series can run for up to a year. Plan the next one when it ends."
- "There's only one meeting before that date. Choose a later last date."

The website has the same rules in `Utilities/meetings.mjs` (`fits`, `repeatWords`,
`repeatChoices`, `seriesDates`) for the choices and the preview; a test checks the words and
dates match the server.

## Planning

`POST /api/workspace/meetings/` takes `repeat: {rule, count}` or `repeat: {rule, until}`. Every
meeting gets the same time, place, agenda, people and checklist. Each person is told **once**:

- invited: "You're invited to Session meeting (Church hall), every month on the first Tuesday:
  4 meetings from Tue 5 Jan 2027, 18:00."
- checklist: "Please prepare the minutes for each Session meeting (4 meetings), the first by
  Sat 02 Jan."

The dashboard's form adds **Repeats** (after the date is chosen) and **Ends** ("After 12
meetings" or "On a date"), with a preview ("4 meetings: Tue 5 Jan, Tue 2 Feb, Tue 2 Mar and
Tue 6 Apr 2027") and the button "Plan 4 meetings and tell 3".

## This meeting, or this and the ones after it

`scope` is `this` (the default) or `following` on changing, cancelling, inviting and removing
people, and answering. "Following" means this meeting and the series' scheduled meetings after
it.

- **Changes:** a new time of day, place, title or agenda goes to each. A new day moves the later
  meetings too, keeping the pattern from the new day: if earlier meetings exist they stay in the
  old series and the rest become a new one; otherwise the series' first date moves. One message
  each: "… has changed for 3 meetings, the first now …".
- **Cancelling:** "Cancel only this one" or "Cancel this and the 3 after it", one message:
  "… has been cancelled from … on: 3 meetings". Cancelled meetings stay on the calendar.
- **Inviting and removing:** "Invite them to the 3 after it too" (on by default); removing asks
  "Only this meeting" or "This and the 3 after it".
- **Answering:** "Give the same answer for the 3 after it" sets the answer on later meetings the
  person is invited to that haven't started.

The meeting page shows the pattern, "Meeting 2 of 12" and "Next: Tue 2 Feb 2027, 17:30 to 19:30"
(only a meeting the reader can see). Lists mark repeating meetings with the Repeat icon.

## In the app

The meeting page (`src/app/staff/meeting.tsx`) shows the pattern with "Meeting 2 of 12", a
"Next meeting" row that opens it, and a "Same answer for the 3 after it" switch above the answer
buttons. The meetings list shows the pattern. Planning stays on the dashboard.
