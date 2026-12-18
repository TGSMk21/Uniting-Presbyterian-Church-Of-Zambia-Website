# T35 report: push notifications

## Result

Members can now be told on their phone when their branch is live, and when it sends a notice.
Today asks once, "Know when Alpha is live", with **Turn on** and **Not now**. You has a group,
**From your branch**, with two switches: "When a service is live" and "New notices". The phone
sends the church's server only its notification address, the branch and those two choices. With
both off, or after **Delete my information**, the server forgets the phone.

- **Live services:** a message goes as soon as a branch goes live, at any hour. It is never sent
  for an unlisted or private service, and it is dropped once the service has ended or after two
  hours.
- **Notices:** a new notice is sent to members' phones when the person who writes it leaves "Send
  to members' phones" ticked (it is ticked by default, on the dashboard and in the app). From
  21:00 it waits until 07:00, and a notice that starts on a later day waits until 07:00 that day.
  The notice's page then says what happened: "Goes to members' phones at 07:00 on Saturday 19
  December.", "Sent to 34 phones." or "Not sent to phones: it was no longer current."
- **Staff:** staff signed in on the app are told about posts on their phone:
  - a post to approve (the minister; superusers for national posts and for a branch with no
    minister);
  - "Your post was sent back" and "Your post was approved", for the writer;
  - Facebook trouble from T34.

  Staff messages wait until 06:00 at night, nobody is told about their own action, and tapping
  one opens the post.

Each message is sent once. It goes in the background as soon as it is saved, and the regular
task call sends anything left over. A phone that Google says no longer has the app is forgotten,
and phones not seen for 90 days are removed. The privacy policy has a new paragraph on all this.

Nothing is sent until the owner sets up Firebase (see "For the owner" below). Until then
everything else works as before, and the switches say the phone can't receive messages yet.

## End-to-end test (the real API on Postgres, a stand-in for Firebase)

The real API, the real website (`next build` and `next start`) and the app's web build ran
against a stand-in for Firebase that answers as Google's HTTP v1 API does. The stand-in signs the
server in with a service account key made for the test, records each message, and answers as
Google does for a phone that has removed the app. It was night in Zambia during the run, so the
waiting was tested for real. **32 checks, all passing.**

- **Today's card**, at 360 wide in dark: it shows "Know when Alpha is live". A phone with nothing
  turned on is not kept by the server. **Not now** hides the card.
- **Turn on** registers the phone with live services and notices on, and the card goes. In
  **You**, both switches are on. Turning notices off, and on again, reaches the server each time.
- **A phone that refused notifications** gets no card, and You says notifications are off in the
  phone's settings.
- **Alpha goes live** (at night):
  - the message goes at once to the one Alpha member, on the "live" channel, saying "Alpha is
    live now";
  - Beta's member gets nothing;
  - queueing it twice still sends it once;
  - an unlisted service isn't announced;
  - the phone Google says is gone is forgotten.
- **A notice from the website:**
  - the new announcement form has "Send to members' phones" ticked, with its help text;
  - once saved, the announcement's page says "Goes to members' phones at 07:00 on Saturday 19
    December." and nothing goes out;
  - when the morning comes, the regular call sends it to the member on the "notices" channel,
    opening that notice, and the page then says "Sent to 1 phone.";
  - the edit form doesn't offer to send it again, and the form has no sideways scroll at 360
    wide.
- **A post to approve:**
  - the minister's phone registers with her app sign-in, with nothing turned on;
  - the editor sends a post for approval, and the message waits until 06:00;
  - at 06:00 the minister's phone gets "A post to approve" ("Youth camp: waiting for your
    approval."), opening the post;
  - when she approves it, nothing waits for the editor, who has no phone signed in.
- **Delete my information** makes the server forget the phone.

Screenshots were checked by eye: the card in light and in dark at 360 wide; the You group switched
on, in dark, and refused; the new announcement form; the waiting and sent announcement pages; and
the form at 360 wide.

## What the test found and fixed

- In the web build, notification permission always answered "unavailable", so the switches
  couldn't be turned on in a browser test. Tests can now stand in for the phone's answer with
  localStorage `test.upczPermission`, as they already do for the address with
  `test.upczPushToken`. Nothing changes for members.
- The dashboard's checkboxes had no room for help text. A checkbox with help now shows it underneath,
  linked to the box for screen readers.

## Other checks

- Backend: **1,299 tests pass**, including 36 new ones for push. They cover registering, the
  throttle, live, notices, staff messages, night-time waiting, going stale, each of Google's
  answers, a refused key, tidying up, and that neither the key nor the access token is logged.
  `makemigrations --check` and `manage.py check` are clean.
- App: `npm run check` passes: **243 tests**, typecheck and lint.
- Website: **412 tests** pass, and eslint is clean.

## Not checked here

A real phone is needed to see a message arrive from Google, and to check that tapping one opens
the right page when the app was closed. The owner's step 6 in
`docs/tasks/T35-push-notifications.md` covers both.

## For the owner

Follow "For the owner" in `docs/tasks/T35-push-notifications.md`:

1. Create a Firebase project and add the Android app `org.upcz.app`.
2. Put `google-services.json` in the GitHub secret `UPCZ_GOOGLE_SERVICES`.
3. Put the service account key in Render as `FCM_SERVICE_ACCOUNT`.
4. Install the new build and go live once to check.

Never paste the key into a chat or commit it.
