# T35: Push notifications from the server

## Why

Until now the app could only remind people of things it already knew: an event they added, a post
they planned. It couldn't say "your branch is live now", because only the server knows that. The
owner said "Make the push notifications" (2026-12-18). This was the first idea in the feature list
("Push notifications from the server, such as a service is live now").

The comments and numbers for Facebook posts, earlier pencilled in as T35, are now T36.

## What a phone is told

| What | Who gets it | When | Tapping it opens |
| --- | --- | --- | --- |
| **"Alpha is live now"**, with the service's title | Members of that branch who turned on **When a service is live** | As soon as the server sees the service is live: when YouTube shows the picture from the app's Go live (T31), or at the regular YouTube check for services started elsewhere | Today, which shows the live service |
| **A new notice**, with its title and the start of its words | Members of that branch who turned on **New notices** | When the notice is saved with **Send to members' phones** ticked, or at 07:00 on its first day if that is later | Notices, with that notice open |
| **A post to approve** | The branch's minister (a national admin for the national church's posts, or when a branch has no minister) | When a post is sent for approval, or an approved post is changed and needs approving again | The post |
| **Your post was sent back**, with the note | Whoever wrote it | When the minister sends it back | The post |
| **Your post was approved** | Whoever wrote it | When it is approved (not when the minister approves their own) | The post |
| **Facebook refused a post**, or the page was disconnected (T34) | As T34: the planner and whoever connected the page | When it happens | The post |

The staff ones also appear under the dashboard's bell, as T34's do. A staff member's phone gets
them only while they are signed in to the app on it.

**Quiet at night.** Notices and staff messages saved between 21:00 and 06:00 (Zambia's time) wait
until 06:00 (notices until 07:00). "Live now" is never held: services happen when they happen.

**Never stale.** A "live now" not sent within two hours, or after the service has ended, is
dropped. A notice not sent by the end of its last day (or within three days) is dropped, and so is
a staff message after three days. A deleted notice's message is dropped. An unlisted live service
(T31, "Only people with the link") is never announced.

**Once only.** Each live service, notice and staff message is sent once, however many times the
server sees it.

## Members choose

Nothing is sent to a member until they turn it on. Under **You**, a new **From your branch** group
has two switches, **When a service is live** and **New notices**. Turning either on asks for the
phone's permission the first time (Android 13 and later ask; older phones don't).

Today shows a small card once, after the branch is chosen: "Know when Alpha is live", with **Turn
on** (both switches on) and **Not now**. Either answer hides it for good; the switches stay under
You.

Changing branch moves the phone to the new branch's messages. **Delete my information from this
phone** tells the server to forget the phone.

If the phone has notifications blocked in Android's settings, the group says so and how to allow
them. If this version of the app has no push (a build without Firebase, or the web), the group says
that instead and the card never shows.

## What the server keeps

For each phone that turned something on, or is signed in as staff: the phone's push address from
Google (a long random token), its branch, the two choices, the staff sign-in it belongs to (if
any), when it was registered and when it was last seen. **No name, email or phone number.** The
app sends this again at most once a day, and when the token changes.

A phone is forgotten when Google says its token no longer works, when both switches are off and it
isn't signed in as staff, on **Delete my information**, or after 90 days without being seen.

For each message: what it is about, its words, when it may go, when it went, and how many phones
it reached. The privacy policy has a new section saying all this.

## How it is sent

**Firebase Cloud Messaging (FCM)**, Google's service for Android push, through its HTTP v1 API
(`fcm.googleapis.com/v1/projects/{project}/messages:send`). The server signs in to Google with a
service account key, kept only in Render (`FCM_SERVICE_ACCOUNT`), and gets a short-lived access
token (one hour, kept in memory). One request per phone, a few at a time.

Messages go into an outbox when they are made. They are sent straight away in the background, once
the save has gone through, so saving a notice or going live isn't slowed down. The regular call
that checks YouTube (`POST /api/tasks/sync-youtube/`, every 10 minutes, every 5 on Sunday
mornings) also sends anything due or left over, such as notices for 07:00 and messages that
waited for the night to pass. A sender takes each message with a database lock, so two never send
the same one.

Each message has an Android channel, so people can silence one kind in Android's settings without
losing the rest: **Live services**, **Notices from your branch** and **Posts to approve** (staff).

**Google's answers:** a token Google says is gone (`UNREGISTERED`, or `INVALID_ARGUMENT` about the
token) is deleted. A refusal of our key (401 or 403) leaves the message in the outbox for the next
call, and is logged without the key. Anything else for one phone is skipped; that phone doesn't
get that message.

**Switched off** until `FCM_SERVICE_ACCOUNT` is in Render and the app is built with Firebase's
`google-services.json`. Until then, phones can still register (so they are ready), messages are
made and dropped when stale, and nothing is sent.

## Changes on the website

- **Notices:** the form for a new notice has **Send to members' phones**, ticked. A saved notice
  says "Sent to 34 phones", "Goes to members' phones at 07:00 on 21 December", or nothing if it
  wasn't sent.
- **Privacy policy:** a section on notifications.

## Changes in the app

- **You:** the **From your branch** group.
- **Today:** the one-time card.
- **Staff notices:** the same **Send to members' phones** switch for a new notice.
- Tapping a message opens Today, the notice or the post, as in the table above.

## For the owner

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and sign in with the
   church's Google account. **Create a project** (for example "UPCZ app"). Google Analytics isn't
   needed.
2. In the project, **Add app**, choose Android, and enter the package name `org.upcz.app`.
   Download **google-services.json**. (It identifies the app to Firebase. It isn't a password,
   but keep it out of the repository like the rest of the build settings.)
3. In GitHub, the repository's **Settings**, **Secrets and variables**, **Actions**, add a secret
   named `UPCZ_GOOGLE_SERVICES` and paste the whole file into it. The Android builds then include
   push.
4. In Firebase, **Project settings**, **Service accounts**, **Generate new private key**. This
   downloads a JSON file. **This one is a password:** anyone with it can send messages to the
   app's users.
5. In Render, the `upcz-backend` service, **Environment**, add `FCM_SERVICE_ACCOUNT` and paste the
   whole JSON file as its value. Save; the server restarts. Then delete the downloaded file.
6. Install the next APK, turn on both switches under You, and ask a minister to go live for a
   minute. The phone should say the branch is live within a few seconds of the picture arriving.

## Not checked here

FCM can't be reached in the same way from the test machine, and a real phone is needed to see a
message arrive. The request and answer formats follow Google's published HTTP v1 API, and the
tests use a stand-in that answers the same way. Step 6 above is the real check, and so is whether
tapping a message opens the right page when the app was closed.

## For developers

- The code lives in `backend/church_erp/content/push.py` (models in `content/models.py`:
  `PushDevice`, `PushMessage`), with the app's addresses in `api/app_push.py`.
- `POST /api/app/devices/` `{token, branch, live, notices}`: registers or updates a phone (no
  sign-in needed; a staff app sign-in, if sent, links the phone to it). `POST
  /api/app/devices/forget/` `{token}` forgets it. Both are rate limited.
- `push.queue_live(...)`, `push.queue_notice(notice)`, `push.queue_for_people(...)` make messages;
  `push.send_due()` sends. `workspace.notify.notify()` queues a push for the `social` kind.
- App: `mobile/src/lib/push.js` (pure decisions, tested), `mobile/src/platform/push.ts` (the
  phone), `mobile/src/platform/push.web.ts` (the web build: unavailable, or a test token).

## Tests

See the report, `docs/tasks/reports/T35-report.md`.
