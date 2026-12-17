# T27: staff sign-in in the app

## Why

The owner asked for the admin side of the mobile app, in the same app, with staff signing in
(2026-12-17). Its first jobs are notices and events, sermons and messages, and going live for
ministers and their media team (`docs/design/STAFF-APP.md`, approved by the owner). Every one of
those needs a safe way for staff to sign in on the phone first. That is this task.

## The rule kept

Staff passwords and two-step codes are only ever typed on the church's website, never in the
app. The app never sees them.

## How it works

1. **You** in the app has a new row, "Sign in as staff". It makes a secret that stays on the
   phone and opens the website with a fingerprint of that secret (PKCE).
2. The person signs in on the website as usual, two-step code included. The website keeps the
   app's request while they do (cookie `upcz_app_link`, 10 minutes) and then brings them back
   to it.
3. The website shows who will be signed in and asks them to continue only if they started this
   from the UPCZ app on this phone.
4. On continue, the website's server asks the API for a one-time pass (60 seconds, bound to the
   fingerprint) and sends the phone back to the app at `upcz://staff-sign-in`.
5. The app swaps the pass, with its secret, for its own session. A pass works once, and only
   with the secret the app kept, so a copied link is useless.
6. The app keeps only a refresh secret, in the phone's secure storage. Each refresh gives a new
   one; if an old one is ever used again, the session ends at once. Short access tokens (15
   minutes) carry the session, and every request checks the session is still live.
7. A phone session lasts 30 days from its last use. It ends when the person signs out in the
   app, signs the phone out on the website's new **Phones** page, changes their password or
   two-step setting, or when their role, branch or access changes.

## What changed

- **API** (`backend/church_erp/accounts/app_sessions.py`, models `AppPass` and `AppSession`,
  migration `0005_app_sessions`): the pass endpoint for the website's server, the app's
  session, refresh, sign-out and "who am I" endpoints, and the website's list and end endpoints
  for phones. Only hashes of passes and refresh secrets are stored.
- **Website**: the app sign-in page (`/dashboard/app-link`), the Phones page
  (`/dashboard/phones`) with a sidebar link, and sign-in returning to the app's request.
- **App**: staff sign-in (`src/lib/staff.js`, `src/state/staff.tsx`,
  `src/platform/staffAuth.ts`), secure storage (expo-secure-store), the return link handled
  even when the phone closed the app meanwhile (`src/app/+native-intent.tsx`), and the Staff
  section on You: name, role and branch, "Open the dashboard", and "Sign out of staff". Deleting
  your information from the phone also signs out of staff.

The Staff section says that notices, events, sermons and messages come to the app next (T28,
T29). Until then staff use the website's dashboard.

## Settings

The app opens the website at `EXPO_PUBLIC_SITE_URL`. CI takes it from the repository variable
`UPCZ_SITE_URL`; without it, the app uses the current Vercel address.
