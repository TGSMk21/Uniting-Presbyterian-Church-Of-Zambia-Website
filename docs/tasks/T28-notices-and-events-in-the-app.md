# T28: notices and events in the app

## Why

The owner approved the staff side of the app (`docs/design/STAFF-APP.md`) and then said
"Approved, start T28" (2026-12-17). T27 gave staff a safe sign-in on the phone. This task uses
it for the first job: a branch's notices and events, posted from the phone.

## Who can use it

Staff whose role can edit a branch's content (the API's `content_branches` for the session).
Their own branch comes first. Superusers and others who can edit more than one branch get a
"Branch" switch at the top of each list. Other roles, such as treasurers, don't see the rows and
are told their work is on the website's dashboard.

## What staff can do

**You** has two new rows in the Staff section: **Notices** and **Events**.

### Notices

- The list shows each notice's state: "Pinned, showing now", "Showing now", "Showing until …",
  "Shows from …" or "Ended …". Ended notices are faded.
- Write a notice: title, what it says, the day it shows from, an optional last day, and "Pin to
  the top".
- Change or remove a notice. Removing asks once ("Tap again to remove this notice. Members will
  stop seeing it.").

### Events

- The list has "Coming up" (soonest first) and "Past" (faded), with the time, place and number
  of photos.
- Add an event: title, day, start and end time (the end must be after the start), place and
  details, with the phone's own date and time pickers.
- Photos: take one with the camera or choose one from the phone, up to 12. Each is made at most
  1600 pixels on its longer side, as a JPEG, on the phone before it is sent, as the website does.
  For a new event the photos wait and are sent once the event is saved; for a saved event each
  is sent at once. A photo that fails is marked "Not sent" and can be tapped to try again. Tap a
  saved photo to remove it.
- Change or remove an event.

Every form warns before leaving with unsaved changes, keeps what was typed when the phone is
offline, and says plainly when the session has ended or the role isn't allowed.

## What changed

- **App**: `src/lib/staffContent.js` (rules, labels, payloads and messages, all tested),
  `src/state/staffContent.ts` (branch choice, lists, leave guard), `src/ui/StaffParts.tsx`,
  the four screens in `src/app/staff/`, the rows on You, and `src/platform/photos.ts` and
  `pickers.ts`. `src/lib/staff.js` now sends photo uploads as multipart.
- **New packages** (versions from Expo SDK 58): expo-image-picker, expo-image-manipulator and
  @react-native-community/datetimepicker.
- **Permissions**: the camera, asked for only when someone taps "Take a photo". No storage,
  microphone or overlay permissions.
- **API and website**: no change. The app uses the staff content endpoints the dashboard uses,
  so every change is in the branch's change history as before.

## Different from the design

- **Notices have no photos.** The design says notices and events take a photo, but notices have
  no photos on the website or in the API. Only events take photos. Adding photos to notices
  would be a separate change to the API, website and app.
- **No drafts.** The design says drafts are marked, but notices and events have no draft state:
  saved means members see them (from the notice's first day). The list shows each notice's state
  instead.
