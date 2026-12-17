# T28 report: notices and events in the app

## Result

Staff who can edit a branch's content can now write, change and remove its notices, and add,
change and remove its events with photos, from the UPCZ app. Members see the changes straight
away on the website and in the app.

## End-to-end test

Run locally against the real API (Postgres) and the app's web build on a phone-sized browser,
signed in through a real staff session. 34 checks, all passing:

- As a content editor, You shows Notices and Events. Both lists start empty.
- A notice without a title or words is stopped with the field's message.
- A notice is posted, then changed and pinned, then removed. Each step was checked on the server
  and in what members get from the API. A notice starting next week reads "Shows from …".
- An event ending before it starts is stopped.
- A 4000 by 3000 photo is made 1600 by 1200 on the phone, and sent once with the new event. The
  server has the event and its photo.
- A photo added to a saved event is sent at once. A photo can be removed.
- A change of place is saved. A past event sits under "Past". Members' calendar has the event.
  The event can be removed.
- The branch's change history records the added and removed notices and events.
- A treasurer is told there's nothing to manage. A superuser can switch branch.
- Signed out, the screens ask to sign in as staff first.

Screenshots in light and dark were checked by eye.

## Other checks

| Check | Result |
| --- | --- |
| App tests | 171 pass, including 12 new for notice and event rules, dates, payloads, messages, photo sizes and multipart upload |
| Typecheck and lint | Clean |
| `expo prebuild` | Writes the Android project; storage, microphone and overlay permissions stay removed |
| API and website | No change |
| Android, run 50168390874 | APK upcz-app-60 built. The first device test stopped because the emulator's own home screen (Pixel Launcher) stopped responding and covered the screen; the app was drawn correctly underneath. The re-run passed every step and the reopen, with no crash |

## Still to know

- The emulator device test walks the member side of the app, not staff screens, because it has no
  staff account. The camera and the phone's date and time pickers were checked through their web
  stand-ins only. The owner checks them on a phone with the new APK.
- Notices have no photos and there are no drafts (see the task note).
