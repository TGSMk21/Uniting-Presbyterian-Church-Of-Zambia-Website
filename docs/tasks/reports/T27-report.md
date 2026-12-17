# T27 report: staff sign-in in the app

## Result

Staff can sign in to the UPCZ app through the church's website, see who they are signed in as
on You, open the dashboard, and sign out. The website's new Phones page lists every phone they
are signed in on and signs any of them out at once.

## End-to-end test

Run locally against the real API (Postgres), the real website build and the app's real sign-in
code, on a phone-sized browser. 38 checks, all passing:

- Signed out, the app's link asks for sign-in first, then comes back to the app's request.
  Checked with a content editor (no two-step code) and with a superuser using a two-step code.
- The website names the person and their role and branch before they continue.
- The pass goes back to the app's own address with the app's state. The app swaps it for a
  session and keeps nothing on the phone except the refresh secret.
- The session reaches the person's own branch's notices, and is refused for another branch.
- The same pass a second time is refused. A copied pass without the app's secret is refused.
- The Phones page lists the phone. Signing it out there signs the app out at once, and the app
  forgets the session.
- Signing out in the app ends the session on the server and removes it from the Phones page.
- A broken link says so plainly.
- In the app (web build, light and dark): You offers "Sign in as staff"; tapping it opens the
  website's app sign-in page with the fingerprint of the secret the app kept; signed in, You
  shows the Staff section; "Sign out of staff" returns it to "Sign in as staff".

## Bug the test found

Continuing on the website deleted the sign-in cookie. That made the page render again without
the app's request, which removed the pass from the screen before the app opened. The person
would have seen "This sign-in link isn't complete" instead of going back to the app. Now
signing in puts the request back in the page's address and clears the cookie at that point, so
continuing changes no cookies. A test keeps it that way (`presbyterian-web/tests/appLink.test.mjs`).

## Other checks

| Check | Result |
| --- | --- |
| API tests | 1078 pass, including 24 new for passes, sessions, refresh, reuse, ending and CORS |
| Migrations check | Clean |
| Website tests | 361 pass; lint clean; production build includes both new pages |
| App tests | 159 pass, including 15 new for staff sign-in; typecheck and lint clean; `expo prebuild` writes the Android project |
| Android, run 49948887847 | APK upcz-app-58 built; the emulator device test passed every step and the reopen, with no crash, including You with the new secure storage |

## Still to know

- The device test on the emulator walks the member side of the app. It doesn't sign in as
  staff, because that needs the live website and a staff account. The owner checks staff
  sign-in on their phone with the new APK, once this work is on the live website and API.
- Staff sign-in needs this work on master (API on Render, website on Vercel). Until it is
  pushed there, the app's "Sign in as staff" opens a website page that doesn't exist yet.
- Any Android app can claim the `upcz://` address. That is why the pass only works with the
  secret the app kept, and why the website asks the person to confirm. Android App Links
  (verified https addresses) would close this fully, and can be added later.
