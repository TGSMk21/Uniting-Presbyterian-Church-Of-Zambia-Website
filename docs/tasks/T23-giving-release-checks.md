# T23: Giving release checks

**Design:** `docs/design/GIVING.md` ("Before release").

## Scope

- The privacy page at `/privacy` covers giving: what is sent, to whom, who sees it, how long it is kept and what stays on the phone.
- Google Play's data-safety answers and the payments policy note in `mobile/RELEASE.md`.
- `manage.py lipila_sandbox_check`: a K1 gift and an optional K1 payout against Lipila's sandbox, refusing the live service.
- A sandbox run with the owner's test key, and a check of the Give page on a real Android phone.

## Done when

The sandbox run passes with the owner's test key, the Give page works on a real phone, and the branch is merged into `claude/phase-5-dashboard-gxzpfx`.
