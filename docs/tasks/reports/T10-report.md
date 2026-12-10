# T10 report

## What I changed
- `.github/workflows/android-release.yml` — Added `workflow_dispatch` inputs `version_code` (required `number`) and `version_name` (required `string`); added `timeout-minutes: 30`; added `Check release settings` step (`bash mobile/scripts/check-release-env.sh`) right after checkout with all 7 env vars; added `actions/setup-java@v4` (temurin, Java 21, gradle cache); passed `VITE_API_URL`, `VITE_PRIVACY_URL`, and `VITE_APP_VERSION` to the web build step; passed `UPCZ_VERSION_CODE` and `UPCZ_VERSION_NAME` to the Gradle release step; renamed the artifact to `upcz-release-${{ inputs.version_name }}-${{ inputs.version_code }}`.
- `mobile/scripts/check-release-env.sh` — New executable script (`#!/usr/bin/env bash`, `set -u`) checking all seven required release variables (`UPCZ_KEYSTORE_B64`, `UPCZ_KEYSTORE_PASSWORD`, `UPCZ_KEY_ALIAS`, `UPCZ_KEY_PASSWORD`, `UPCZ_API_URL`, `UPCZ_PRIVACY_URL`, `UPCZ_VERSION_CODE`) and asserting `UPCZ_VERSION_CODE` matches `^[1-9][0-9]*$`, never printing variable values.
- `.github/workflows/android-app.yml` — Passed `VITE_API_URL: ${{ vars.UPCZ_API_URL }}`, `VITE_PRIVACY_URL: ${{ vars.UPCZ_PRIVACY_URL }}`, and `VITE_SHOW_TEST_TOOLS: "1"` to the debug web build step.
- `mobile/android/app/build.gradle` — Read `versionCode` and `versionName` from `UPCZ_VERSION_CODE` / `UPCZ_VERSION_NAME` env vars (defaulting to `1` / `"1.0"`), updated the signing comment, and added `gradle.taskGraph.whenReady` throwing `GradleException` when a release task runs without `UPCZ_KEYSTORE_PATH`.
- `mobile/src/screens/Pages.jsx` — Changed the Settings About version display to `Version {import.meta.env.VITE_APP_VERSION || pkg.version}`.
- `mobile/package.json` & `mobile/package-lock.json` — Pinned `@capacitor/local-notifications` to `"8.3.1"` and `@capgo/capacitor-calendar` to `"8.0.17"` (no `^`) and updated `package-lock.json` via `npm install` without changing any other versions.
- `mobile/android/capacitor.settings.gradle` & `mobile/android/app/capacitor.build.gradle` — Regenerated via `npm run build && npx cap sync android`; both now include `capacitor-filesystem`, `capacitor-local-notifications`, `capacitor-share`, and `capgo-capacitor-calendar` (all 8 plugins).
- Deleted Capacitor template tests: `mobile/android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java` and `mobile/android/app/src/test/java/com/getcapacitor/myapp/ExampleUnitTest.java`.
- `mobile/RELEASE.md` — Added the repository variables step (`UPCZ_API_URL` and `UPCZ_PRIVACY_URL`) under "Before the first release (once)", updated the release workflow step to note version inputs and artifact name, and rewrote "Versioning" for workflow-driven `version_code`/`version_name`.

## Tests added
None (CI workflow, Gradle build config, dependency pinning, and Android project sync).

## Tests seen failing first
Not applicable (no new unit tests required by T10; `check-release-env.sh` verified in both failure and success paths below).

## Acceptance checks
1. App tests, lint, build, and pinned-version grep:

```
$ npm test
# tests 141
# pass 141
# fail 0

$ npm run lint
> eslint .   (clean, 0 errors/warnings)

$ npm run build
✓ built in 1.42s   (0 warnings)

$ grep -n '"\^' package.json
(no output; exit 1 = nothing found)
```

2. `Android app` workflow on push of `task/T10`: checked via GitHub Actions after pushing (result and run URL reported in reply).

3. `check-release-env.sh` local checks:

```
$ bash mobile/scripts/check-release-env.sh
::error::UPCZ_KEYSTORE_B64 is not set. See mobile/RELEASE.md.
::error::UPCZ_KEYSTORE_PASSWORD is not set. See mobile/RELEASE.md.
::error::UPCZ_KEY_ALIAS is not set. See mobile/RELEASE.md.
::error::UPCZ_KEY_PASSWORD is not set. See mobile/RELEASE.md.
::error::UPCZ_API_URL is not set. See mobile/RELEASE.md.
::error::UPCZ_PRIVACY_URL is not set. See mobile/RELEASE.md.
::error::UPCZ_VERSION_CODE is not set. See mobile/RELEASE.md.
exit=1

$ UPCZ_KEYSTORE_B64=x UPCZ_KEYSTORE_PASSWORD=x UPCZ_KEY_ALIAS=x UPCZ_KEY_PASSWORD=x UPCZ_API_URL=x UPCZ_PRIVACY_URL=x UPCZ_VERSION_CODE=3 bash mobile/scripts/check-release-env.sh
Release settings OK.
exit=0

$ UPCZ_KEYSTORE_B64=x UPCZ_KEYSTORE_PASSWORD=x UPCZ_KEY_ALIAS=x UPCZ_KEY_PASSWORD=x UPCZ_API_URL=x UPCZ_PRIVACY_URL=x UPCZ_VERSION_CODE=abc bash mobile/scripts/check-release-env.sh
::error::UPCZ_VERSION_CODE must be a positive integer. See mobile/RELEASE.md.
exit=1
```

## Always-run checks
From `mobile/`: `# tests 141 / # pass 141 / # fail 0`; `npm run lint` clean; `npm run build` `✓ built in 1.42s` (0 warnings). `backend/` and `presbyterian-web/` untouched.

## Deviations
None. Placed `gradle.taskGraph.whenReady` directly after the `android { ... }` block in `mobile/android/app/build.gradle`.

## Things I could not verify
- Running `android-release.yml` via `workflow_dispatch` on GitHub (requires merge to default branch and owner-configured upload keystore secrets).
- Local `./gradlew bundleRelease` execution (no Android SDK / upload keystore in this VM; debug APK build verified by the `Android app` GitHub Actions workflow on push).

## Review and merge (master)

Approved. The "Android app" workflow on `task/T10` (32aadab) is green: https://github.com/TGSMk21/Uniting-Presbyterian-Church-Of-Zambia-Website/actions/runs/48622509290. The reviewer re-ran the app tests (141), lint, build, the `^` grep (nothing) and the three `check-release-env.sh` cases (7 errors and exit 1; "Release settings OK." and exit 0; one error and exit 1 for `abc`).

Fixed during the merge (older bug, not from T10): the release job wrote the keystore to `mobile/android/app/upcz-upload-key.jks` but passed `UPCZ_KEYSTORE_PATH=app/upcz-upload-key.jks`. Gradle resolves `file(...)` from the app module's folder, so it would have looked in `mobile/android/app/app/` and the first signed release would have failed. The key is now written to `$RUNNER_TEMP` and passed as an absolute path, which also keeps it out of the project folder.
