# T37 report: two-step login by email code, passkey or authenticator app

## Result

Staff can now finish signing in three ways: a **code by email** (the default), a **passkey**, or
the **authenticator app**. Recovery codes still work.

- **Code by email:** after the password, a 6-digit code is emailed straight away. It works once,
  for 10 minutes. Ministers, branch admins, finance admins and superusers with an email address
  have nothing to set up. Other staff can turn it on.
- **Passkeys:** added on the new two-step login page. Signing in is one button: "Use passkey".
- **Authenticator app:** works as before. People who already use it keep it first.

Sign-in starts with the way the person chose first. The others, and recovery codes, are under
**Use another way**. The two-step login page (`/dashboard/two-factor`) lets people:
- choose which way comes first;
- send a test code;
- add, name and remove passkeys;
- set up or remove the app;
- make new recovery codes.

Removing a way, turning email off and making new codes all ask for the password. A role that
needs two-step login can't remove its last way. The Django admin can email a code too.

**Money still needs the app.** Approving payouts, changing a branch wallet and the other giving
actions still ask for a fresh authenticator app code (T20, T21). Codes by email and passkeys only
sign people in, and the message says so.

**Nothing changes in production until email is set up.** Codes by email start once Render has
`RESEND_API_KEY` and `EMAIL_FROM`, which needs a verified domain in Resend (see "For the owner").
Until then, sign-in works as it does today, and passkeys can be added straight away.

## End-to-end test

Ran the real API on Postgres and the real website (`next build`, `next start`), with emails
written to files and Chromium's virtual passkey device. **49 checks, all passing.**

**Minister (email only):**
- After the password comes "Check your email", naming m•••@example.org (the address isn't shown
  in full), and the code has already been emailed. The email says the code works for 10 minutes
  and what to do if it wasn't them.
- A wrong code says to check the newest email. Asking for another code at once is refused kindly,
  only one email goes, and the code box stays.
- The right code signs in, and the overview says "On (code by email)".

**Her passkey:**
- On the two-step page, email is on and "stays on" for her role.
- Adding a passkey gives 10 recovery codes once. The passkey is listed by name, and only its
  public key is kept.
- She chooses the passkey to come first.
- Next sign-in starts with "Use your passkey", offers "Email me a code" and "Use a recovery code",
  and sends no email. The passkey signs in, and its last use is recorded.
- A phone without the passkey is told to try another way.
- "Email me a code" sends nothing until pressed, then the code arrives and signs in.
- A recovery code works once; a used one is refused, and another signs in.
- Removing the passkey refuses a wrong password; with the right one, the passkey and its recovery
  codes go, and email comes first again.

**Treasurer (already using the app):** the app still comes first, email is offered as another
way, no email is sent, and an app code signs in.

**Editor (doesn't need it):**
- No second step at first, and the overview offers "Turn on two-step login".
- Turning on codes by email keeps them signed in. At their next sign-in an emailed code is asked
  for.
- Turning it off asks for the password.

**Branch admin with no email address:**
- They are sent to the two-step page first, which says why. It fits 360 wide.
- A passkey sets two-step login up, and the dashboard opens.
- At the next sign-in the passkey is the only way, with recovery codes.

**Dark, 360 wide:** the email step and the two-step page fit with no sideways scroll.

Screenshots were checked by eye: the email step, the two-step page after adding a passkey (wide),
the set-up page and passkey step at 360 wide, and both pages in dark at 360 wide.

## What the test found and fixed

- When "Send a new code" was refused (asked too soon), the code box disappeared. It now stays.
- Typing the right code straight after a wrong one said "That code isn't right", because codes
  are held back for a moment after a mistake. It now says "Too many wrong codes. Wait a few
  seconds, then try again." This applies to app codes too.
- Layout: the passkey row had no inner spacing, the back link sat in the middle, and the name box
  kept the last name. All three are fixed.

## Other checks

- **Backend: 1,371 tests pass**, including 45 new ones:
  - codes by email: sending, the wait between codes, expiry, wrong codes, a send failure, and that
    the code is never logged;
  - turning codes by email on and off, choosing the first way, the app kept first;
  - passkeys: adding, signing in, replay, another site, someone else's passkey, removing, renaming;
  - recovery codes, the last-way rule, resets, the admin's "Email me a code", and money still
    needing the app.

  A software passkey signs real WebAuthn answers for these tests, and five more check the Resend
  email sender. `makemigrations --check` is clean.
- **Website: 418 tests pass** (7 new, for the sign-in helpers). eslint shows no errors.

## Not checked here

Real email through Resend, and passkeys on real phones. The owner's step 4 below covers email;
signing in with a passkey on one phone covers passkeys.

## For the owner

Follow "For the owner" in `docs/tasks/T37-two-step-choices.md`:

1. Verify a domain in Resend.
2. Add `RESEND_API_KEY` and `EMAIL_FROM` in Render.
3. Give every minister, branch admin and finance admin an email address.
4. Sign in once to see the code arrive.

Passkeys belong to the website's address: if it moves to a church domain, everyone adds their
passkeys again.
