# T20 Report: Branch wallets and daily payouts

## What changed

### `backend/church_erp/finance/`
- `models.py`: `BranchWallet` and `Payout` (see the task); `GivingRecord.payout`, the payout a gift was sent in.
- `migrations/0003_wallets_and_payouts.py`: the two tables, the gift link, and the database rule "one daily payout per branch per day".
- `lipila.py`: `start_disbursement`, `disbursement_status` (`GET /api/v1/disbursements/check-status`, confirmed in Lipila's documentation) and `balance` (`GET /api/v1/merchants/balance`).
- `payouts.py` (new): the payout run, the K1 checks, applying Lipila's answers, the status checks and the daily check.
- `staff_wallets.py` (new): the superuser wallet address.
- `app_views.py`: the webhook sends `UPCZ-PO-` and `UPCZ-PV-` references to the payouts.
- `tests/test_payouts.py` (new): 37 tests.

### Elsewhere
- `api/urls.py`, `api/views.py`: `staff-giving-wallets`, `tasks/giving-payouts/`; `tasks/giving-check/` also checks payouts.
- `workspace/models.py` and migration `0008`: a "Giving and payouts" kind of dashboard notification.
- `settings/base.py`: `LIPILA_PAYOUT_FEE` (0 until Lipila confirms), `GIVING_DAILY_LIMIT` (K20,000 for a new wallet), `GIVING_MIN_PAYOUT` (K10).
- `api/tests/test_access_matrix.py`: the wallet addresses are superuser-only.

## How each safeguard is covered

| Safeguard | Unit test | Full run over HTTP on Postgres |
|---|---|---|
| Switched off: nothing sent | `test_nothing_is_sent_while_payouts_are_switched_off` | |
| One payout per branch per day | `test_running_twice_a_day_sends_nothing_more_and_later_gifts_wait_for_tomorrow`, `test_the_database_allows_one_daily_payout_per_branch_per_day` | a second run sends nothing |
| One run at a time | (needs Postgres) | 3 runs at once: one worked, two turned away, each payout sent once |
| New number: K1 check, then 24 hours | `test_a_new_number_gets_one_k1_check_and_no_payout_until_checked_and_24_hours_pass` | check paid, then payout after the wait |
| A check for an old number doesn't approve a new one | `test_a_check_for_an_old_number_does_not_approve_the_new_one` | |
| Failed payout: gifts freed, retried next day | `test_a_failure_frees_the_gifts_for_tomorrow_and_treasurers_are_told` | failed, freed, paid once the next day |
| No clear answer: checked, never resent | `test_a_timed_out_payout_is_checked_never_sent_again`, `test_a_payout_lipila_never_heard_of_is_held_after_an_hour_not_resent` | no reference ever sent twice |
| Contradictory or wrong answers held | `test_success_after_failure_is_held_for_a_superuser`, `test_failure_after_success_is_held`, `test_a_different_amount_or_number_is_held` | |
| Daily limit | `test_the_daily_limit_holds_back_the_rest_and_superusers_are_told` | |
| Daily check | `ReconcileTests` | no problems after a full run |
| Wallet changes: superuser and a fresh code | `WalletApiTests` | |

## Changes from the design

- **Notices go to the dashboard bell, not email.** The backend has no email sender yet (the email domain is still on the owner's list). Superusers and the branch's finance admin get a dashboard notice for wallet changes, K1 checks, failed payouts, held payouts, the daily limit and the daily check. Email can be added in the same place later.
- **A payout Lipila has no record of after an hour is held**, not failed, so its gifts can't be paid twice; a superuser checks the Lipila dashboard.

## Checks
- Backend: 1013 tests pass on SQLite and on Postgres 16; `makemigrations --check` finds nothing; pyflakes is clean on `finance/`.
- Full run over HTTP (3 server workers, Postgres, a stand-in Lipila sending signed webhooks): 15 of 15 payout checks pass, and the T19 gift checks still pass 22 of 22. No phone numbers or keys in the server's logs.
- Not yet tried against Lipila's sandbox (T23).

## For the owner
- Payouts stay off until `GIVING_PAYOUTS_ENABLED=1` is set in Render.
- Add a cron-job.org job that POSTs to `/api/tasks/giving-payouts/` once a day (evening is best) with the usual `X-Sync-Token`.
- To ask Lipila: the payout fee, so `LIPILA_PAYOUT_FEE` can be set.
