# Staff in the app

**Status:** approved by the owner on 2026-12-17, with the answers below.

The owner's choices: the admin side lives in the same app, behind a staff sign-in that members
never see. The first version does three jobs; everything else stays on the website dashboard:

1. **Notices and events:** post, edit and remove the branch's notices and events, with a photo
   from the phone.
2. **Sermons and messages:** add a sermon by its YouTube link; write, check and publish the
   daily message.
3. **Go live (pastors):** a minister starts a live stream of the service from the phone, on the
   branch's YouTube channel.

## Signing in

The dashboard's sign-in only answers the website's own server, so passwords cannot be guessed
against the API from anywhere else. The app keeps that rule: **it never asks for a password**.

1. On You, a quiet row: **Sign in as staff**.
2. The app opens the website's sign-in page in the phone's browser (a secure in-app browser
   tab). The person signs in exactly as on the dashboard: password, then the two-step code.
   Password changes, two-step set-up and locked accounts all work as they do today.
3. The website hands the app a **one-time pass** that works once, for 60 seconds, and only with a
   secret the app made for this sign-in (PKCE). A pass that is copied or intercepted is useless.
4. The app swaps the pass for its own session and keeps it in Android's secure storage
   (Keystore), never in ordinary app storage.

**The app's session** is separate from the website's:

- It is named after the phone ("Samsung A15, signed in 17 December"). Every session shows on the
  dashboard, where the person or a national admin can end it at once.
- It lasts 30 days from the last use, then the person signs in again.
- Signing out on the phone ends it on the server too.
- Deactivating an account, or a role change, ends all its app sessions.
- What a person can do is decided by the server from their role and branch, exactly as on
  the dashboard. The app only hides what they cannot use.

Signed in, You shows a **Staff** section with the jobs that person's role allows, and the
person's name and branch. Members' screens do not change.

## Notices and events

- A list of the branch's notices and events, newest first, with drafts marked.
- Add or edit: title, words, dates (events: date, time and place), and a photo taken now or
  chosen from the phone. Photos are made smaller on the phone before upload, as the website does.
- Remove asks once ("Remove this event? Members will stop seeing it.").
- Uses the dashboard's existing staff endpoints (`staff/<branch>/announcements`,
  `staff/<branch>/activities`), so the same rules and change history apply.

## Sermons and messages

- **Sermons arrive by themselves** from each branch's own YouTube channel (the owner's aim:
  every branch has its own channel, linked). Adding one by its link is the backup, for a video
  that didn't arrive, such as one on another channel.
- **Add a sermon (backup):** paste or share a YouTube link (sharing from the YouTube app straight into
  UPCZ also works). The title, date and picture come from YouTube; the person checks them and
  saves.
- **Daily message:** see today's and upcoming messages; write one, or check the one drafted for
  the day, then publish. Uses `staff/<branch>/messages` and `staff/<branch>/sermons`.

## Going live

Only a branch's **minister** (its Branch Admin) and the branch's **media team** see **Go live**.
The minister (or a national admin) marks who is on the media team on the dashboard: a "May go
live" switch on that person's staff page (a content editor or elder of the same branch), for
their own branch only. Moving someone to another branch turns it off. Each branch streams to **its own YouTube channel**, and a stream is **public** unless the
person chooses "only people with the link".

**Once per branch, on the website dashboard** (Branch content, Details and YouTube): the branch's
minister or a national admin connects the channel by signing in with the Google account that
manages it (built in T30). Our server keeps Google's permission, encrypted. The app
and the phone never hold it.
Connecting also records the branch's channel, so its videos and finished live services arrive
in Sermons by themselves (the YouTube sync), without anyone setting the channel by hand.

**On a Sunday, in the app:**

1. Go live: a title (filled in: "Sunday service, 20 December"), who can watch (public by
   default, or only people with the link), the camera (back by default) and quality (see data, below).
2. A camera preview with a clear **Start** button.
3. Start: our server asks YouTube to create the broadcast and gives the phone a stream key that
   works for this one broadcast only. The phone sends the camera and sound to YouTube.
4. While live: the time, a red "Live" mark, the connection's health, and **End**. If the signal
   drops, the app keeps retrying for two minutes before it gives up and says so. The camera
   screen is sideways (landscape), whichever way the phone was held.
5. End asks once ("Tap again to end"), then our server tells YouTube the broadcast is over. The recording then
   appears in Sermons, through the YouTube sync that already runs.

**Data and phones.** Streaming uses mobile data or wifi:

| Quality | About | Per hour |
| --- | --- | --- |
| Standard (480p) | 1 Mbit/s | 0.5 GB |
| Clear (720p, default) | 2.5 Mbit/s | 1.2 GB |

The app warns when the phone is on mobile data, keeps the screen on, and suggests a charger.

**What must be true first (outside our code):**

- Each branch's YouTube channel has live streaming switched on. YouTube asks for phone
  verification, and **the first switch-on can take up to 24 hours**. Streaming from our app
  counts as encoder streaming, so YouTube's 50-subscriber rule for its own app does not apply.
- **A Google Cloud project** for UPCZ with YouTube access. The owner creates it (I give the
  exact steps). Google must **verify** the app before branches outside a test list can connect,
  because YouTube access is a sensitive permission. Until then it works for up to 100 named test
  accounts, and Google ends their permission every 7 days, so each would reconnect weekly.
  Verification needs the privacy page (we have one) and a short video of the connect step; it
  usually takes days to a few weeks.

**The risky part, done first:** sending video from the phone needs a native streaming library
that works with the app's React Native version. T30 starts by proving one on the Android test
emulator (streaming to a test server, and to a test YouTube broadcast) before any screens are
built. If none works reliably, the fallback is: the app creates the broadcast and opens it in
YouTube's own app or a free streaming app, so pastors still start from UPCZ.

## Tasks

| Task | What | Needs from the owner |
| --- | --- | --- |
| T27 | Staff sign-in in the app: website hand-off, one-time pass, the app's own sessions, the Staff section, sessions on the dashboard | Nothing |
| T28 | Notices and events from the phone | Nothing |
| T29 | Sermons by YouTube link, and daily messages | Nothing |
| T30 | Go live, part 1: prove the streaming library on the emulator; connect a branch's YouTube channel on the dashboard (`docs/tasks/T30-youtube-live-part-1.md`) | The Google Cloud project; a test YouTube channel with live streaming on |
| T31 | Go live, part 2: the "May go live" switch, the app's Go live screen, start, stay live, end (`docs/tasks/T31-go-live.md`) | A test run with the owner's phone |

Each task is tested the same way as T26: backend tests, app tests, web screenshots, and the
Android emulator walk-through in CI (extended for the staff screens with a test staff account on
a test server).

## The owner's answers

1. Each branch streams to its own YouTube channel.
2. Ministers and the branch's media team may go live; the minister names the media team.
3. Streams are public by default.

## Also live on Facebook

**Chosen by the owner on 2026-12-20 (Way B):** a branch can go live on YouTube, on its connected
Facebook page, or on **both at the same time** via the church's own relay server (`relay/`).

**What Facebook needs.** Each branch connects its Facebook page once on the dashboard (Social
posts, T34). Broadcasting a live video to a Page uses the same Page access token
(`pages_read_engagement`, `pages_manage_posts`), so no second Facebook connection is needed.

**How the video gets to both (Way B).** The phone sends **one** RTMP stream to `relay/`
(MediaMTX + FFmpeg `-c copy` `tee` fan-out with `onfail=ignore`, deployed on a small US$5 VPS).
The backend registers a single-use stream key via `LIVE_RELAY_URL` and `LIVE_RELAY_TOKEN`, and
deletes the relay session when the service ends. Stream keys are never stored or logged.

- If only YouTube or only Facebook is connected (or `LIVE_RELAY_URL` is not yet configured in
  Render), staff can still go live directly on whichever platform is connected.
- Once both channels are connected and `LIVE_RELAY_URL` + `LIVE_RELAY_TOKEN` are set in Render,
  **Both** appears automatically on the **Go live** screen and becomes the default.
