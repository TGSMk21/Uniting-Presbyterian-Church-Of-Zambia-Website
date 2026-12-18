# T33: Posts for Facebook and WhatsApp, in the staff app

## Why

Stage 1 of `docs/design/SOCIAL.md`. T32 made the posts on the server and the website's dashboard.
This task brings them to the staff app, so the person who planned a post is reminded on their
phone when it is due, opens it, and taps **Post to WhatsApp** or **Post to Facebook**.

The owner said "Start" after T32 went live (2026-12-18).

## In the app

**You → Staff → Social posts** shows for anyone who writes or approves posts: content editors,
the media team and the minister of a branch, national admins for the national church, and
superusers for every branch and the national church. A superuser switches between them.

- **Four lists**, as on the dashboard: Drafts, Waiting, Approved and Posted. Each row shows the
  stage (Draft, Sent back, Waiting for approval, Planned, Missed, Posted), where the post came
  from and when it goes out.
- **A post's page** shows where it stands, then the next step:
  - a draft: **Send to the minister**, or **Approve** for the minister's own post;
  - waiting: **Approve** or **Send back** with a note, for the minister; otherwise "Waiting for
    the minister to approve it.";
  - approved: **Post to WhatsApp** and **Post to Facebook**, and **Where it went**, to mark it as
    posted on each. Unmarking asks a second time.
- **The words** for each platform, with **Copy**, and **the picture**, with **Choose** or **Take**
  to use another and **Go back to the item's own picture**.
- **Change the post** (the pencil): the name, the words for WhatsApp and for Facebook, a link, and
  the day and time it goes out, in Zambia's time. The form says when a change will send an
  approved post back to the minister.
- **Delete** asks a second time. A post that has gone out can't be changed or deleted.

## Post to WhatsApp and Post to Facebook

- **WhatsApp**: the app saves the picture on the phone and opens Android's share menu with the
  picture and the words together. The person chooses WhatsApp (or WhatsApp Business), then the
  channel or group.
- **Facebook**: Facebook doesn't accept words from other apps, so the app copies the words first,
  opens Facebook with the picture, and says "The words are copied. Paste them in Facebook." If
  Facebook isn't installed, the share menu opens instead.
- Without a picture, only the words are shared. If the picture can't be fetched (offline), the
  words go alone and the app says so.
- After sharing, the app asks them to mark where it went. The app can't see whether the post was
  sent, so marking stays a deliberate tap.

Android's share menu only takes a picture and words together in one message with both in it.
React Native's `Share` and `expo-sharing` each send only one of the two, so the app has a small
module of its own, `mobile/modules/post-share`. It lends the one saved picture to the chosen app
through its own file provider, and only pictures the app saved in its `post-share` folder can be
shared.

## Reminders

When someone plans a post (or moves it), the phone schedules a notification at that time:
"Time to post: Church bazaar. Open it and tap Post to WhatsApp or Post to Facebook." If the post
isn't approved yet, it says so instead. Tapping it opens the post.

- Only the person who planned it is reminded, on the phones they are signed in on.
- The phone checks each time the app opens, so posts planned or moved on the website are reminded
  too, and posts that went out or were deleted lose their reminder.
- The app asks to allow notifications when someone saves a planned time, not before.
- Signing out of staff takes the post reminders off the phone.
- Android shows them in their own notification category, "Posts to send", which people can turn
  off on its own.

## Following a branch

The Today page now ends with **Follow** and the branch's name, with its WhatsApp channel, Facebook
page and YouTube channel, from the links the branch saved on the dashboard (T32). Each opens in its
own app when the phone has it. A branch with none shows nothing. Only https addresses on the site
each label names are shown.

## For developers

- Server:
  - `/api/app/staff/me/` gains `post_branches`: `[{slug, name, may_approve}]`, with `national`
    first for those who look after the national church.
  - Each post gains `planned_by_me`.
  - `GET /api/staff/<scope>/posts/reminders/` lists this person's planned posts that are still to
    go out (at most 50), for the phone's reminders.
  - `/api/app/home/` gains `links: {facebook, whatsapp, youtube}`.
  - The app uses the dashboard's own post addresses with its app token, so the same rules,
    approval and change history apply.
- App:
  - `src/lib/socialPosts.js` is the plain logic (tests in `tests/socialPosts.test.mjs`): the
    addresses, Zambia times worked out by hand, the form's checks (the server's), the words to
    share, and the reminder plan and reconciling.
  - `src/platform/postShare.ts` does the sharing; `postShare.web.ts` copies the words for the web
    preview.
  - Screens: `src/app/staff/posts.tsx`, `post.tsx` and `post-edit.tsx`.
  - `src/platform/reminders.ts` gains `syncPostReminders`, `onPostReminderOpened` and
    `cancelPostReminders`. Post reminders have ids `upcz-post-<scope>-<id>`, so event reminders
    are never touched.
  - Every text box now has its label as its accessible name (`src/ui/Field.tsx`).

## What the owner checks

On a phone with the new app, signed in as staff with a branch that has an approved post:

1. Open the post and tap **Post to WhatsApp**. The share menu should offer WhatsApp. Choose it and
   a chat or channel: the picture and the words should arrive together.
2. Tap **Post to Facebook**. Facebook should open with the picture. Paste: the words should
   appear.
3. Plan a post a few minutes ahead and close the app. The reminder should arrive at that time,
   and tapping it should open the post.
