# Giving through the app (tithe and offering), design

**Status:** approved by the owner on 2026-12-13. T19 (the backend for gifts), T20 (wallets and payouts), T21 (the dashboard's Giving section) and T22 (the app's Give page) are built. T23 (release checks) is partly done: see Before release.

## What it does

A member gives a tithe, an offering or a gift to a named project from the UPCZ app, paying with Mobile Money (Airtel, MTN or Zamtel). Their phone asks for their Mobile Money PIN, the money is collected by [Lipila](https://lipila.dev/) (a Zambian payment gateway), and each branch's money is then sent on to that branch's own Mobile Money wallet. Treasurers see every gift and every payout in the staff dashboard.

This feature is in the app only; the website and other payment methods (cards, bank) are not part of this version.

## Decisions made

| Question | Decision |
|---|---|
| Where it works | The app only, Mobile Money only |
| Gateway | Lipila: collections into the church's Lipila wallet, then disbursements |
| Where money ends up | Each branch's own Mobile Money wallet, registered by the branch |
| Fees | Added to the gift: the giver pays the gift plus Lipila's fee, and the branch receives the full gift |

## How a gift works

1. **The app.** The member opens Give, chooses the branch (their own by default), tithe, offering or a project, the amount and their Mobile Money number. The app shows the total before they confirm: "Gift K100 + fee K2.50 = K102.50".
2. **Our backend** (never the app) saves a **pending** gift with its own reference and asks Lipila to collect the total: `POST /api/v1/collections/mobile-money`.
3. **The member's phone** shows their network's PIN prompt. The app says "Check your phone and enter your Mobile Money PIN" and asks our backend for the result every few seconds.
4. **Lipila tells our backend** the result by webhook. The gift becomes **received** (with the network's transaction ID, `externalId`) or **failed**. The app shows a receipt: "Thank you. K100 received for Chilanga, building fund. Reference UPCZ-…".
5. **Once a day**, a scheduled job adds up each branch's received gifts not yet paid out and sends them to the branch's wallet: `POST /api/v1/disbursements/mobile-money`. Lipila confirms the payout by webhook.

If a webhook goes missing, a scheduled check asks Lipila directly (`GET /api/v1/collections/check-status`). A gift still pending after 30 minutes is marked "no answer" after one last check. That only means we stopped waiting: if Lipila later reports it successful, the gift becomes received (see below).

## Duplicates

Every step must be safe to repeat, because phones lose signal, requests time out and webhooks are sent again.

| Where | Rule |
|---|---|
| The member taps Give twice, or the app retries | The app makes one key per gift attempt and sends it with the request; the server stores it as unique and returns the existing gift for a repeat. The button is locked while a gift starts. |
| Our request to Lipila times out | Never start the collection again (that would mean a second PIN prompt). Ask Lipila for the status of the same reference instead. Each gift has exactly one Lipila reference. **Sandbox test:** that Lipila refuses a repeated reference. |
| Lipila sends a webhook again | `webhook-id` is stored as unique; a webhook already seen is acknowledged and ignored. |
| A webhook and a status check arrive together | The gift's row is locked while it changes, and each change happens only once (pending to received, or pending to failed). |
| Lipila reports success after we stopped waiting | Lipila's answer wins: "no answer" becomes received and the treasurer is told. Only Lipila's own "Failed" makes a gift failed. |
| The payout job runs twice or overlaps | One payout per branch per day, enforced by the database, with a fixed reference such as `UPCZ-PO-chilanga-2026-12-13`. Its gifts are linked to it in the same database step, so a gift can never be in two payouts. A lock lets only one payout run at a time. A timed-out payout is checked by its reference, never sent again. |
| A webhook's amount or number differs from the gift | The gift is **held for checking** by the treasurer, and not counted or paid out. |
| A member gives the same amount twice on purpose | Allowed, as two gifts. If the same number gives the same amount to the same branch within 5 minutes, the app first asks "You gave K100 a few minutes ago. Give again?" |

The daily check also confirms that every received gift is in exactly one payout or still waiting, and that payouts plus waiting gifts match Lipila's balance.

## The backend

**Gifts.** The existing `GivingRecord` (`backend/church_erp/finance/models.py`) gains:

- status: pending, received, failed, no answer, held for checking or void (the existing "confirmed" becomes "received");
- the app's key for the gift attempt, stored as unique;
- source: app or recorded by staff (the existing hand-entered records);
- the payer's network and number, the gift amount, the fee and the total collected;
- Lipila's reference, the network's transaction ID, and the payout it was paid in.

Names stay optional, so members can give anonymously. Records are never deleted; a wrong one is voided with a reason, and every change goes into the change history.

**Branch wallets.** A new record per branch: network, wallet number and the name on the wallet.

- Only a superuser can add or change a wallet, after confirming with their second sign-in step.
- A new or changed wallet waits 24 hours before any payout uses it, and every superuser and the branch's finance admin are told when it changes (in the dashboard for now; by email once the email domain is set up).
- A first payout of K1 confirms the number before real money is sent.

**Payouts.** A new record for each daily payout: branch, wallet, amount, the gifts it covers, Lipila's reference and status.

- Never sent twice for the same gifts (one reference per branch per day).
- A daily limit per branch, set by the superuser.
- A failed payout is retried the next day, and treasurers are told. A payout Lipila has no record of after an hour is held for a superuser, never sent again.
- Two switches stop all payouts at once if anything looks wrong: `GIVING_PAYOUTS_ENABLED` in Render's settings, and the payouts switch on the dashboard's Giving page. Payouts run only when both are on. Any superuser can turn the dashboard switch off; turning it back on needs a fresh code from their authenticator app.

**Fees.** The fee is worked out on the server, never in the app, from the rate in the settings (`LIPILA_COLLECTION_FEE_RATE`, set once Lipila confirms its rate). The cost of the daily payout is taken from the payout, which is a few kwacha a day per branch. **To confirm with Lipila:** the collection and disbursement fees.

**New addresses.**

| Address | Used by | Protection |
|---|---|---|
| `POST /api/app/giving/` | the app, to start a gift | rate limits by device and by phone number; amount limits (K1 to K10,000 to start) |
| `GET /api/app/giving/<token>/` | the app, to follow its own gift | an unguessable token returned when the gift starts |
| `POST /api/app/giving/<token>/cancel/` | the app, to cancel a pending gift | the same unguessable token; checks Lipila first so a completed payment is never marked cancelled |
| `POST /api/payments/lipila/webhook/` | Lipila | HMAC-SHA256 signature on the raw body (Standard Webhooks), timestamp within 5 minutes, `webhook-id` so a repeat is never counted twice |
| `POST /api/tasks/giving-check/` and `/api/tasks/giving-payouts/` | cron-job.org | the same task token as the other scheduled jobs |

**Secrets.** `LIPILA_API_KEY` and `LIPILA_WEBHOOK_SECRET` live in Render's settings only: never in the repository, the app or the logs. The test key is used until the owner says to go live. **To ask Lipila:** whether a key can be limited to collections, or locked to our server's address, since one key can also send payouts.

## The staff dashboard

A **Giving** section for each branch's finance admin (their branch only) and superusers (every branch):

**Who sees giving** (decided 2026-12-13): each branch's finance admin sees their own branch only, and superusers see every branch. Presbytery and synod office-holders get no access to giving records; they receive the reports submitted at their meetings. Help with writing those reports is a later feature. The Lipila merchant login, which shows every branch's payments, is held by the owner only.

- gifts received, with totals by week, month and year, split by tithe, offering and project;
- payouts sent and anything still waiting;
- the branch's projects members can give to;
- a spreadsheet export;
- hand-entered cash and bank giving, using the existing record, so Sunday collections and app gifts sit in one place;
- for superusers: branch wallets, the payout switch and the daily limits.

**Who can change what** (built in T21):

- The finance admin adds cash and bank giving, edits its details, adds notes to any gift, and voids a hand-entered record with a reason.
- Gifts from the app can't be edited, since Lipila's record is what counts. Only a superuser can void one, with a fresh code, and never once it has been paid out.
- A gift held for checking is released only by a superuser, with a fresh code and a note of what they checked in Lipila's dashboard.
- A payout held for checking is settled as paid or failed only by a superuser, with a fresh code and a note. Failed frees its gifts for the next day's payout.
- Phone numbers are shown and exported masked (`26097•••4567`).

## The app

**Ways in** (decided 2026-12-13): a **Give card on Home**, under the greeting ("Give your tithe or offering with Mobile Money"), and a **Give row in Settings**. The top bar and the bottom bar's five tabs stay as they are.

**The Give page** slides in from the right like Favourites, with Back to close it, and has three steps:

1. **The form:** the branch (their own by default), tithe, offering or a project, the amount (quick choices K20, K50, K100 and K200, or their own figure), their Mobile Money number (the network is worked out from the number) and an optional name. Under it, the total before they confirm: "Gift K100 + fee K2.50 = K102.50", and a "Give K102.50" button.
2. **Waiting:** "Check your phone and enter your Mobile Money PIN", with the amount and network, and a "Cancel payment" button (asking once in place to confirm) that checks Lipila first and marks an unfinished gift cancelled. After a minute without an answer: "Didn't get the prompt? Try again".
3. **The result:** a receipt ("Thank you. K100 received for Chilanga, building fund", the reference and the network's transaction ID), which can be shared or saved as a picture; or a clear reason if it was cancelled or failed ("The payment was cancelled on your phone", "Not enough money in your wallet") with "Give again" or "Try again".

The member's number can be remembered on the phone, if they choose. While a gift is waiting, the app keeps its token so closing the app doesn't lose it. The app also keeps a local **Giving history** on the phone (up to 200 gifts, without storing the payer's number) so past receipts work offline and unfinished gifts can be checked or cancelled later; "Delete my information" removes the remembered number, any waiting gift and the giving history.

**Built in T22:** "Didn't get the prompt? Try again" sends a new prompt as a new gift, and says to enter the PIN only once. Pressing Give twice, or trying again after the answer was lost on the way back, reuses the same key, so the member is never charged twice. Failures read plainly ("There isn't enough money in your wallet. No money was taken."). When giving isn't open yet, the page says so and shows no form.

This is the app's first request that sends information to the server. The privacy page and Google Play's data-safety answers must be updated to say what is sent (the payer's number, the amount and an optional name) and why.

## Before release

Where each step stands (T23, 14 December 2026):

- **Privacy page and Play's data-safety answers:** done. `/privacy` on the website explains giving, and `mobile/RELEASE.md` has the answers for Play's form.
- **Google Play's payments policy:** checked. Tax-exempt donations must not use Google Play's billing system, so Lipila is the right route, but Google may ask for proof of the church's tax-exempt status. The owner keeps the church's registration and any ZRA exemption letter ready (`mobile/RELEASE.md`, step 7). If Play refuses, the Give screen opens a secure web page instead, with no other change to this design.
- **Sandbox run:** ready, waiting for the owner's Lipila sandbox account. Its **test** key goes in through the secure form, never in chat, and `python manage.py lipila_sandbox_check --phone <number> --branch <slug> [--payout-to <number>]` runs a K1 gift and a K1 payout against the sandbox (it refuses to run against the live service). Succeeding, failing, cancelled and missing-webhook gifts, forged webhooks, payouts and changed wallets were already tested end to end against a stand-in for Lipila (T19 to T22 reports).
- **On a real phone:** the Give page in the debug APK, including the receipt picture in the share sheet.
- **A live test** with small real amounts on all three networks before members see the feature.
- **The Lipila live account** in the church's name, and its live key in Render.

## Tasks

| Task | What |
|---|---|
| T19 | Backend: gift fields, the Lipila client, starting a gift, the webhook and the status checks |
| T20 | Backend: branch wallets and daily payouts, with every safeguard above |
| T21 | Dashboard: the Giving section |
| T22 | App: the Give screen and receipt |
| T23 | Privacy page, data-safety answers, the Play policy check and the sandbox run |

Each task is built on its own branch, reviewed, tested and merged into the working branch; nothing goes to master without the owner's "Yes, push to master".
