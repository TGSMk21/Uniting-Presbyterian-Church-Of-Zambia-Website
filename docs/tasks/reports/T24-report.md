# T24 Report: Clear error messages

**Plan:** `docs/tasks/T24-clear-error-messages.md`. Why: Lipila's errors are too vague to act on, and the church's own system must never be like that.

## What changed

### Backend
- `church_erp/api/errors.py` (new), set as Django REST framework's error handler. It replaces the framework's and the sign-in library's own messages with plain ones:
  - 401: "Please sign in again."
  - 403: who to ask for access.
  - 404: this couldn't be found; reload and try again.
  - 405, 406, 415 and unreadable bodies: the page is out of date; reload it.
  - 429: "Too many tries in a short time. Wait 37 seconds, then try again."

  Messages our own code wrote are kept. A crash returns a message with a reference such as `E-7F3K2Q`, and the full details are logged under it. Unknown `/api/` addresses get plain JSON in place of an HTML page.
- Reworded the remaining technical messages:
  - "No such branch", "No such gift" and "No such message";
  - "A branch is required: ?branch=<slug>";
  - the hymn import's "Send a non-empty 'hymns' list";
  - the sermon lookup's "pass ?branch=<slug>";
  - "Please try again later" for too many gifts.
- `api/tests/test_errors.py` (new):
  - every built-in reply is rewritten;
  - our own messages are kept;
  - wait times, crash references and the logged details are checked;
  - a scan of every error message in the code fails on technical words or unfinished sentences.

### App (`mobile/`)
- The app tells server trouble apart from no internet. It says "Check your internet connection" only when the server gave no answer. When the server answers with an error it says "The church's server is having trouble ... Try again in a few minutes."
- Announcements uses the same note as the other screens. Before, it said "You're offline" even while it was only loading the saved copy.
- Giving:
  - A server crash while starting a gift no longer says "No money was taken", because Lipila may already have been asked. It now says the gift may not have started: approve the prompt if one arrives, otherwise try again, and tell the church office the reference if it keeps happening.
  - A refusal still says "No money was taken", once.
  - While waiting, a server fault no longer says "No internet right now".
- A crash screen in place of a blank screen. It says nothing saved on the phone is lost, has a Restart button, and says to tell the church office which page they were on. The app has no server logs, so it gives no reference.
- `tests/wording.test.mjs` scans every sentence in the app for technical words, and for "something went wrong" with no next step.

### Website (`presbyterian-web/`)
- `app/error.js` and `app/global-error.js` (new): the public site's crash pages, in place of Next's "Application error: a client-side exception has occurred". They offer Try again, the home page and the contact page, plus the reference Next logs on the server.
- The dashboard's crash page now gives that reference too.
- `Utilities/problems.mjs` (new): failures on the server's side add "If it keeps happening, tell the church office", with the API's reference when there is one. "Too many tries" uses the API's own wait message.
- Replaced the vague dashboard messages with the real cause and the next step:
  - "This can't be saved / done / changed / deleted" now says "This page is out of date, so nothing was saved. Reload it and try again." (or "deleted" or "changed").
  - "You can't do this here." and "You can't do that here." now say who to ask.
- The Giving pages no longer show "(error 500)".
- The not-found page's label "404" is now "Page not found".
- `tests/problems.test.mjs` (new): the helper, plus a scan of every dashboard and site message.

## Checks
- **Backend:** 1055 tests pass on SQLite and on Postgres. pyflakes is clean on the changed packages.
- **App:** 158 tests pass, eslint is clean and the build succeeds. The wording scan was checked by planting a vague message, and it failed as it should.
- **Website:** 354 tests pass, there are no lint errors and the build succeeds. The scan was checked the same way, with two planted messages.
- **Browser run: 21/21.** It used the built website and app against the local API, through a proxy that returns chosen failures on chosen addresses. It checked:
  - the public crash page (with a page that crashes on purpose, which was never committed); its reference matches the server's log;
  - the not-found page;
  - unknown API addresses;
  - a request without sign-in;
  - a dashboard save that crashes (reference shown), that is rate-limited (wait time shown) and that gets no answer;
  - the dashboard outage page, and recovering from it;
  - the app's server trouble against no internet;
  - starting a gift when the server crashes and when it is rate-limited;
  - the Give page when the server is down;
  - the app's crash screen.

  No screen showed a status code, an exception or a file name.

## Notes
- Sign-in still says "Too many attempts. Please wait 15 minutes" for a lockout, as before. That matches the lockout length, so it was left alone.
