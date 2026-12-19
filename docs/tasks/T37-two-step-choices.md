# T37: two-step login by email code, passkey or authenticator app

Asked for by the owner on 19 December 2026: "change the 2FA from only using the authenticator app
to using either the authenticator app, passkeys or email otp, email otp should be the default".

## What staff see

After the password, the dashboard asks for one more thing. There are three ways, and each person
can have more than one:

| Way | What happens | Set up |
| --- | --- | --- |
| **Code by email** (the default) | A 6-digit code is emailed straight away. It works once, for 10 minutes. "Send a new code" can be used once a minute | Nothing to set up for roles that need two-step login, if the account has an email address |
| **Passkey** | "Use passkey": the phone or computer's fingerprint, face or screen lock, or a security key | Two-step login page, **Add a passkey** |
| **Authenticator app** | A 6-digit code from an app such as Google Authenticator | Two-step login page, **Set up the authenticator app** (the same as before) |

Sign-in starts with the way the person chose first (**Asked for first**, shown when they have more
than one). The others are under **Use another way**, with **Use a recovery code** when they have
recovery codes. Changing to email there doesn't send anything until they press **Email me a
code**.

**Who needs it.** As before: national admins (superusers), branch admins (ministers) and finance
admins. For them, codes by email are always on when the account has an email address, so there is
nothing to set up. Someone in one of these roles with no email address (or before the server can
send email) is sent to the two-step page to add a passkey or the app before carrying on.

Other staff (content editors, elders) don't need it, as before. They can turn on codes by email,
add a passkey or set up the app on the same page.

**People who already use the app** keep it first: nothing changes for them until they choose.

**Recovery codes** come with the first passkey or the app (ten, shown once), and can be made again
from the two-step page. With neither left, they go: codes by email cover a lost phone then.

**Wrong codes** count towards the same lockout as wrong passwords. Straight after a wrong code,
codes are held back for a moment, and the page says to wait a few seconds rather than that the
code is wrong.

### The two-step page (`/dashboard/two-factor`)

Reached from the overview ("Two-step login and passkeys", or "Turn on two-step login"). Sections:

- **Asked for first**: a choice between the ways that are on.
- **Code by email**: the address, **Send a test code**, and for roles that don't need two-step
  login, **Turn on** or **Turn off** (turning off asks for the password).
- **Passkeys**: each passkey's name, when it was added and last used, **Remove** (asks for the
  password), and **Add a passkey** with a name ("Android phone", "Windows computer" and so on are
  suggested).
- **Authenticator app**: **Set up** (at `/dashboard/two-factor/app`) or **Remove the app**
  (password).
- **Recovery codes**: how many are left, and **Make new recovery codes** (password).

A role that needs two-step login can't remove its last way.

### The Django admin

The admin's sign-in has **Email me a code**: enter the username and password and press it, then
enter the password again with the emailed code. App and recovery codes work as before. Passkeys
work on the dashboard only.

## Email

Email is new for the server. It goes through **Resend's HTTP API** (`church_erp/core/resend_email.py`),
the service the website's contact form already uses. Codes by email are offered only once Render
has both `RESEND_API_KEY` and `EMAIL_FROM`. Until then everything works as before: the app for
the roles that need it, nothing for the rest.

The email's subject starts with the code ("123456 is your UPCZ sign-in code"), so phones show it
in the notification. Its words never reach the logs.

## Passkeys

Made and checked with py_webauthn on the server and `@simplewebauthn/browser` on the website. Only
the public key is kept (`accounts.Passkey`); each challenge is kept for 5 minutes and works once
(`accounts.PasskeyChallenge`).

**Passkeys belong to the website's address.** The server takes it from `FRONTEND_URL`
(`WEBAUTHN_ORIGINS` and `WEBAUTHN_RP_ID` can say otherwise). If the website moves to another
address, such as a church domain, everyone adds their passkeys again there. Codes by email and the
app keep working.

## For the owner

1. **A domain for email.** Resend sends to anyone only from a domain you own and have verified
   (its free sandbox sends only to the Resend account's own address). In Resend, **Domains**,
   **Add domain**, and add the DNS records it shows where the domain is registered.
2. In **Render**, the `upcz-backend` service, **Environment**, add:
   - `RESEND_API_KEY`: the same key as `RESEND_API_KEY` in Vercel (or a new one from Resend,
     **API Keys**). It is a password: never in a chat or the repository.
   - `EMAIL_FROM`: for example `UPCZ <sign-in@your-domain>`, on the verified domain.
3. Make sure every minister, branch admin and finance admin has an email address on their staff
   page. Without one they need a passkey or the app.
4. Sign in once yourself to see the code arrive.

## Not checked here

Real email delivery through Resend, and passkeys on real phones (the tests use Chromium's virtual
authenticator and a software passkey that signs real WebAuthn answers).

## For developers

- `accounts/two_factor.py`: `methods(user)` (the ways that are on, the chosen one first),
  `email_on`, `send_email_code`, `verify_code(user, code, method)`, `new_recovery_codes`,
  `reset_two_factor` (now removes passkeys and email codes too).
- `accounts/passkeys.py`: `add_options`, `add`, `sign_in_options`, `check_sign_in`.
- Sign-in (website server only): `POST /api/auth/login/` now answers `{two_factor_required,
  challenge, methods, recovery_codes, email_hint}`; then `login/email-code/`, `login/verify/`
  `{challenge, code, method}` (method `"email"` for an emailed code), `login/passkey/options/`,
  `login/passkey/`. The challenge lasts 10 minutes.
- The person's settings: `GET|PATCH /api/auth/two-step/`, `two-step/email/`,
  `two-step/email/test/`, `two-step/app/remove/`, `two-step/passkeys/options/`,
  `two-step/passkeys/`, `two-step/passkeys/<id>/`, `two-step/recovery-codes/`.
- `User.two_step_method` (asked for first; `email` by default, `app` for people who had the app)
  and `User.email_codes` (turned on by roles that don't need it). Email codes use django-otp's
  `EmailDevice`.
- Website: `Utilities/twoStep.mjs`, `app/dashboard/two-step-actions.js`, the verify page,
  `components/DashboardComponents/two-step-settings.js`, `email-code-step.js`,
  `passkey-sign-in.js`.
