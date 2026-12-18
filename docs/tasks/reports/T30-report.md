# T30 report: YouTube live, part 1

## Result

A branch's minister or a national admin can connect the branch's YouTube channel on the
dashboard by signing in with Google. The server keeps Google's permission encrypted, records the
channel for the sermon sync, and can get a short-lived token for going live (T31). The app has
the logic for staying live through a dropped signal, and a stream proof that runs in CI.

## End-to-end test (connecting)

Run locally against the real API (Postgres) and the real website, with a stand-in for Google's
token and channel addresses, and Google's sign-in page played by the browser test. 29 checks, all
passing:

- The details page has the YouTube card; the minister can connect and is told which Google
  account to use.
- Connect goes to Google's sign-in page, asking only for the YouTube permission, lastingly, with
  PKCE, and with the website's return address. The client secret never reaches the browser.
- Back on the branch's page, the card says connected, with the channel and who connected it.
- The server holds the permission encrypted and records the channel for the sync. Google got the
  code with the secret, the verifier and the same return address.
- The same answer from Google used twice is refused.
- Declining on Google's page says so and keeps the existing connection. An account without a
  channel is explained, its permission is handed back, and the working connection stays.
- Words put in the page's address are not shown.
- Disconnect asks once, tells Google, forgets the permission and keeps the channel for the sync.
  The change history has "connected" and "disconnected".
- On a phone-sized screen there is no sideways scrolling.
- A national admin sees "YouTube channel" in the change history.
- A content editor sees the channel is connected, has no buttons, and is told who can change it.

Screenshots: not connected, connected, declined, the disconnect question, a phone, an editor's
view, and the privacy page's new section.

## Automated tests

| Suite | Result |
| --- | --- |
| API (all) | 1117 pass, 25 of them new (`content/tests/test_youtube_connect.py`) |
| Website | 370 pass, 9 new (`tests/youtubeConnect.test.mjs`); lint clean; build passes |
| App | 204 pass, 18 new (`tests/live.test.mjs`, `tests/liveProof.test.mjs`, `tests/patchLiveStream.test.mjs`); types and lint clean |

## The stream proof in CI

The Stream proof workflow (`.github/workflows/stream-proof.yml`, run 6 on commit 8456246) builds the
stream-proof copy of the app, streams the emulator's camera and microphone to ffmpeg playing the
streaming server on the CI machine, at Standard (480p), and passed all 17 checks:

- The proof screen opens, Start connects, and the app goes live in about 20 seconds.
- It is still live, and the library still streaming, 25 seconds later.
- The server stops, as if the signal dropped. The app says "The signal dropped. Trying again for
  1:58 more" within 5 seconds, and keeps trying.
- The server comes back. The app reconnects by itself within 9 seconds, and is still live and
  streaming 15 seconds later ("Live for 0:47": the time counts from the first start).
- End says "The stream has ended", and the app is still running.
- Both recordings hold H.264 video and AAC sound, 480x854: 31.0 seconds before the drop and
  20.8 seconds after it. A frame from each shows the emulator's camera scene.

Runs 1 to 5 found and fixed, in order: the microphone blocked in the proof copy, an emulator
slowed by too few cores (and System UI's "isn't responding" box restarting it), Start pressed
before the opening had finished, the library's microphone crash after a failed connection (below),
and the screen being unreadable while the camera picture moves (the proof screen now writes its
state to the log for the check to read). Clear (720p) and a real phone's hardware encoder are
proven on a phone in T31.

For T31: the stream is portrait (landscape is in T31's plan), and the proof's debug line keeps
the last sending rate after End; the Go live screen should clear it.

## Changes made along the way

- The privacy page said there were no accounts in the app and that the app uploads no photos;
  both stopped being exactly true for staff in T27 and T28. Corrected, with the new "Church staff"
  section.
- The "May go live" switch moves to T31, with the Go live screen it controls.
- The streaming library (expo-live-stream 1.4.4) had a bug the proof found: when a connection
  failed or dropped it stopped reporting a stream but left the encoders and microphone running.
  End then did nothing, and trying again put a second reader on the microphone, which Android
  aborts (run 4 crashed so). A phone would have crashed the first time its signal dropped.
  `mobile/scripts/patch-live-stream.mjs` fixes it after every install, and refuses any other
  version of the library, so an update has to be looked at again.
- The device test scripts read the last screen dump when a new one failed, so a moving camera
  picture could make them see an old screen. They now delete it first.
