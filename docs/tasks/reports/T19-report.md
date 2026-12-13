# T19 Report: Giving backend

## What changed

### `backend/church_erp/finance/`
- `models.py`: app gift fields on `GivingRecord` (see the task), an optional `project`, `recorded_by` optional, and the new statuses. New `LipilaWebhookEvent`, one row per `webhook-id`, so a webhook Lipila sends again is never applied twice.
- `migrations/0002_giving_through_the_app.py`: the fields, the webhook table, and a data step that turns "confirmed" into "received" (and back if reversed).
- `lipila.py` (new): `start_collection` and `collection_status` with httpx. A 4xx is `LipilaRefused` (404 is `LipilaNotFound`); a timeout, dropped connection or 5xx is `LipilaUnavailable`. The key and the payer's number are never logged.
- `giving.py` (new): numbers (written as 260 and nine digits), the fee (rounded up to the ngwee), amounts (K1 to K10,000, two decimal places), starting a gift, sending the collection once, applying Lipila's answer under a row lock, and the status checks.
- `webhooks.py` (new): Standard Webhooks HMAC-SHA256 check, written with the standard library (no new package). Accepts the secret with or without "whsec_".
- `app_views.py` (new): the two app addresses and the webhook.
- `serializers.py`, `admin.py`: gateway fields are read-only; the app's key and receipt token are never shown to staff; an app gift can only be noted or voided; hand-entered giving is received or void.
- `tests/test_lipila.py`, `tests/test_giving.py` (new): 46 tests.

### Elsewhere in the backend
- `api/urls.py`: `app/giving/`, `app/giving/<token>/`, `payments/lipila/webhook/`, `tasks/giving-check/`.
- `api/views.py`: `check_giving`, the scheduled task.
- `api/cors.py`: the app's origin may also POST, to `/api/app/giving/` only.
- `settings/base.py`: `LIPILA_API_KEY`, `LIPILA_WEBHOOK_SECRET`, `LIPILA_BASE_URL` (sandbox by default), `LIPILA_CALLBACK_URL`, `LIPILA_COLLECTION_FEE_RATE` (0.025 until Lipila confirms), `GIVING_PAYOUTS_ENABLED` (off; used in T20), and a `giving_start` rate of 20 an hour per device.
- `core/tests/test_admin_branch_scoping.py`: the admin form now posts "received", the new name for "confirmed".

## How the duplicate rules are covered

| Rule | Test |
|---|---|
| Same app key: same gift, nothing sent again | `test_the_same_key_twice_returns_the_first_gift_and_sends_nothing_again` |
| Same key, other details: refused | `test_the_same_key_with_other_details_is_refused` |
| No answer from Lipila: never sent again | `test_with_no_answer_from_lipila_the_gift_waits_and_is_never_sent_again` |
| A webhook sent again: applied once | `test_a_webhook_sent_again_is_acknowledged_and_applied_once` |
| A second success: no change | `test_a_second_success_for_the_same_gift_changes_nothing` |
| Late success wins over no answer | `test_a_late_success_wins_over_no_answer`, `test_no_answer_gifts_are_checked_again_and_a_late_success_wins` |
| Amount, number or currency differs: held | `test_a_different_amount_or_number_holds_the_gift_for_checking` |
| Same gift within 5 minutes: asked first | `test_the_same_gift_again_within_five_minutes_asks_first` |
| Forged, late or unsigned webhook: refused | `test_forged_late_or_unsigned_webhooks_are_refused` |

## One addition to the design

The design said a gift whose amount or number differs is "flagged, not counted". It is now a status of its own, **held for checking**, so payouts (T20) and totals (T21) leave it out without needing to remember a separate flag. A failure reported after a success, or a success after a failure, is held too.

## Checks
- Backend: 976 tests pass; `makemigrations --check` finds no changes; pyflakes is clean on the changed files.
- Not yet tried against Lipila's sandbox: that needs the owner's sandbox account and test key (T23).

## For the owner
- Giving stays closed (the app is told "isn't open yet") until `LIPILA_API_KEY` is set in Render.
- When the sandbox key is ready: set `LIPILA_API_KEY` and `LIPILA_WEBHOOK_SECRET` in Render, and add a cron-job.org job that POSTs to `/api/tasks/giving-check/` every 10 minutes with the usual `X-Sync-Token`.
