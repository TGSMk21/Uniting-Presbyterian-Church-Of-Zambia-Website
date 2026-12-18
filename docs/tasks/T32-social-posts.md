# T32: Posts for Facebook and WhatsApp, on the server and the dashboard

## Why

Stage 1 of `docs/design/SOCIAL.md` (approved by the owner on 2026-12-17): ready-made posts for
each branch's Facebook page and WhatsApp channel, approved by the minister, planned on a calendar
and posted by hand. This task is the server and the website's dashboard. T33 brings the same posts
to the staff app, with **Post to WhatsApp** and **Post to Facebook** buttons.

The owner said "Start T32" (2026-12-18). It needs nothing from the owner.

## Drafts made by themselves

When a branch publishes something, a draft post is made for it, with words written for each
platform: a fuller one for Facebook, and a shorter one for WhatsApp with the title in `*bold*`.
The link goes to the item on the website.

| Published | The draft | Its link |
| --- | --- | --- |
| A notice | The title and the notice | The branch's home page, at its notices |
| An event | The title, "Saturday 19 December, 14:00 to 16:30", the place, the details, "All are welcome." | Projects and events |
| A sermon (added by hand or by the YouTube sync) | "New sermon by Rev. ...: title", the verse | The sermon's page |
| A daily message, once published | The verse, the start of the message, the minister's name | The branch's home page |
| Going live (T31) | "We are live now: title" | The YouTube broadcast |

- Only one draft per item, however often it is saved.
- A sermon only gets a draft while it is news: preached in the last 7 days, not hidden, and not
  still live. A live service gets its sermon draft once it has finished. Old videos the YouTube
  sync brings in get none.
- Deleting the notice, event or message deletes its draft if it hasn't been approved. An approved
  or posted one stays as the record.
- Making a draft never stops the item being published. A problem is logged and passed over.

**The picture** is a picture added to the post, else the item's own (an event's first photo, or
a sermon's or live service's YouTube thumbnail), else the branch's banner. Staff can add another
picture, go back to the item's own, and download it to post by hand.

## Approval

| Role | Write and edit | Approve | Plan and mark where it went |
| --- | --- | --- | --- |
| Content editor | Yes | No | Yes |
| Media team (elders with **May go live**, T31) | Yes | No | Yes |
| Minister (Branch Admin) | Yes | Their branch | Yes |
| National admin (superuser) | Yes | Any branch and national | Yes |
| National staff (Super Admin role) | National posts | No | National posts |
| Finance admin, elder | No | No | No |

1. **Drafts.** Anyone who writes can change the name, the words for each platform, the link, the
   picture and the day and time. They can also write a post from nothing.
2. **Send to the minister.** The post waits for the branch's minister. A minister's own post needs
   no second approval: their button says **Approve**.
3. **Approve, or send back with a note.** A sent-back post goes back to the drafts with the note
   shown at the top.
4. **A change after approval** to the words, link or picture sends it back to the minister, unless
   the minister made it. Changing only the day and time doesn't.
5. **Mark where it went:** WhatsApp, Facebook or both. Only an approved post can be marked. Once it
   has gone out it can't be changed or deleted.

Every step is in the change history with who did it (Social: added, changed, sent for approval,
approved, sent back, posted on WhatsApp, and so on). A post only belongs to its own branch.

## On the dashboard

**Social posts**, in the menu for whoever looks after a branch's posts:

- **Four lists:** Drafts, Waiting for approval, Approved, Posted, each with how many. A line above
  says how many are waiting, sent back and missed.
- **A post:** where it stands (Draft, Sent back, Waiting for approval, Approved, Planned, Posted,
  Missed), the next step's buttons, the words for Facebook and WhatsApp each with a copy button,
  the picture with **Download the picture**, and the form to change it.
- **Missed:** an approved post whose planned day has passed without being marked.
- **Calendar:** a month of planned posts with the branch's events in grey, so posts and events
  don't all land on one day. On a phone the days show dots with a list underneath.
- **A superuser** first chooses the national church or a branch.

## Facebook, WhatsApp and YouTube links

- **Branches:** Content, **Details and YouTube** has a new **Facebook and WhatsApp** part. Only a
  real Facebook page address, or a WhatsApp channel link or group invite link, is kept.
- **The national church:** Pages, national **Contact**, has a new **Facebook, WhatsApp and YouTube**
  part.
- **On the website:** the footer's links now go to these. Any that aren't set are left out
  (before, Facebook and YouTube went nowhere). The branch's YouTube link comes from its channel
  for the sync. Branch About pages and the national Contact page have a **Follow us** card. The
  footer's dead Terms link is gone and Privacy goes to the privacy page.

## For developers

- Server: `content/social_posts.py` (who may, the words, the picture, the drafts),
  `content/social_views.py` (`/api/staff/<branch or national>/posts/`, with `submit`, `approve`,
  `send-back`, `posted`, `picture`, `picture-file`, `calendar` and `summary`),
  `core/social_links.py` (the link checks). `/api/auth/me/` gives `posts`: whose posts the person
  looks after.
- `SITE_URL` (default: the first `FRONTEND_URL`) is the website address used in the drafts' links.
  Render's `FRONTEND_URL` is already the website, so nothing needs setting.
- Website: `app/dashboard/(staff)/social/`, `app/dashboard/social-actions.js`,
  `Utilities/socialPosts.mjs`, `Utilities/socialLinks.mjs`.
- Migrations: `core.0014_branch_social_links`, `content.0012_social_posts`. Render runs them on
  deploy.
