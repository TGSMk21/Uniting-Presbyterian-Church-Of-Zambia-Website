# T21: The dashboard's Giving section

**Design:** `docs/design/GIVING.md` ("The staff dashboard").

## Scope

- **Who sees it.** Each branch's finance admin sees their own branch only; superusers see every branch. Everyone else, including the branch's own admin, minister and content editor, gets nothing: no sidebar link, and the pages and addresses answer "not found" or "not allowed".
- **A branch's Giving page** (`/dashboard/giving/<branch>`): totals for the week, month and year split by tithe, offering, project, app and cash or bank; payouts and what is waiting, held or with the payer; the branch's wallet; giving by month for each year; the projects members can give to; the gifts list with filters (dates, kind, from where, status, name or reference) and pages; the branch's giving notices.
- **Hand-entered giving.** Cash and bank giving is added and edited here, in the same list as app gifts. A wrong record is voided with a reason, never deleted.
- **App gifts** can't be edited apart from notes. Voiding one is for superusers only, with a fresh code, and not once it has been paid out.
- **Held gifts and payouts.** Superusers release a held gift, or settle a held payout as paid or failed, with a fresh code and a note of what they checked.
- **Spreadsheet export** (CSV) of the filtered list, with phone numbers masked.
- **For superusers:** the all-branches overview (`/dashboard/giving`), the payouts switch, and the branch wallets page (`/dashboard/wallets`), which uses T20's wallet address.

## New backend addresses

| Address | Who |
|---|---|
| `staff/<branch>/giving/` (list, add, edit, `void`, `release`, `export`, `summary`) | the branch's finance admin and superusers |
| `staff/<branch>/payouts/` (list, `settle`) | the same; `settle` is superuser only |
| `staff-giving-notices/` | finance admins and superusers |
| `staff-giving-overview/` (with the payouts switch) | superusers |

## Not in scope

The app's Give screen (T22). Email notices (the bell is used until the email domain is set up).

## Done when

The backend suite passes on SQLite and Postgres, the website's tests and build pass, a browser run of every role passes, and the branch is merged into `claude/phase-5-dashboard-gxzpfx`.
