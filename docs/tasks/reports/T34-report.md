# T34 report: Facebook posts itself

## Result

A branch's minister, or a national admin for any branch and for the national church, can connect
the branch's Facebook page from **Social posts** on the dashboard. They sign in with Facebook,
choose the page if they manage more than one, and the card says which page is connected and by
whom. From then on, every approved post with a planned time is handed to Facebook with that time,
and Facebook posts it by itself. Nobody has to share it on Facebook from the phone.

When Facebook refuses a post, or the page is disconnected, the post goes back to "share on
Facebook from the phone", the planner and the person who connected the page are told, and the
post shows why. A change to the Facebook words, the link or the time takes the post back from
Facebook and hands it over again once it is approved. A change to the WhatsApp words alone does
not. Once Facebook has posted it, the post shows "See it on Facebook".

The website has the privacy section and the data deletion page that Meta asks for, and the server
answers Meta's deletion and disconnect calls. The staff app shows the same: "Facebook posts it by
itself", the link once it is posted, or the problem when it has to be shared by hand.

**It is not on yet.** It switches on once Meta approves the church's Facebook app and its keys
are in Render. Until then the card says "Connecting isn't set up yet", and everything works as
it did after T33. The owner's steps are in [T34-facebook-posting.md](../T34-facebook-posting.md)
under "For the owner".

## End-to-end test (the real API on Postgres, a stand-in for Facebook)

Meta's servers can't be reached from the test machine, so a small stand-in answered the same
Graph API calls the server makes, and logged each one. The website and the app's web build ran
against the real API with a fresh database.

**Website, 30 checks, all passing:**

- **Connecting.** The minister sees the card with a way to connect; the content editor sees the
  card but can't connect. Signing in with two pages leads to the choice of page; the choice is
  kept in a short-lived cookie the browser's scripts can't read. The card then names the page and who connected it.
- **Posting.** An approved, planned post is handed to Facebook with its time. The post says
  Facebook posts it by itself, and the button to mark Facebook by hand is gone. The editor
  changing the Facebook words takes it back from Facebook, and approving hands it over again.
- **Refused.** A post Facebook refuses goes back to sharing by hand. The minister is told, the
  post says why, and the editor sees "1 to share on Facebook from the phone" in the summary.
- **Posted.** The regular check finds the post published and shows "See it on Facebook" with its
  link.
- **Disconnecting.** Disconnecting says so on the card. Connecting again with a single page
  skips the choice. (Giving waiting posts back to the phone on disconnecting is covered by the
  server tests.)
- **Meta's pages.** A deletion call with a bad signature is refused; a good one removes the page
  and gives a code. The status page shows that code, and an unknown code says so. The privacy
  page has the Facebook section. No page token appears in any page's HTML.
- **Layout.** No sideways scrolling at phone width.

**App, 10 checks, all passing:** a scheduled post shows "Facebook posts it by itself" and no
**Post to Facebook** button; a published post shows **See it on Facebook** (checked in dark mode);
a refused post shows the problem and keeps **Post to Facebook**.

Screenshots were checked by eye.

## What the test found and fixed

- Content editors have no notification bell, so an editor who planned a refused post never heard
  about it. The summary now counts posts to share from the phone, each such post says why, and the
  person who connected the page is told as well.
- The branch picker pop-up covered the deletion code on the data deletion page. That page, and the
  privacy page, no longer show the picker.
- A minister's change to the WhatsApp words took the post back from Facebook for no reason. Only
  changes to the Facebook words, the link or the time do now.
- "Facebook posts it by itself" appeared twice on the same post, on the website and in the app.
  It now appears once.
- Locking a post while reading its branch failed on Postgres for national posts, which have no
  branch. The lock now covers the post alone.

## Other checks

- Server: 1263 tests pass, 69 of them new for Facebook (connecting, who may connect,
  disconnecting, handing over, changes, refusals, the regular check, and Meta's calls with good
  and bad signatures). The access test covers the six new staff addresses. No missing migrations.
- Website: 407 tests pass, 14 of them new, lint is clean, and the production build succeeds.
- App: 235 tests pass, 4 of them new, plus the type check and lint.

## Not checked against Meta's own pages

Meta's developer site can't be reached from here. The Graph API version (v26.0), the permission
names, the ten-minute to thirty-day scheduling window and the signed request format come from
memory and search results, and are listed in the task doc. The first real connection will show
whether any of them has changed; the version is a setting (`FACEBOOK_GRAPH_VERSION`), so a change
there needs no code.

## For the owner

1. Follow steps 1 to 8 in [T34-facebook-posting.md](../T34-facebook-posting.md): Business
   Verification, the Facebook app, its addresses, App Review, then `FACEBOOK_APP_ID` and
   `FACEBOOK_APP_SECRET` in Render.
2. Once that is done, connect one branch's page and plan a post 20 minutes ahead. Please say
   whether it appears on the page at that time, and whether the dashboard then shows "See it on
   Facebook".
