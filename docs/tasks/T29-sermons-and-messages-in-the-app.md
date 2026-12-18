# T29: sermons and daily messages in the app

## Why

The second job of the staff side of the app (`docs/design/STAFF-APP.md`, approved by the owner):
add a sermon by its YouTube link, and write, check and publish the daily message. The owner said
"Start T29 sermons" (2026-12-17).

## Who can use it

The same staff as T28: those whose role can edit a branch's content. Other roles don't see the
rows.

## What staff can do

**You** has two more rows in the Staff section: **Sermons** and **Daily messages**.

### Sermons

Sermons arrive by themselves from the branch's YouTube channel: the server checks every linked
channel every 5 minutes (cron-job.org calls the sync), live services included. The owner's aim
is that every branch has its own channel linked; on 2026-12-18 only Chilanga's was. Adding a
sermon by its link is the backup, for a video that didn't arrive, such as one on another channel.
The Sermons page says which applies: "New videos on your branch's YouTube channel arrive here by
themselves", or, when the channel isn't linked, that a national admin links it on the dashboard
under Branches. (The staff profile now tells the app whether each branch's channel is linked.)

- The list shows the branch's sermons, newest first, with their picture, day and length. Hidden
  ones say "Hidden from members"; a live one says "Live".
- **Add a sermon:** paste the YouTube link (a **Paste the link** button reads it from the phone's
  clipboard). Our server asks YouTube for the video's title, date, words and picture, and the
  page fills them in to check: the day and time are when a live service started, in Zambia's
  time. Then add the series and Bible verse if they like, and save.
- A video that is already one of the branch's sermons is caught before YouTube is asked, with
  **Open that sermon**. If YouTube can't find the video or doesn't answer, the page says so and
  the details can be typed by hand.
- **Change a sermon:** its title, day, time, series, verse and description, or **Hide from
  members**. Sermons can't be removed, because the YouTube sync would bring them back; that is
  the website's rule too.

### Daily messages

- The list, latest day first, with **All**, **To check** and **Published**. Each shows its day
  ("Today", "Tomorrow"), who it is from and where it stands: "AI draft to check", "Draft, not on
  the website", "Published", "Published, shows from …" or "Turned down".
- **Write a message:** who it's from (the branch's ministers), the day, title, Bible verse, the
  verse itself and the message. **Publish**, or **Save as a draft**.
- **Check a draft:** an AI draft says which of the minister's sermons it came from. Change
  anything, then **Publish**, **Save the draft**, or **Turn this draft down**.
- A published message can be changed or **Unpublish**ed. Any message can be removed.
- The server's rule of one published message per minister per day is explained on the Day
  field when it is hit.
- A branch with no ministers is asked to add one on the dashboard first.

After saving, every staff form (T28's too) goes back to its list, even when it was the first page
open.

## What changed

- **API**: `GET /api/staff/<branch>/sermons/youtube/?video=<link>` gives a video's details
  without adding anything (`content/youtube_lookup.py`). One YouTube call, 1 unit of the daily
  quota, with the server's `YOUTUBE_API_KEY`; the key never reaches the phone or the logs. It
  answers "found", "not_found" or "unavailable", and refuses a non-YouTube link or a video that
  is already a sermon. Same staff rule as every branch address; added to the access matrix test.
- **App**: `src/lib/staffWords.js` (rules, Zambia time, payloads, buttons, all tested), the four
  screens in `src/app/staff/` (`sermons`, `sermon`, `messages`, `message`), the rows on You, and
  `backToList` in `src/state/staffContent.ts`.
- **New package**: expo-clipboard (Expo SDK 58's version), for **Paste the link**. No new
  permissions: Android lets the app read the clipboard only when the person taps Paste.

## Different from the design

- **No "share from the YouTube app into UPCZ" yet.** It would put UPCZ in every member's share
  menu for anything they share, and needs native code of our own. Paste covers the same need in
  one tap. It can be added later if staff ask for it.
