# T30: YouTube live, part 1

## Why

Going live from the phone (`docs/design/STAFF-APP.md`, "Going live", approved by the owner) is
split in two. This part does the two things everything else rests on:

1. **Connect a branch's YouTube channel** on the website's dashboard, by signing in with Google,
   so our server may create and end live broadcasts on that channel.
2. **Prove the streaming library**: show that the app can send the phone's camera and sound to a
   streaming server, and come back by itself when the signal drops, before any Go live screen is
   built on it (T31).

The owner said "Start T30 YouTube live" (2026-12-18). Facebook live is on hold (owner,
2026-12-18).

## Connecting a branch's YouTube channel

**Where:** Dashboard, Branch content, **Details and YouTube** (the page that was "Contact details
and map position"), in a new **YouTube channel** card under the contact details.

**Who:** the branch's minister (a Branch Admin of that branch) or a national admin. Content
editors see whether it's connected, but have no buttons. Other branches' staff and finance roles
are refused, as for every branch address.

**How it works:**

1. **Connect YouTube** asks our server for Google's sign-in address. The server makes a
   single-use sign-in attempt for that person and branch (15 minutes, PKCE), keeping only a hash
   of its state.
2. Google asks the person to sign in, choose the channel, and allow UPCZ to manage the YouTube
   account (the `youtube` permission, which creating and ending live broadcasts needs).
3. Google sends them back to the website, `/dashboard/youtube/connected`. The website passes
   Google's answer to our server, as the person signed in. The server swaps it for Google's
   lasting permission, finds the channel, and keeps the permission **encrypted** (Fernet, with a
   key made from `DJANGO_SECRET_KEY`, so there is no new secret to look after; changing that key
   means each branch connects again).
4. Connecting also records the channel as the branch's `youtube_channel_id`, so its videos and
   finished live services arrive in Sermons by themselves (the existing sync).
5. The card then says which channel is connected, by whom and when, with **Connect again** and
   **Disconnect** (asks once; tells Google to drop the permission; the channel stays recorded so
   the sync goes on). Both appear in the change history as "YouTube channel".

**Refused, with plain words on the card:** permission declined on Google's page, the YouTube
permission unticked, no lasting permission, a Google account without a channel, a channel already
connected to another branch, an expired or already-used sign-in, someone else's sign-in, Google
not answering, and "not set up yet" until the Google Cloud project exists. Addresses carry only a
short code for these, never words, so a link can't put other words on a staff page. Any
permission Google gave for a refused connection is handed straight back.

**Never leaves the server:** the client secret and Google's permission. Nothing from Google's
answers is logged. For going live (T31), the server asks Google for a short-lived token when it
needs one; if Google no longer accepts the permission (removed by the owner of the channel, or
after 7 days while the Google project is unverified), the card says to connect again.

**The privacy page** (`/privacy`) has a new "Church staff" section: how staff sign in, and what
connecting a YouTube channel gives UPCZ, what it is used for, that it is encrypted and never
shared, sold or used for advertising, how to remove it, and that UPCZ follows Google's API
Services User Data Policy. Google's review asks for this. Two older sentences were corrected:
members need no account (staff do), and staff can add photos to their branch's events.

### Addresses (API)

| Address | Who | What |
| --- | --- | --- |
| `GET staff/<branch>/youtube/` | the branch's staff | whether connected, which channel, by whom, whether set up |
| `POST staff/<branch>/youtube/connect/` | minister or national admin | Google's sign-in address |
| `POST staff/<branch>/youtube/disconnect/` | minister or national admin | forgets the permission |
| `POST staff-youtube/connected/` | whoever started that sign-in | finishes, with Google's answer |

### Settings (Render, backend)

| Name | What |
| --- | --- |
| `GOOGLE_OAUTH_CLIENT_ID` | from the Google Cloud project (below) |
| `GOOGLE_OAUTH_CLIENT_SECRET` | from the Google Cloud project; a secret, entered in Render only |
| `YOUTUBE_CONNECT_RETURN_URL` | optional; defaults to the first address in `FRONTEND_URL` + `/dashboard/youtube/connected` |

Connecting stays closed (the card says "isn't set up yet") until both Google values are set.

## The stream proof

**The library:** `expo-live-stream` 1.4.4 (MIT, an Expo module, published November 2026). On
Android it uses RootEncoder 2.8.1, a widely used open-source RTMP encoder. It sends to `rtmp://`
and `rtmps://` addresses, which is what YouTube takes. Rejected: `react-native-nodemediaclient`
(needs a commercial licence) and `@api.video/react-native-livestream` (last updated for React
Native 0.76; kept as the fallback).

**A fix to the library** (`mobile/scripts/patch-live-stream.mjs`, run after every install): when a
connection failed or dropped, 1.4.4 stopped reporting a stream but left its encoders and
microphone running, so End did nothing and trying again crashed the app. The fix stops them
whenever the connection is gone. It applies to 1.4.4 only: an update fails the install until the
fix is looked at again.

**Staying live** (`mobile/src/lib/live.js`, tested on its own): when the signal drops, the app
tries again after 2 and 3 seconds, then every 5 seconds, for two minutes from the first drop,
then stops and says so. Coming back keeps the stream's start time. A drop the library reports
twice is tried once. **End** stops it at any point and nothing restarts it afterwards. The
quality choices from the design are here too: Standard (480p, 1 Mbit/s) and Clear (720p,
2.5 Mbit/s, the default).

**The proof screen** (`mobile/src/app/live-proof.tsx`) asks for the camera and microphone,
shows the back camera, and streams to a test server with **Start** and **End**, saying what the
connection is doing. It works only in the stream-proof build, which names the test server; in
every other build its address goes straight home. Members' builds keep the microphone blocked
until T31.

**The check** (`.github/workflows/stream-proof.yml`, `mobile/scripts/stream_proof.py`): CI builds
the stream-proof copy and runs it on an Android 14 emulator whose camera shows its moving test
scene. ffmpeg on the CI machine plays YouTube's part. The app streams for 25 seconds; the server
then stops, as if the signal dropped; the app must say it is trying again, come back by itself
when the server returns, and stream 15 more seconds; then **End**. Both recordings must hold
H.264 video and AAC sound of the expected length, and a picture from each is printed in the log.
It passes (run 6; the details are in `docs/tasks/reports/T30-report.md`).

**Still to prove with the owner (T31):** a real YouTube test broadcast from a real phone, on the
church's connection, once the Google project and test channel exist.

## What the owner does

### 1. A test YouTube channel with live streaming on (start this first: it can take 24 hours)

1. On a computer, sign in to YouTube with the Google account that owns the branch's channel (for
   the test, any channel the church controls, such as Chilanga's).
2. Go to **youtube.com/features**. Next to **Live streaming**, choose **Enable** and verify the
   account by phone if asked.
3. YouTube can take **up to 24 hours** before the channel may go live. Nothing else is needed;
   streaming from our app counts as encoder streaming, so the 50-subscriber rule for YouTube's own
   phone app doesn't apply.

### 2. The Google Cloud project (about 15 minutes)

Use a Google account the church controls (not a personal one), as whoever holds it manages the
project.

1. Go to **console.cloud.google.com** and sign in. At the top, open the project list and choose
   **New project**. Name it **UPCZ** and create it. Make sure **UPCZ** is chosen at the top.
2. Open the menu, then **APIs and services**, then **Library**. Search for **YouTube Data API v3**,
   open it and press **Enable**.
3. Open the menu, then **Google Auth Platform** (it may be called **OAuth consent screen**), and
   press **Get started**:
   - App name: **UPCZ**. User support email: the church's email.
   - Audience: **External**.
   - Contact information: the church's email. Agree to the policy and **Create**.
4. **Branding:** application home page
   `https://uniting-presbyterian-church-of-zamb-navy.vercel.app`, privacy policy
   `https://uniting-presbyterian-church-of-zamb-navy.vercel.app/privacy`. Leave the logo empty
   for now (a logo means Google must check it first). Save.
5. **Data access:** **Add or remove scopes**. Tick **YouTube Data API v3**,
   `.../auth/youtube` ("Manage your YouTube account"). Update, then Save.
6. **Audience:** under **Test users**, **Add users**: the Google account(s) that will connect a
   channel for the test (up to 100). Save.
7. **Clients:** **Create client**. Application type **Web application**, name **UPCZ website**.
   Under **Authorised redirect URIs**, **Add URI**:
   `https://uniting-presbyterian-church-of-zamb-navy.vercel.app/dashboard/youtube/connected`
   (exactly this). Press **Create**. Google then shows a **Client ID** and a **Client secret**.
8. In **Render** (dashboard.render.com), open **upcz-backend**, then **Environment**, and add:
   - `GOOGLE_OAUTH_CLIENT_ID` = the Client ID
   - `GOOGLE_OAUTH_CLIENT_SECRET` = the Client secret

   Save; Render restarts the server. Please put these only in Render, not in messages.
9. Tell me it's done. I check the dashboard card now offers **Connect YouTube** (without seeing
   the values).

### 3. Connect the test channel

On the dashboard: **Branch content**, the branch, **Details and YouTube**, **Connect YouTube**.
Sign in with a test user from step 2.6, choose the channel, and allow. While the project is
unverified, Google shows "Google hasn't verified this app": choose **Advanced**, then **Go to
UPCZ**. It's ours. The card then shows the channel as connected.

### Later: Google's verification (before all 10 branches connect)

While the project is in testing, only the listed test users can connect, and Google ends their
permission every 7 days (the card then says to connect again). To lift that, the project is sent
for Google's verification: it needs the privacy page (done), the website's address shown as the
church's own (verified in Google Search Console), and a short video of the connect step. It
usually takes days to a few weeks. I'll prepare the video and the answers when we get there.

## Tests

- API: `content/tests/test_youtube_connect.py` (25 tests): starting (state, PKCE, who may,
  not set up, old attempts cleared), finishing (connects and records the channel; encrypted;
  once only; expired; someone else's; signed out; declined; permission unticked; no lasting
  permission; no channel; channel taken; Google down; nothing logged; connecting again replaces
  and releases the old permission), disconnecting, and short-lived tokens (including a removed
  permission and a changed secret key). The access matrix lists the new addresses.
- Website: `tests/youtubeConnect.test.mjs` (where people are sent back, codes only, Google's own
  sign-in page only, dates in Zambia's time, the return page keeps Google's code out of other
  sites' logs).
- App: `tests/live.test.mjs` (staying live, qualities, words, and that members' builds keep the
  microphone blocked and the proof screen closed), and `tests/patchLiveStream.test.mjs` (the
  library fix is applied, exactly once, to the pinned version).
- Browser, end to end: the real API and website with a stand-in for Google.
- CI: the stream proof, and the usual APK build and emulator walk-through.

## Out of scope (T31)

The Go live screen and who sees it ("May go live" switch for the media team), creating and ending
the YouTube broadcast, landscape filming, the mobile data warning, and the test run with the
owner's phone.
