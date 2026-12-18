# T31 report: Go live

## Result

A branch's minister, and the people they name with the new **May go live** switch, can stream a
service to the branch's YouTube channel from the app: choose a title, who can watch, the camera
and quality, open the camera (sideways), **Start**, stay live through a dropped signal, and
**End** with two taps. The server makes and ends the YouTube broadcast; the stream key is handed
over once and never kept. A service running on one phone can be continued or ended from another.

Still to do with the owner: the test run with a real phone and a real YouTube channel
(`docs/tasks/T31-go-live.md`, "The test run with your phone"), once T30's Google steps are done.

## End-to-end test (the app, the server and a stand-in YouTube)

The app's web build (with a stand-in camera that answers like the phone's) against the real API
on Postgres, with a local stand-in for Google's token address and YouTube's live addresses.
47 checks, all passing:

- A content editor not on the media team has no **Go live**, and the address says who it is for.
- The minister has **Go live** on You. The form starts with today's title in Zambia's time, the
  branch's channel name, **Anyone**, **Clear** (1.2 GB an hour), and the sideways and charger note.
- An empty title is caught before YouTube is asked anything. The choices explain themselves.
- Opening the camera makes nothing on YouTube. The camera gets Standard and the front camera as
  chosen.
- **Start** makes one broadcast with the title, only with the link, using the branch's token, and
  its stream, bound. The phone sends to YouTube's encrypted (`rtmps`) address with the new key.
- While live: the red LIVE mark with the time, "Sending 1.0 Mbit/s", "On YouTube now." and **End**.
  The server shows the service open, started by the minister, and doesn't hold the key.
- A second start while one is live is refused, naming who started it.
- A dropped signal: "The signal dropped. Trying again", the LIVE mark and the stale sending rate
  go. It comes back by itself, to the same address, without a new broadcast.
- One tap on End asks again; the second ends it. YouTube is told the service is complete, its
  stream is deleted, the end page says the recording comes to Sermons, with **Watch on YouTube**.
  The change history has "started" and "ended" by the minister. **Done** gives a fresh form.
- Named for the media team, Peter gets **Go live**. With Mary's service running, he sees it, who
  started it and when, and **Continue it on this phone**, which sends to the same key and makes
  nothing new. He ends it; the server records Mary started it and Peter ended it.
- **End it** from the form (no camera) asks once, then ends it. Dark mode checked.
- With the switch off again, the server refuses Peter.

## Automated tests

| Suite | Result |
| --- | --- |
| API (all) | 1146 pass, 29 new (`content/tests/test_youtube_live.py`); the access matrix covers the five new addresses; migrations and checks clean |
| Website | 372 pass, 2 new (`tests/staffAdmin.test.mjs`); lint clean; build passes |
| App | 216 pass, 12 new (`tests/goLive.test.mjs`); types and lint clean; web export builds |

## CI

- **Stream proof** (runs on commits 7e27b7c and 2bedd18): the proof screen is now the Go live
  camera screen. All 17 checks passed both times: it goes live, stays live 25 seconds, says it is trying again when the server
  drops, comes back by itself, one tap on End doesn't end it, the second does, and the app keeps
  running. Both recordings are H.264 and AAC and now **854x480, sideways** (28.8 and 21.3
  seconds; T30's were 480x854). The emulator's screenshots show the LIVE mark and End in the
  bottom right corner.
- **Android app** (same commit): the APK builds and the emulator walk-through passes.

## Changes made along the way

- The emulator's ended screen showed "Ended" as white text with no backing, unreadable over a
  bright picture. It now has a dark backing.
- After a drop, the last sending rate and "On YouTube now." stayed on screen. They now show only
  while live (also noted in T30's report).
- A broadcast id clashing in the database was reported as "already live" with nobody live, and
  crashed. It is now an error unless a service really is open (found by the API tests).
- The design said Clear uses 1.1 GB an hour; with the sound it is 1.2. The design, the app and its
  tests now take the figure from one place.
- Every build now allows the microphone (asked only when staff go live). Members' builds blocked
  it until now.
