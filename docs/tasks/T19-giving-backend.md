# T19: Giving backend (gifts, the Lipila client, the webhook and status checks)

**Design:** `docs/design/GIVING.md` (approved by the owner on 2026-12-13).

## Scope

- `GivingRecord` gains the app gift fields: source, the app's key (unique), an unguessable receipt token, fee, total collected, network, the network's transaction ID, Lipila's message, a hold reason and the times the collection was sent, checked and received. `recorded_by` becomes optional (app gifts have no staff member). Status becomes pending, received, failed, no answer, held for checking or void; existing "confirmed" records become "received".
- A gift to a named project (the branch's ongoing projects).
- A Lipila client (`finance/lipila.py`) that tells apart "Lipila refused", "Lipila has no such reference" and "no clear answer".
- `GET /api/app/giving/`: whether giving is open, the limits, a branch's projects and the fee and total for an amount.
- `POST /api/app/giving/`: start a gift. `GET /api/app/giving/<token>/`: follow it.
- `POST /api/payments/lipila/webhook/`: Standard Webhooks signature on the raw body, five-minute time limit, each `webhook-id` applied once.
- `POST /api/tasks/giving-check/`: the scheduled check for missing webhooks, with the task token.
- Every duplicate rule in the design, with a test each. Lipila is simulated in tests.
- The app's origin may POST to `/api/app/giving/` only.
- Staff can only add notes to an app gift or void it; gateway fields are never set by hand.

## Not in scope

Branch wallets and payouts (T20), the dashboard (T21), the app screen (T22), the privacy page and sandbox run (T23).

## Done when

The backend suite passes, `makemigrations --check` finds nothing, and the branch is merged into `claude/phase-5-dashboard-gxzpfx`.
