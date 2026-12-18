# T29 report: sermons and daily messages in the app

## Result

Staff who can edit a branch's content can now add a sermon from its YouTube link (YouTube fills
in the details), change or hide sermons, and write, check, publish, unpublish, turn down or
remove daily messages, from the UPCZ app.

## End-to-end test

Run locally against the real API (Postgres), with a local stand-in for YouTube, and the app's web
build on a phone-sized browser, signed in through real staff sessions. 49 checks, all passing:

- You shows Sermons and Daily messages for a content editor, and not for a treasurer.
- With no YouTube channel linked, Sermons says videos don't arrive by themselves and who links
  the channel. With it linked, it says new videos arrive by themselves, and the add page says
  adding is only for a video that didn't.
- A link that isn't YouTube asks YouTube nothing. **Paste the link** puts the copied link in.
- The server asks YouTube once, for that video only, with its own key. The title, description,
  day and time arrive; a live service is dated when it started, in Zambia's time (07:04 UTC
  shows as 09:04).
- Saved, the sermon is on the server at that time with the verse and series, and members see it.
- The same video again is caught before YouTube is asked, and **Open that sermon** opens it.
- A video YouTube can't find, and YouTube failing, both say so; details typed by hand save with
  the chosen day and time.
- Hiding a sermon marks it in the list and on the server, and members stop seeing it.
- The AI's draft shows as "AI draft to check" with the sermon it came from. Publishing it puts it
  on the members' home, with who published it.
- An empty message is stopped. A second published message for the same minister and day is
  stopped with the server's reason; from the other minister it publishes.
- A draft for tomorrow, the **To check** and **Published** filters, unpublishing (members then see
  the other message for today), turning a draft down, and removing a message.
- The branch's change history records the sermons and messages added, changed and removed.
- A branch with no ministers is asked to add one first. Signed out, the pages ask for staff
  sign-in.

The T28 test (34 checks) was run again after the change to how forms go back to their list, and
still passes.

## Bug the test found

After saving, a form went back to the page before it. When the form was the first page open
(opened from a link, or after the app restarted), there was nothing to go back to, so the saved
form stayed on screen. Every staff form now goes to its list in that case.

## Other checks

| Check | Result |
| --- | --- |
| API tests | 1092 pass, including 13 new for the YouTube lookup, the access matrix's new address and whether a branch's channel is linked |
| App tests | 186 pass, including 15 new for sermon and message rules, Zambia time and links |
| Typecheck and lint | Clean |
| Android, run 50188803603 | APK upcz-app-63 built; the emulator device test passed every step and the reopen, with no crash, first time |
| Android, run 50247050333 | After the sermons-arrive-by-themselves change: APK upcz-app-64 built; the device test passed every step and the reopen |

## The device test made steadier

Runs 60 (T28) and 62 failed before reaching our app's screens: the emulator's own home screen,
Pixel Launcher, stopped responding and its box came straight back each time the test pressed
Wait. The test opens the app itself, so it now turns the launcher off before it starts, and
closes any other stalled app instead of waiting on it. It still waits on our own app, so a real
hang in UPCZ would fail the test. Run 63 passed first time with this change.

## Still to know

- The emulator device test walks the member side of the app, not the staff screens.
- The YouTube lookup needs this work on the live API (a push to master). Until then, adding a
  sermon in the app says YouTube's details couldn't be fetched and lets staff type them.
