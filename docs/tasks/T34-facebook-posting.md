# T34: Facebook posting by itself

## Why

Stage 2 of `docs/design/SOCIAL.md`. Until now, every approved post went to Facebook by hand:
someone copied the words and posted from a phone or computer. With T34, a branch connects its
Facebook page once, and approved posts with a day and time go out by themselves, through
Facebook's own scheduling, so they go out on time even while our server sleeps.

The owner said "Start T34 Facebook posting" (2026-12-18). It stays switched off until the
church's Meta app is approved and its ID and secret are in Render (see "For the owner").

## Connecting a page

**Where:** Dashboard, **Social posts**, the **Facebook page** card under the posts, for each
branch and for the national church.

**Who:** the branch's minister, or a national admin (superuser) for any branch. Only a national
admin connects the national church's page. Content editors and the media team see whether it is
connected, with no buttons. Other branches' staff, elders and treasurers can't see it.

**How it works:**

1. **Connect Facebook** asks our server for Facebook's sign-in address. The server makes a
   single-use sign-in attempt for that person and page (15 minutes), keeping only a hash of it.
2. Facebook asks the person to sign in, choose which pages UPCZ may use, and allow three
   permissions: listing their pages, reading them, and posting to them (`pages_show_list`,
   `pages_read_engagement`, `pages_manage_posts`). Nothing else is asked for.
3. Facebook sends them back to the website, `/dashboard/facebook/connected`. The website passes
   Facebook's answer to our server, as the person signed in. The server swaps it for a lasting
   permission, checks every permission was given, and lists the pages the person may post to.
4. With **one page**, it is connected. With **several**, the person chooses on
   `/dashboard/facebook/choose`. The key for this step travels in an httpOnly cookie, never in an
   address, and works once.
5. The server keeps only the page's own permission, **encrypted** (as for YouTube, with a key made
   from `DJANGO_SECRET_KEY`). The person's own permission is forgotten once the page is chosen.
6. Approved posts already planned are handed to the page at once (below).

**Refused, with plain words on the card:** permission declined, a permission switched off, an
account that can't post to any page, a page already connected to another branch, an expired or
already used sign-in, someone else's sign-in, Facebook not answering, and "not set up yet" until
the Meta app exists. Addresses carry only a short code, never words.

**Disconnect** asks once, takes back the posts planned on the page, then forgets it. If Facebook
doesn't answer, nothing is disconnected, so no planned post is left behind on Facebook.
Connecting and disconnecting are in the change history as "Facebook page".

## Posting

An approved post with Facebook words and a day and time is handed to the page:

| Planned for | What happens |
| --- | --- |
| Within the next 12 minutes (or up to 15 minutes ago) | Posted at once (Facebook schedules at least 10 minutes ahead) |
| 12 minutes to 28 days ahead | Handed to Facebook with its time; Facebook posts it then |
| More than 28 days ahead | Waits; the regular check hands it over when it comes within 28 days |
| Already passed | Nothing: a person decides (the post shows as Missed, as before) |

The post's page says "Facebook posts it by itself on Sunday 20 December, 09:00. Nothing to do on
Facebook." **Post to Facebook** and marking Facebook by hand go away, on the dashboard and in the
app. WhatsApp is unchanged. The phone's reminder then says to post to WhatsApp only, and a post
with no WhatsApp words has no reminder.

**Changes take it back first.** Changing the Facebook words, the link, the picture or the time,
sending it back, or deleting it removes the post from Facebook before the change is saved, then
hands the new version over if it is still approved. A writer's change sends it back to the
minister, as before. If Facebook doesn't answer, the change is refused ("Nothing was changed.
Please try again in a few minutes."), so the old version can never go out by mistake. A change
to the WhatsApp words alone, by the minister, leaves Facebook alone.

**The regular check.** The existing call cron-job.org makes every 10 minutes
(`POST /api/tasks/sync-youtube/`) now also:

- marks posts Facebook has published, with the link and "By Facebook, by itself";
- gives a post back to the phone if Facebook hasn't posted it 2 hours after its time;
- hands over posts that were waiting (too far ahead, or Facebook didn't answer earlier).

**When it goes wrong:**

| What | What happens |
| --- | --- |
| Facebook refuses the post | It goes back to sharing from the phone. The post says "Facebook didn't take this post. Please share it from the phone instead.", Post to Facebook comes back, and the planner and whoever connected the page are told under the bell. A change hands it over again. |
| Facebook no longer accepts the permission (removed, expired, password changed) | The page shows "needs connecting again" and whoever connected it is told. Posts go back to the phone. |
| Facebook is busy or doesn't answer | The post says so; the regular check tries again. |

The Social posts page counts posts to share on Facebook from the phone, and each one's row says
so, because content editors don't have the bell.

## Meta's pages

- **Privacy** (`/privacy`): a new section, "Connecting a branch's Facebook page": what UPCZ
  receives, what it is used for, that it is encrypted and never shared, sold or used for
  advertising, and how to remove it.
- **Data deletion** (`/facebook-data-deletion`): what UPCZ keeps and the three ways to remove it.
  With `?code=`, it shows what was done for that request.
- **Deauthorize callback** (`POST /api/facebook/deauthorize/`): when someone removes UPCZ from
  their Facebook account, the pages they connected are removed (posts planned there are taken
  back where Facebook still allows it).
- **Data deletion callback** (`POST /api/facebook/data-deletion/`): the same, and it answers Meta
  with the status page's address and a confirmation code, as Meta asks. Only a hash of the
  person's Facebook ID is kept with the code.
- Both callbacks check Meta's signature with the app secret and refuse anything else.

The site's "Which branch are you from?" question no longer shows on the privacy and data deletion
pages, where it covered the confirmation code.

## For the owner

Meta's steps take weeks, mostly waiting for Meta. Nothing goes to Facebook until the last step.

1. **Business portfolio.** At business.facebook.com, a portfolio in the church's legal name, for
   the Uniting Presbyterian Church in Zambia.
2. **Business Verification.** In the portfolio's Security Centre, verify the church as an
   organisation (nonprofit), with its registration certificate. The name, address and phone on
   the form must match the certificate exactly.
3. **Pages.** Add the national Facebook page and each branch's page to the portfolio.
4. **The Meta app.** At developers.facebook.com, create an app of the Business type, owned by the
   portfolio, and add **Facebook Login for Business** (or Facebook Login).
5. **Its settings:**
   - Valid OAuth redirect URI:
     `https://uniting-presbyterian-church-of-zamb-navy.vercel.app/dashboard/facebook/connected`
     (and the church's own domain too, once it has one).
   - Deauthorize callback URL: `https://upcz-backend.onrender.com/api/facebook/deauthorize/`
   - Data deletion request URL: `https://upcz-backend.onrender.com/api/facebook/data-deletion/`
   - Privacy policy URL: `https://uniting-presbyterian-church-of-zamb-navy.vercel.app/privacy`
   - App icon and category, as Meta asks.
6. **Render.** In the `upcz-backend` service's Environment, add these yourself (never in chat,
   email or the repository):
   - `FACEBOOK_APP_ID` = the App ID
   - `FACEBOOK_APP_SECRET` = the App secret
   - Optional: `FACEBOOK_CONNECT_RETURN_URL`, only if the website moves to another address.
7. **Try it** while the app is in development mode: you (as an admin of the app and of a page)
   connect a test page and approve a post planned an hour ahead. Check it appears on Facebook at
   its time.
8. **App Review.** Ask for `pages_show_list`, `pages_read_engagement` and `pages_manage_posts`,
   with a short screen recording of connecting a page and a post going out, and the notes Meta
   asks for (what each permission is for, from "How it works" above). Then switch the app to
   Live.

Once the app is Live, each branch's minister connects their page from Social posts.

**Not checked against Meta's own pages.** Meta's developer site couldn't be reached from where
this was built, so some details come from Meta's published behaviour as known: the exact
addresses for posting a photo with a time, and the answer to removing a planned post. The first
real test (step 7) confirms them; if Facebook refuses, the post says so and nothing is lost.

## For developers

- **Server:** `backend/church_erp/content/facebook_pages.py` (connecting, posting, the check,
  Meta's callbacks), `facebook_views.py` (addresses), hooks in `social_views.py`. Models
  `FacebookPage`, `FacebookConnectAttempt`, `FacebookDeletion`, and the Facebook fields on
  `SocialPost` (migration `content/0013`). Notifications of kind "social" (`workspace/0009`).
- **Settings:** `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, `FACEBOOK_GRAPH_VERSION` (default
  `v26.0`), `FACEBOOK_CONNECT_RETURN_URL`.
- **Never logged or sent out:** the app secret, page and person tokens, Facebook's error words.
  Every Graph call sends the token in a header with `appsecret_proof`.
- **Website:** `Utilities/facebookConnect.mjs`, `app/dashboard/facebook-actions.js`,
  `app/dashboard/facebook/connected/route.js`, `app/dashboard/(staff)/facebook/choose/`,
  `components/DashboardComponents/facebook-card.js`,
  `app/(national)/facebook-data-deletion/page.js`.
- **App:** `facebookHandles` and `facebookNote` in `mobile/src/lib/socialPosts.js`; the post
  screen `mobile/src/app/staff/post.tsx`.

## Tests

- `backend/church_erp/content/tests/test_facebook_pages.py`: 69 tests with a fake Graph API
  (connecting with one or several pages, every refusal, who may connect, handing over, taking
  back on every kind of change, Facebook not answering, refusals and lost permissions, the
  regular check, Meta's callbacks with good and bad signatures).
- `presbyterian-web/tests/facebookConnect.test.mjs`: the return page, problem codes, the sign-in
  address check, the cookie, the post's Facebook line, the list rows.
- `mobile/tests/socialPosts.test.mjs`: the post screen's Facebook note and reminders.
- End to end: `docs/tasks/reports/T34-report.md`.
