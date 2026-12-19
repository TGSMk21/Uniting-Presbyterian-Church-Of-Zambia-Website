# Releasing the UPCZ app on Google Play

One page for the owner, then the full steps. Everything here matches what the app actually does — the privacy policy at **`/privacy` on the church's website** is the public version of this.

## The one-pager: updating the app and when something breaks

**To update the app:** push the change to the app branch and let the GitHub Actions build finish (the APK appears under the run's Artifacts; for Play, run the "Android app (release)" workflow and upload the AAB in Play Console → the track you want). Nothing else is needed — the app reads the church's live website, so content changes need no app update at all.

**If something breaks:** in Play Console, pause the rollout (or roll back to the previous release) — members keep the working version. Fix on a new branch, let Actions build it, test it in Internal testing first, then roll out again. If the app crashes for someone, the anonymous crash reports are in Play Console → Android vitals; they contain no personal information.

**The signing key:** stored in the owner's password manager, never in this repository. The release workflow reads it from GitHub secrets.

## Before the first release (once)

1. **Google Play developer account** in the church's name (one-time US$25) — Decision 6. The person who creates it keeps the login; add a second owner in Play Console so it isn't tied to one phone number.
2. **Create the upload key** on your computer and keep it safe:
   ```bash
   keytool -genkey -v -keystore upcz-upload-key.jks -alias upcz -keyalg RSA -keysize 2048 -validity 10000
   ```
   Store `upcz-upload-key.jks` and the passwords in the password manager. Then add four GitHub secrets (repo → Settings → Secrets → Actions): `UPCZ_KEYSTORE_B64` (`base64 -w0 upcz-upload-key.jks`), `UPCZ_KEYSTORE_PASSWORD`, `UPCZ_KEY_ALIAS` (`upcz`), `UPCZ_KEY_PASSWORD`. Enroll the key in **Play App Signing** when Play Console asks — Google then keeps the real signing key and your upload key only signs uploads.
3. **App listing:** name "UPCZ", short description "Sermons, daily messages, events and hymns from your Uniting Presbyterian Church in Zambia.", full description from `mobile/DESIGN.md`/the website. Icon: the adaptive icon is already in the app (drawn from the crest). Feature graphic: `mobile/store-assets/feature-graphic-1024x500.png`. Screenshots: take 2+ phone screenshots from real phones during internal testing (Play requires them) — home, events with a sheet open, a sermon, the hymn reader.
4. **Repository variables** (repo → Settings → Secrets and variables → Actions → **Variables**): set `UPCZ_API_URL` (`https://upcz-backend.onrender.com/api`) and `UPCZ_PRIVACY_URL` (`https://<the church's website>/privacy`). Both workflows pass them to the build.
5. **Privacy policy URL** in Play Console: `https://<the church's website>/privacy` (page added in this branch). In the app, You → Privacy policy links there via the `EXPO_PUBLIC_PRIVACY_URL` build variable (populated from `UPCZ_PRIVACY_URL`).
6. **Data safety form**: answer to match the policy page (updated for giving, T23):
   - **Data collected:** yes, only when someone gives. Each item is **optional** (giving is optional) and **not shared** (Lipila processes payments for the church as its service provider, which Play does not count as sharing):
     - Personal info → **Name** (only if typed), purpose: App functionality.
     - Personal info → **Phone number** (the Mobile Money number), purpose: App functionality.
     - Financial info → **Purchase history** (the gift: amount, kind, branch), purpose: App functionality.
     - Financial info → payment info: **not collected**. The PIN is entered on the network's own prompt.
   - Nothing is used for advertising, analytics or account management, and nothing is sold.
   - **Encrypted in transit:** yes (HTTPS everywhere).
   - **Deletion:** everything stored on the phone is removed by You → "Delete my information from this phone" (profile, first-run flag, branch list, greeting memory, favourites, added events, calendar-id map, read marks, saved content copies, all scheduled reminders, a remembered Mobile Money number and a waiting gift), keeping only non-personal display preferences (theme, reduce motion, text size and seen opening). Events put in the phone's own calendar stay there until deleted. Gift records are the church's financial records and are kept on the church's server; members ask about them through the website's contact page. In the form, say people can delete the app's data themselves, and note that gift records are kept as the church's financial records.
   - **Location (T42):** the app asks for approximate and precise location only when someone taps "Find the nearest branch to me", and only while the app is open (background location is blocked in `app.config.js`). The phone's position is compared with the branch list on the phone and is never sent or saved, so in the form answer **Location: not collected** (Play counts only data that leaves the phone). The privacy page's "Finding the nearest branch" section says the same.
   - **Permissions:** no photos, media, files, camera or microphone. Calendar access only when "Add to calendar" is tapped (the app writes that one event and reads nothing else). Notification permission only before reminders.
   - **Crash reports:** anonymous technical reports via Google Play only.
7. **Payments policy (giving):** Google Play says tax-exempt donations must not use Google Play's billing system, and Google may ask for verifiable proof of tax-exempt status (through the Play Console's Advance Notice form). Donations to an organisation that isn't tax-exempt must use Play billing or be removed. Before release, have the church's registration and tax-exemption papers ready (for example its registration under the Societies Act and any ZRA exemption letter) and submit them if Play asks. If Play refuses, the Give page opens the church's own secure web page instead (docs/design/GIVING.md). This was checked from search results on 14 December 2026; read the current Payments policy in Play Console before submitting.

## Releasing, step by step

1. Merge the app branch to `master` only with the owner's explicit "Yes, push to master".
2. Actions → **Android app** runs on the push: tests, type checks, lint, then a release APK signed with the test key (for the owner's phone; it installs directly).
3. Actions → **Android app (release)** → Run workflow → enter `version_code` and `version_name` → download `upcz-release-<version_name>-<version_code>` from Artifacts.
4. Play Console → the app → **Internal testing**: upload the AAB, add the owner and a few trusted testers by email, on a range of phones including a low-end Tecno/Infinix/Xiaomi. Watch Android vitals for crashes.
5. Fix what testers find; each fix is a new AAB on the same internal track. **The first release candidate is the exact build the testers used.**
6. **Closed testing**: add a few branches (their ministers' emails). Fix what comes back.
7. **Production**: staged rollout, start at 20%, watch Android vitals for 48 hours, then 100%.
8. Hymn texts: only added once permission is confirmed (Decision 1) — via Dashboard → Hymns (superuser) or bulk import.

## Versioning

Choose `version_code` (a positive integer, one more than the last upload; Play Console shows the last one) and `version_name` (for example `2.0.0`) when running the **Android app (release)** workflow. The workflow passes them to `expo prebuild` (through `app.config.js`), so nothing in the code needs to change per release.

## How the app is built

The app is React Native with Expo (`mobile/`). The Android project is not kept in the repository: each build writes it from `app.config.js` with `npx expo prebuild --platform android`, then Gradle builds it. Release signing is added by `plugins/withReleaseSigning.js` from environment variables only, and the Play bundle refuses to build without the upload key. Settings that start with `EXPO_PUBLIC_` are built into the app, so only public values (the API address and the privacy page) go there, never a secret.
