# Social media

**Status:** approved by the owner on 2026-12-17.

The owner's answers (2026-12-17):

1. **Platforms:** Facebook and WhatsApp.
2. **Accounts:** each branch's own, as well as the national church's.
3. **Approval:** content editors and the media team write posts; the branch's minister (or a
   national admin) approves before a post goes out.
4. **Automatic posting:** directly with Meta, free to run, after the church is verified.

## What the platforms allow

Checked on 2026-12-17. These rules change, so each is checked again before its stage is built.

- **Facebook Pages:** a page post can be made, or scheduled, through Meta's Pages API. It needs
  the church's business verified by Meta with its official registration documents (Meta says
  up to 14 business days), and Meta's App Review of our app for the posting permission.
- **WhatsApp Channels, groups and status:** WhatsApp has no official way to post to these from
  another system. Services that do it unofficially risk WhatsApp banning the number, so we
  don't use them. WhatsApp posts are shared from the phone, by a person, in two taps.

That is why the work comes in stages: the first stage needs no one's approval and covers both
platforms from the first day.

## Stage 1: ready-made posts, shared from the phone

Free, and no outside approvals.

**Posts write themselves.** When the branch publishes a notice, an event, a sermon or the daily
message (and, after T31, starts a live stream), a draft post is made from it:

- the words, written for each platform: a fuller Facebook post, a shorter WhatsApp message;
- the picture: the item's photo, or the branch's banner;
- the link to the item on the church's website, so people land on the branch's page.

Staff can also start a post from nothing, and edit any draft.

**Approval.** A finished draft goes to the branch's minister. The minister approves it, or sends
it back with a note. National posts go to a national admin. A minister's own posts need no
second approval. Approved posts can't be edited without going back for approval.

**Planning.** Each approved post gets a day and time to go out. The posts calendar sits next to
the branch's events, so the Sunday notice, the youth event and the sermon don't all land on
one day.

**Posting, from the staff app.** When a post is due, the phone reminds the person who planned
it. They open it and tap **Post to WhatsApp** or **Post to Facebook**:

- **WhatsApp:** Android's share menu opens WhatsApp with the picture and the words together.
  They choose the channel, the group or their status, and send.
- **Facebook:** Facebook doesn't let other apps fill in the words of a post. The app copies the
  words first, opens Facebook with the picture, and says "The words are copied. Paste them in
  Facebook." (to be checked on a phone in the task).

They then mark where it went. The dashboard shows each post as planned, posted on WhatsApp,
posted on Facebook, or missed.

**On the website dashboard** there is a **Social** section with the same drafts, approvals and
calendar, with a copy button for the words and a download button for the picture, for staff
who post from a computer.

**Branch links.** Each branch records its Facebook page and its WhatsApp channel link. The
website's footer and branch pages link to them (today's footer Facebook link goes nowhere), and
the app shows them under the branch.

## Stage 2: posting to Facebook by itself

After Meta has verified the church and approved our app.

- On the dashboard, an admin of the branch's Facebook page connects it once, through Facebook's
  own sign-in. We keep the page's access key, encrypted, on the server only.
- An approved post planned for Facebook is handed to Facebook with its time, and Facebook
  publishes it then (Facebook's own scheduling, so posts go out on time even while our server
  sleeps on its free plan). The dashboard shows it as posted, with a link to it.
- If Facebook refuses a post, or the page is disconnected, the post goes back to "share from
  the phone" and the planner is told.
- WhatsApp stays as in Stage 1.

**The owner's steps, which take weeks, so they start during Stage 1:**

1. A Meta business portfolio in the church's legal name, for the Uniting Presbyterian Church in
   Zambia.
2. Meta Business Verification, as an institution (nonprofit), with the church's registration
   certificate. The name, address and phone on the form must match the document exactly.
3. The national Facebook page and each branch's page added to that portfolio.
4. Our Meta app is created in the portfolio, tested, and sent for App Review, asking only for
   what posting needs (listing the person's pages and posting to them). Meta needs our privacy
   policy and a way to delete a page's data, which the task adds.

## Stage 3, later: comments and numbers

One place to read and answer comments on the branches' Facebook posts, and simple numbers
(reach, reactions, shares) per post. This needs more of Meta's permissions and a second App
Review, so it is decided after Stage 2 is in use.

## Who can do what

| Role | Write and edit drafts | Approve | Plan and post | Connect a Facebook page |
| --- | --- | --- | --- | --- |
| Content editor (their branch) | Yes | No | Yes, once approved | No |
| Media team (their branch, after T30) | Yes | No | Yes, once approved | No |
| Minister (branch admin who is the branch's minister) | Yes | Their branch | Yes | Yes |
| National admin (superuser) | Yes | Any branch, and national posts | Yes | Yes |
| Finance admin, elder | No | No | No | No |

## Safeguards

- Nothing goes to Facebook by itself without a minister's approval, and an approved post that
  is changed needs approving again.
- Page access keys stay on the server, encrypted, never in the app, the website or logs.
  Disconnecting a page deletes its key at once.
- Every approval, post and disconnection is recorded with who did it.
- A post only ever goes to its own branch's page.

## Tasks

Numbering follows the staff app tasks (T27 to T31 in `docs/design/STAFF-APP.md`).

| Task | What | Needs from the owner |
| --- | --- | --- |
| T32 | Posts on the server and dashboard: drafts made from notices, events, sermons and daily messages; approval; the calendar; branch Facebook and WhatsApp links on the website. **Done**: `docs/tasks/T32-social-posts.md` | Nothing |
| T33 | Posts in the staff app: drafts, approval, reminders, Post to WhatsApp and Post to Facebook; branch links on the app's Today page. **Done**: `docs/tasks/T33-app-posts.md` | A check on the owner's phone that WhatsApp and Facebook receive the post |
| T34 | Facebook by itself: connect a page, hand approved posts to Facebook with their time, privacy and data deletion pages for Meta. **Built**: `docs/tasks/T34-facebook-posting.md`; it switches on once the Meta app is approved and its ID and secret are in Render | Meta Business Verification done; our app approved by Meta |
| T35 | Later: comments and numbers | A second App Review; decided after T34 |

**Order.** T32 and T33 can come after T28 and T29 (notices, events, sermons and messages in the
app), because their drafts are made from those. The owner can start Meta Business
Verification now, since it runs on Meta's time, not ours.

## Questions still open

1. Does every branch already have its own Facebook page and WhatsApp channel, or do some still
   need making?
2. Who holds the church's registration certificate, for Meta's verification?
