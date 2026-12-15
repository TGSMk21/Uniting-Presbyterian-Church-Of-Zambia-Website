# T23 Report: Giving release checks (part one)

## What changed
- `presbyterian-web/app/(national)/privacy/page.js`: a Giving section. It covers what the app sends (the branch, the kind of gift, the amount, the number and an optional name) and that it goes to the church and Lipila. The PIN is never seen. Gifts are seen only by the branch's finance admin and the church's national administrators, with numbers partly hidden. Gifts are kept as financial records. Only a waiting gift's code, and a number if remembered, stay on the phone. The short answer, the deletion section and the children section are updated to match. Dated 14 December 2026.
- `presbyterian-web/app/globals.css`: styles for the privacy page's text. The page used class names that had no styles, so since 10 December it showed as unformatted text with no headings, bullets or margins.
- `mobile/RELEASE.md`: Play's data-safety answers for giving (name, phone number and purchase history, all optional and used only to take the payment; Lipila is a service provider, not sharing), and step 7, the payments policy.
- `backend/church_erp/finance/management/commands/lipila_sandbox_check.py` (new) and `finance/tests/test_sandbox_check.py` (4 tests).
- `docs/design/GIVING.md`: where each release step stands.

## Google Play's payments policy
The policy pages themselves are blocked from this session's network, so this comes from search results and must be confirmed in Play Console. Tax-exempt donations must not use Google Play's billing system. Google may ask for verifiable proof of tax-exempt status. Donations to organisations that aren't tax-exempt must use Play billing or be removed.

## Checks
- Backend: 1040 tests pass; pyflakes is clean.
- Website: 351 tests pass, the build succeeds, and `/privacy` was checked in a browser at 390px in light and dark: it has the giving text, and there is no sideways scroll.

## The gateway (decided 14 December 2026)
The church uses **Lipila at lipila.dev / lipila.io** (sandbox `api.lipila.dev`, live `blz.lipila.io`), which is what T19 to T22 were built for. A first key came from `sandbox.lipila.tech` ("Limopay by Lipila Technologies"), which looks like a separate product. `api.lipila.dev` refused it with 401, and no money moved. `api.lipila.dev` is now allowed in the session's network.

## Sandbox run (15 December 2026)
A sandbox test key from dashboard.lipila.dev was saved through the secure form. It is held by the session's network, not in the repo.

- **Bug found and fixed.** Our Lipila client sent `Content-Type: application/json` on every request. Lipila answers 400 to a GET that says it carries JSON but has no body. So every status check, and the balance check, would have failed in live use: gifts would have sat as pending until the cron gave up on them. The client now leaves that header to httpx, which adds it only to requests with a body. A new test fakes Lipila's rule and checks that the three GET calls send no Content-Type and the two POST calls do.
- **Key check:** the wallet balance reads K0.00 through the client.
- **Unknown reference:** Lipila answers 404, and the client reports it as unknown, as the gift check expects.
- **K1 gift to a real Airtel phone:** Lipila took the gift as pending, then reported it received, with the network (Airtel Money) and its transaction ID. Our record shows K1.00 received with a K0.03 fee. The sandbox wallet went from K0.00 to K1.00. `lipila_sandbox_check` reported 5/5 checks passed.
- Backend: 1041 tests pass on SQLite and on Postgres; pyflakes is clean.

## Still to do
- A K1 payout check (`--payout-to`), now that the sandbox wallet holds K1.
- The Give page on a real Android phone.
