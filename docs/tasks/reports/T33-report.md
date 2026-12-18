# T33 report: Posts for Facebook and WhatsApp, in the staff app

## Result

The staff app has **Social posts** under You → Staff for everyone who writes or approves posts.
It has the same four lists as the dashboard, each post's next step (send to the minister, approve
or send back with a note), changing a post and planning its day and time, the picture, and
marking where it went. An approved post has **Post to WhatsApp**, which opens Android's share
menu with the picture and the words together, and **Post to Facebook**, which copies the words,
opens Facebook with the picture and says "The words are copied. Paste them in Facebook." The
phone reminds whoever planned a post when it is due, and tapping the reminder opens the post.
Members see their branch's WhatsApp channel, Facebook page and YouTube channel at the end of the
Today page.

The owner's check on a phone is still to do: see "For the owner" below.

## End-to-end test (the app's web build and the real API, on Postgres)

The app's web build against the API with a fresh Postgres database, signed in through the app's
own sign-in as a content editor, the minister, a treasurer and a superuser. The browser's share and
clipboard stand in for Android's share menu, which only a phone shows. 47 checks, all passing:

- **Members.** Today ends with "Follow Alpha" and its WhatsApp channel, Facebook page and YouTube
  channel, each a named link. A branch with no links shows no card.
- **Roles.** The treasurer has no Social posts, and the address says who posts are for. The app
  knows the editor writes Alpha's posts and doesn't approve them. A superuser's places are the
  national church and every branch, and they switch between them.
- **Posting.** The posts open on Drafts, empty, saying why. Approved lists the planned bazaar and
  the missed concert. The bazaar shows "Planned" and its time in Zambia's time, its picture, and
  both buttons.
  - **Post to WhatsApp** shares exactly the WhatsApp words and the link, then asks them to mark it.
  - **Post to Facebook** puts exactly the Facebook words and the link on the clipboard and says
    "The words are copied. Paste them in Facebook."
  - Marking WhatsApp records it on the server, with "By Peter Mwale". **Post to Facebook**
    becomes the main button. The post can no longer be changed. Unmarking asks a second time and
    changes nothing until then.
- **Reminders.** The server's reminder list for the editor has the bazaar they planned, marked
  `planned_by_me`. Once it has gone out, it is no longer listed.
- **Writing.** An empty post is stopped with plain reasons. So are a link that isn't a whole
  address and a time that has passed. The form says when it goes out, in Zambia's time, and that
  the phone reminds them. Saved, it opens as a draft planned for 09:00 Zambia time. A chosen
  picture is added ("A picture added here.").
- **Approval.** Sent, it waits, and the editor has no Approve. The minister sends it back with a
  note, which the editor sees and the server keeps. The editor changes it and sends it again. The
  minister approves it: "Planned", "Approved by Mary Banda" (in dark mode). The form warns that
  changing an approved post sends it back, and it does.
- **Layout and words.** No sideways scrolling at 360 and 412 pixels wide. No dashes or
  exclamation marks in the new words.

Screenshots were checked by eye in light and dark.

## What the test found and fixed

- The text boxes had no accessible name, so a screen reader announced the send-back box without
  saying what it was for. Every text box in the app now takes its label as its name.
- After WhatsApp was marked, **Post to WhatsApp** was still the main button. The main button is
  now the first place the post still has to go.
- The day it goes out was cut off ("Sun 20 D...") next to the time. The day and the time are now
  one above the other.
- The test's own data at first lacked two-step sign-in for the minister and treasurer, whose roles
  need it. The app then correctly showed them as signed out.

## Other checks

- Server: 1194 tests pass, including new ones for `post_branches`, `planned_by_me`, the reminders
  list (only the planner's posts still to go out), posting with app sign-ins, and the home links.
  The access test now covers the reminders address.
- App: 231 tests pass, 15 of them new (`tests/socialPosts.test.mjs` and the follow links), plus
  the type check and lint.
- Android build: the app's own share module (`mobile/modules/post-share`) is built by the Android
  CI and the APK is walked through on an emulator. Sharing itself needs WhatsApp and Facebook,
  which only a real phone has.

## For the owner

Install the APK from this push's Android build (or the next Play release). Sign in as staff on a
branch with an approved post, then:

1. Tap **Post to WhatsApp**, choose WhatsApp and a chat or channel. The picture and the words
   should arrive together.
2. Tap **Post to Facebook**. Facebook should open with the picture. Paste: the words should
   appear.
3. Plan a post a few minutes ahead and close the app. The reminder should arrive then, and
   tapping it should open the post.

Please say what happens at each step. If Facebook opens without the picture, or WhatsApp gets only
one of the two, that is what this check is for.
