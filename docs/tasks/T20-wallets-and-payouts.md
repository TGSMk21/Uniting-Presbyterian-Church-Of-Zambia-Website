# T20: Branch wallets and daily payouts

**Design:** `docs/design/GIVING.md` ("Branch wallets", "Payouts", "Duplicates").

## Scope

- `BranchWallet`: one per branch (network, number, name on the wallet, daily limit, paused). Added and changed by superusers only, through `/api/staff-giving-wallets/`, with a fresh code from their authenticator app on every change. The network is worked out from the number.
- A new or changed number waits 24 hours and must receive a K1 check payout before any gifts are paid to it.
- `Payout`: the daily payout of a branch's received gifts, or a K1 check. One daily payout per branch per day (a database rule), reference `UPCZ-PO-<branch>-<date>`, gifts linked in the same database step.
- `POST /api/tasks/giving-payouts/` (once a day) runs the payouts and the daily check against Lipila's balance. `POST /api/tasks/giving-check/` also checks payouts still waiting for Lipila.
- Only one payout run at a time (a Postgres lock). The `GIVING_PAYOUTS_ENABLED` switch and a pause per branch.
- A failed payout frees its gifts for the next day and treasurers are told. Anything that doesn't add up is held for a superuser.
- Lipila's webhook routes payout answers to the payouts.

## Not in scope

The dashboard screens for wallets and payouts (T21).

## Done when

The backend suite passes on SQLite and Postgres, `makemigrations --check` finds nothing, and the branch is merged into `claude/phase-5-dashboard-gxzpfx`.
