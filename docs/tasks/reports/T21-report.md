# T21 Report: The dashboard's Giving section

## What changed

### `backend/church_erp/finance/`
- `models.py`: `GivingRecord.void_reason`, and `GivingSettings`, a single row holding the dashboard's payouts switch.
- `migrations/0004_giving_settings_and_void_reason.py`: both.
- `payouts.py`: a payout run does nothing unless `GIVING_PAYOUTS_ENABLED` and the dashboard switch are both on.
- `staff_giving.py` (new): the branch giving and payout addresses, the notices and the superuser overview (see the task).
- `staff_wallets.py`: a code tried while wrong guesses are still being slowed down is told to wait (below).
- `tests/test_staff_giving.py` (new): 22 tests.

### Elsewhere in the backend
- `accounts/two_factor.py`: `must_wait` and `WAIT_MESSAGE`.
- `api/urls.py`: the new addresses.
- `api/tests/test_access_matrix.py`: every giving address checked for signed-out people, the content editor and branch admin of the same branch, the finance admin of another branch, and superusers.

### `presbyterian-web/`
- `Utilities/giving.mjs` (new): labels, filters, money formatting, network names and the sidebar links.
- `Utilities/dashboardNav.mjs`, `components/DashboardComponents/dashboard-shell.js`: a Giving group in the sidebar.
- `app/dashboard/(staff)/giving/`: the overview, the branch page, the CSV download, the server actions and the forms.
- `app/dashboard/(staff)/wallets/page.js`: branch wallets, for superusers.
- `app/dashboard/dashboard.css`: totals cards and tables that scroll inside their box on a phone.
- `tests/giving.test.mjs` (new), `tests/dashboardNav.test.mjs`.

## Found and fixed while testing

- **A right code was called wrong.** After a wrong code, the authenticator check holds off for a second or more, doubling with each miss. A right code typed in that time was refused with "That code isn't right." It now says "Too many wrong codes. Wait a few seconds, then try again." This covers wallet changes (T20) and every T21 action that needs a code.
- **Network names** showed as Lipila sends them ("AirtelMoney"). They now read "Airtel Money", "MTN MoMo" and "Zamtel Kwacha".
- **The Void button** used a section style that drew a line above it, and the "All branches" link sat centred above the heading. Both now match the rest of the dashboard.

## Checks
- Backend: 1036 tests pass on SQLite and on Postgres 16; `makemigrations --check` finds nothing; pyflakes is clean.
- Website: 351 tests pass, eslint is clean on the new files, and `npm run build` succeeds.
- Browser run (production build, Postgres, 35 checks, all pass):
  - **Finance admin:** sees only Overview and Giving, and lands on their own branch. Totals count received money only. Phone numbers are masked on the page and in the CSV. Adding, refusing a future date and voiding with a reason all work. App gifts have no Void button. Filters work, and a nonsense filter is ignored. Another branch's page and CSV, and the wallets page, answer "not found".
  - **Content editor of the same branch:** no Giving link, and every Giving page answers "not found".
  - **Superuser:** turning payouts off works; turning them on refuses a wrong code, asks to wait when tried too soon, then works. Releasing a held gift, settling a held payout as failed, and adding a wallet (MTN worked out from the number, waiting for its K1 check) all work.
  - **Layout:** no sideways page scroll at phone width (390px). Dark mode was checked by eye.
- Full runs over HTTP on this build: the T20 payout run passes 15 of 15, and the T19 gift run passes 22 of 22.
- Not yet tried against Lipila's sandbox (T23).

## For the owner
Nothing new. Payouts still need `GIVING_PAYOUTS_ENABLED=1` in Render. The dashboard switch starts on, so the Render setting is the one that matters at first.
