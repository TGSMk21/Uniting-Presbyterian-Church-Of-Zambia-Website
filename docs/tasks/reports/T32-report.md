# T32 report: Posts for Facebook and WhatsApp, on the server and the dashboard

## Result

Publishing a notice, event, sermon or daily message, or going live, now makes a draft post with
words for Facebook and for WhatsApp, a link to the item and a picture. On the dashboard's new
**Social posts**, writers edit and plan posts and send them to the minister. The minister approves
them or sends them back with a note, and staff mark where each went. A calendar shows planned
posts next to the branch's events. Branches record their Facebook page and WhatsApp channel, the
national contact page records the church's links, and the website's footer, About and Contact
pages now link to them. Before this, the footer's Facebook and YouTube links went nowhere.

Nothing is needed from the owner. T33 brings these posts to the staff app.

## End-to-end test (the real website and API, on Postgres)

The production build of the website against the API with a fresh Postgres database, signed in
as six people (editor, minister, media team, an elder, another branch's minister, and a
superuser), each with two-step sign-in. 53 checks, all passing:

- The editor's menu has **Social posts**. A notice added through the dashboard makes a draft under
  Drafts, "From a notice". The summary counts the missed post planted in the data.
- The draft has the Facebook words with the website link, and the WhatsApp words with `*Harvest
  Sunday*`. It says who wrote it. **Copy the words for WhatsApp** puts them on the clipboard and
  says "Copied".
- A time that has passed is refused, keeping what was typed. A real time is saved and shown.
- The editor has no **Approve**. Sent: waiting for approval. The minister sees it under Waiting for
  approval (1), and sends it back with a note. The editor sees "Sent back" and the note, changes
  it and sends it again. The minister approves: "Planned", "Approved by Mary Banda".
- The editor is warned that a change sends it back. A link that isn't a whole address is refused.
  Changing an approved post sends it back for approval.
- No picture: it says so. An added picture shows and loads from the API. Adding it sends the post
  back for approval. **Download the picture** saves `harvest-sunday.webp`, a real WebP file.
- Marked as posted on WhatsApp: it shows Posted, can't be changed or deleted, and is under Posted.
  The missed post shows Missed under Approved.
- The calendar shows the planned post and the branch's event.
- The minister's own draft says **Approve** and is approved at once. A post with no words is caught
  before sending.
- The media team has **Social posts** and can open them. An elder has no link and gets "not found".
  Another branch's minister can't open the list, the post or the picture, and lands on their own
  posts.
- Branch details refuse a Facebook link that isn't whole, then save real ones. The branch footer
  links to both, no footer link goes nowhere, and the About page has them under Follow us.
- The national contact page refuses a link that isn't Facebook, then saves real ones, and the
  national footer links to Facebook and YouTube.
- A superuser chooses the national church or a branch. The national posts open.
- The change history has the minister's "sent back" and "approved" and the editor's "posted on
  WhatsApp".
- At phone width (390 pixels) the post page and calendar fit, and the calendar lists the month's
  posts under the grid.

One setting differs from the live site: the local API is plain `http`, and the website only shows
`https` pictures (its security policy), so the test browser was told to ignore that policy. The
live site serves pictures over `https`.

## What the test found and fixed

- A draft's own link uses the site address, which is plain `http` on a computer used for testing,
  but the editor only took `https`. Such a draft couldn't be saved at all. Both the server and the
  website now take any whole `http` or `https` address.
- Tests of separate kinds shared the API's write limit when run in one go. Each now starts afresh.

## Other checks

- Server: 1190 tests pass, including 44 new ones for posts (drafts from each kind of item, one per
  item, pictures and their download, who may do what, approval, changes after approval, going out,
  the lists, calendar and summary, the menu, and the links). The access test covers every new
  address: another branch's staff and finance staff are refused all of them.
- `makemigrations --check` shows no changes, and the migrations run on Postgres.
- Website: 389 tests pass (17 new), lint has no errors, and the production build passes.
- No em or en dashes in the new code or words.

## For the owner

Nothing to do for T32. Once it is live, ministers can add their branch's Facebook page and
WhatsApp channel under **Content, Details and YouTube**, and a national admin can add the church's
own under **Pages, Contact**. SOCIAL.md's open questions still stand: which branches already have a
Facebook page and WhatsApp channel, and Meta Business Verification for stage 2 (T34).
