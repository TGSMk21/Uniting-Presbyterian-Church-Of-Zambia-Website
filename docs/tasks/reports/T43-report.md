# T43 report: repeating meetings

## Result

- **Dashboard:** planning a meeting can make it repeat weekly, every two weeks, monthly (on a
  date or a weekday) or every three months, ending after a number of meetings or on a date. A
  preview lists the dates. Each date is a real meeting with the same people and checklist, and
  each person gets one message for the series.
- Changes, cancelling, inviting and removing people, and answers can be for one meeting or for
  it and the ones after it. Meeting pages show "Meeting 2 of 12" and the next one; lists mark
  repeating meetings.
- **App:** the meeting page shows the pattern and the next meeting, with a switch to give the same
  answer for the rest; the list shows the pattern.

## Tests

- **Server:** 1,410 tests pass (25 new in `workspace/tests/test_series.py`). They cover:
  - every rule's dates and words, across the year end, and the refusals (a fifth weekday, not
    the last weekday, a day after the 28th, an unknown rule);
  - the limits (2 to 52 meetings, a year, a last date after the first, at least two meetings);
  - planning: each meeting's time, people and checklist, one message each for invitations and
    work;
  - changing this one or the following: the time, the place, moving the day (splitting the
    series, or moving its first date), one change message;
  - cancelling, inviting, removing and answering for the following; who may do it; the next
    meeting shown only when the reader can see it, with its end time.
  - `makemigrations --check` finds nothing to make.
- **Website:** 441 tests pass (7 new in `tests/meetingSeries.test.mjs`):
  - the words and dates match the server's for every rule;
  - the choices for a date, the preview, the form's errors;
  - the scope sent for edits, the wiring of cancel, attendees and answers;
  - pattern words lowercased only at the first letter.
  - Lint has no errors.
- **App:** `npm run check` passes: 291 tests (3 new), the type check and lint.
- **End to end:** a local server on Postgres, the dashboard and the app's web build, 34 checks,
  all passing:
  - the minister plans four monthly Session meetings: the choices, the preview for "after" and
    "on a date", four meetings with three people and three pieces of work each, one message
    each;
  - lists mark repeats; changing the second and following to 17:30 in the church hall moves
    meetings 2 to 4 and sends one message;
  - cancelling only the third, with the dialog's two answers;
  - the form on a phone at 390 px with nothing too wide;
  - in the app (light and dark), an elder sees the pattern and the next meeting, and sends
    apologies for all, leaving the cancelled third alone;
  - the clerk on the dashboard answers for the rest; no page errors.
- **Screenshots** looked at: planning on a desktop and a phone, the first meeting page, the cancel
  dialog, the change choice, the app's meeting page (light and dark) and list.

## Found and fixed while checking

- The next meeting had no end time, so the dashboard and app could not show "17:30 to 19:30".
  The server now sends it.
- "Meeting 2 of 12" and the next meeting link sat on different lines' baselines. Aligned.
- The cancel dialog lowercased the weekday ("every month on the first tuesday"). Only the first
  letter is lowercased now.
- On a phone, choosing the date before the page was ready left the Repeats list empty; the end
  to end run now waits for the page, as a person would.

## Waiting on the owner

- Nothing new. Planning a series is on the dashboard only; the app shows and answers them.
