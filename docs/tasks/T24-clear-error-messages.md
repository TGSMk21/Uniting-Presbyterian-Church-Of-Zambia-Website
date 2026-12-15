# T24: Clear error messages

**Why:** Lipila's errors are vague: a refused payout gives a bare 401 with no reason, so nobody can tell what went wrong or what to ask support. The church's website, dashboard and app must never leave a person in that position.

## The standard

Every message a person sees when something goes wrong:

1. **Says what happened**, in plain words: "Your gift couldn't be started", not "Error 500".
2. **Says what is safe**, where it matters: "No money was taken." "Nothing was saved." "You haven't been signed out."
3. **Says what to do next**: wait and try again, check the internet connection, fix a field, or ask someone.
4. **Names who can help** when trying again won't fix it: the branch's administrator for access, the church office for anything else.
5. **Gives a reference** for faults on our side, such as "Reference: E-7F3K2Q". Support can find the full details in the server logs from it; the person never sees them.

It is short: one or two sentences. It never shows stack traces, status codes, exception names, field names, internal addresses or settings names. It follows the house style: plain English, sentence case, no exclamation marks, no em or en dashes.

## Scope

### Backend (reaches both the website and the app)
- One API error handler that replaces Django REST framework's built-in messages with plain ones:
  - 401: sign in again;
  - 403: who to ask for access;
  - 404: this no longer exists;
  - 405 and 415, and a body that can't be read: the page is out of date, reload it;
  - 429: wait N seconds, then try again.
- A crash in any API request gives a plain message with a reference. The full details are logged under that reference.
- The app's giving replies: replace "No such branch" and "No such gift" with messages that say what to do.

### Website
- Crash pages for the public site (`app/error.js`, `app/global-error.js`), in place of Next's "Application error" text. The dashboard's crash page shows a reference too.
- Replace the vague dashboard messages ("This can't be saved.", "This can't be done.", "This can't be changed.", "This can't be deleted.", "You can't do this here.") with the reason and the next step.
- Messages passed through from the API are checked against the standard, with a plain fallback for anything unexpected.

### App
- A crash screen in place of a blank screen: what happened, a Restart button, and a reference.
- The app reads the server's messages from either form it sends them in. It has its own plain messages for "too many tries", "the server is having trouble" (with a reference) and "not found", in place of "Something went wrong".

### Checks
- Tests that every built-in error reply is rewritten, and that a crash reply carries a reference and no technical detail.
- A test in each of the three code bases that scans the messages for banned words and forms. These include "Error:", "Exception", "undefined", "null", "http ", status codes, "Something went wrong" with no next step, and em or en dashes.
- The full suites on SQLite and Postgres, the website and app tests and builds. Plus a browser run that forces each kind of failure and reads what is shown.

## Done when

No path in the website, dashboard or app shows a message that breaks the standard. The checks pass, and the branch is merged into `claude/phase-5-dashboard-gxzpfx`.
