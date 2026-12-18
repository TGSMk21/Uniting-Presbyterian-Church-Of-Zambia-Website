# T31: Go live

## Why

The second half of going live from the phone (`docs/design/STAFF-APP.md`, "Going live", approved
by the owner). T30 connected a branch's YouTube channel and proved the streaming library. This
task lets the branch's minister and media team stream a service to that channel from the app.

The owner said "Start T31 Go live" (2026-12-18). Only the branch's minister and its media team
may go live; streams are public unless the person chooses otherwise (owner, earlier).

## Who may go live

- **The branch's minister:** a Branch Admin of that branch. Always.
- **The media team:** people the minister names with the **May go live** switch, on the
  website's dashboard: Staff, the person's page, **Going live**. The switch is offered for the
  minister's own branch's content editors and elders; a national admin can set it for anyone
  they manage. "Let them go live" asks once. Moving the person to another branch turns it off.
  The change history records it.
- Nobody else: a national admin can **end** a branch's live service (for when something goes
  wrong), but not start one. Members never see any of it.

## In the app

**You** has a **Go live** row in the Staff section for these people only ("Stream a service to
Alpha's YouTube channel"). It opens:

1. **The form.** The title (filled in as "Sunday service, 20 December", in Zambia's time), who can
   watch (**Anyone**, the default, or **Only with the link**), the camera (back or front), and
   quality (**Standard**, 480p, about 0.5 GB an hour, or **Clear**, 720p, about 1.2 GB an hour,
   the default). On mobile data a warning says how much it uses. A note asks them to turn the
   phone sideways and plug it in. If the channel isn't connected (or must be connected again, or
   going live isn't set up yet) it says so and who fixes it, instead of the form.
2. **Open the camera.** The screen turns sideways first, then asks for the camera and microphone
   (only now; members are never asked), then shows the picture with a clear **Start**. The close
   button goes back while nothing is live.
3. **Start.** The app asks our server; the server makes the YouTube broadcast and its stream, binds
   them, and hands back the address with a key for this one broadcast. The phone sends to it. The
   key is never kept on the phone or the server, and isn't logged.
4. **While live:** a red **LIVE 12:04** mark with the time, the title, "Live for 12:04 · Sending
   2.5 Mbit/s", and what YouTube shows (checked every 20 seconds: getting ready, on YouTube now,
   the connection is weak, or not receiving the picture). The screen stays on, and Back is
   held ("End it with the End button first").
5. **A dropped signal:** "The signal dropped. Trying again for 1:45 more". It tries again by
   itself for two minutes, to the same broadcast; if it can't, **Try again** and **End the
   service**.
6. **End** asks once ("Tap again to end", for 4 seconds), then the phone stops and the server
   tells YouTube the service is complete and deletes the stream, so the key stops working.
   "The live service has ended. YouTube finishes the recording, then it appears in Sermons by
   itself." with **Watch on YouTube**. If YouTube didn't hear, **Tell YouTube again**.

**One service at a time per branch.** If one is already running (started on another phone, or the
app was closed), the form shows it instead: its title, "Started by Mary Banda at 09:04", and
**Continue it on this phone** (the same broadcast, nothing new made) or **End it** (asks once).

## On the server

`content/youtube_live.py` and `content/youtube_live_views.py`; a `LiveBroadcast` per service
(the database allows only one open per branch).

| Address | Who | What |
| --- | --- | --- |
| `GET staff/<branch>/live/` | the branch's staff | whether they may go live, whether the channel is ready, and the running service |
| `POST staff/<branch>/live/start/` | minister or media team | makes the broadcast; the stream address once (`no-store`) |
| `GET staff/<branch>/live/<id>/` | the branch's staff | the service and what YouTube shows |
| `POST staff/<branch>/live/<id>/resume/` | minister or media team | the stream address again, to continue (`no-store`) |
| `POST staff/<branch>/live/<id>/end/` | minister, media team or national admin | ends it on YouTube |

The app's `app/staff/me/` says which branch the person may go live on (`go_live`).

YouTube's answers are turned into plain words: the channel not connected or needing connecting
again, live streaming not switched on for the channel (with how to switch it on), no
permission, YouTube's daily limit, and YouTube not answering. Anything made on YouTube for a
service that didn't start is removed again. A broadcast that never showed is deleted when ended;
one that did is kept, so its recording stays. If YouTube ends a service itself, the server
notices and marks it ended.

The broadcast starts by itself when the picture arrives and does not end by itself when the
picture stops (the phone keeps trying for two minutes), is recorded from the start with DVR, and
is marked not made for children.

## The privacy page

A new section, **Going live from the app**: the camera and microphone are used only by staff,
only on the Go live screen, the picture and sound go straight to the branch's YouTube channel,
and members are never asked.

## What the owner does

Before the test: T30's steps 1 to 3 (live streaming switched on for a test channel, the Google
Cloud project with the client ID and secret in Render, and the channel connected on the
dashboard).

### The test run with your phone (about 20 minutes)

1. Install the latest app from the **Android app** run on GitHub (the APK), or I send the link.
2. In the app: **You**, **Sign in as staff**, as the branch's minister (or someone with **May go
   live**). **Go live** appears in the Staff section.
3. Keep **Only with the link** for the test, choose **Clear**, and **Open the camera**. Allow the
   camera and microphone. The screen turns sideways.
4. **Start.** Within about 30 seconds the red **LIVE** mark appears and "On YouTube now." On a
   computer, open YouTube Studio for the channel, **Go live**, **Manage**: the service is there.
5. Turn wifi and mobile data off for 20 seconds, then on again. The app says it is trying again,
   then comes back by itself. YouTube shows the service carrying on.
6. Close the app completely and open it again: **Go live** shows the running service; **Continue
   it on this phone**, then **Start**.
7. **End**, then **Tap again to end**. YouTube shows the service as finished, and within a few
   hours the recording appears in the app's Sermons for the branch.
8. Tell me how the picture and sound looked on YouTube, and anything that was unclear.

## Tests

- API: `content/tests/test_youtube_live.py` (29 tests: who may start, continue and end; the
  May go live switch; one service per branch, including two at the same moment; everything made
  on YouTube is tidied up when starting fails; YouTube's refusals in plain words; ending when the
  channel was disconnected; the key never stored or logged; `no-store`). The access matrix lists
  the five new addresses.
- Website: `tests/staffAdmin.test.mjs` (the switch's three states and the change history's words).
- App: `tests/goLive.test.mjs` (the title, checks, choices, data use, the warning, addresses, the
  server's reasons, who started it, YouTube's words, the Live mark, and that the key is never
  kept), and `tests/live.test.mjs` (every build now allows the microphone).
- Browser, end to end: the app's web build against the real API, with stand-ins for YouTube and
  the camera.
- CI: the stream proof now uses the Go live camera screen: sideways, the two-tap End, and
  recordings that must be landscape.

## Not in this task

Facebook live (on hold by the owner). Switching camera, muting or the torch while live. Google's
verification of the project (needed before all branches connect; see T30).
