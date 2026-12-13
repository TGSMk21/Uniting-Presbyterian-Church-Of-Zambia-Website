# T22 Report: The app's Give page

## What changed

### `mobile/`
- `src/lib/giving.js` (new): phone numbers and networks, amounts, the key, the calls to the church's server, plain failure reasons, the receipt text, and what is kept on the phone.
- `src/lib/receiptImage.js` (new): the receipt drawn as a picture, then shared through the phone's share sheet (which also offers saving it), or downloaded in a browser.
- `src/screens/Give.jsx` (new): the form, waiting and the result.
- `src/App.jsx`, `src/lib/navigation.js`: the Give page opens on top like Favourites, and Back closes it.
- `src/screens/Home.jsx`: the Give card under the greeting, with a navy edge (red is kept for "today" and "live").
- `src/screens/Pages.jsx`: the Give row in Settings. "Delete my information" now mentions a remembered number. The profile page no longer says the app "only" uses the branch.
- `src/design/app.css`: the Give page's styles, from the app's existing colours and spacing.
- `tests/giving.test.mjs` (new): 14 tests.
- `DESIGN.md`: the Give card and page.

### Elsewhere
- `docs/design/GIVING.md`, `FEATURES.md`: T22 built, and what it does when a prompt doesn't arrive.

No backend changes: the app uses T19's addresses as they are.

## Found and fixed while testing
- **The network didn't show while waiting.** Lipila reports it only once the payment is done, so the app now shows the one worked out from the number.
- **The receipt picture** had empty space under it, and "Save as a picture" wrapped onto two lines on a 390px phone. It's now "Save picture".

## Checks
- App: 155 tests pass, eslint is clean, and the production build succeeds. The Give page loads on first use (9 kB gzipped).
- Phone-sized browser run of the built app (390px, touch), against the backend on Postgres and the stand-in Lipila: 35 of 35 pass.
  - The card sits under the greeting, and the branch is the member's own.
  - An empty form says what's missing. The fee comes from the server and is rounded up to the ngwee. The network is recognised from the number (Airtel and MTN).
  - A project gift goes through with the member's name. The receipt shows the reference and transaction ID, and saves as a picture.
  - The number is remembered only when asked.
  - The same amount again within minutes asks first, then goes through.
  - When the server's answer is lost and the member tries again, there is still one gift.
  - A failure reads "There isn't enough money in your wallet. No money was taken."
  - With no answer, "Didn't get the prompt?" appears after a minute, and Try again sends a new prompt.
  - Closing the app while waiting and reopening Give picks the gift up again. Back closes the page.
  - Settings has the Give row. "Delete my information" removes the number and the waiting gift.
  - On a 360px phone in dark mode there is no sideways scroll, and every control is at least 44px tall.
  - When giving isn't open, the page says so and shows no form.
- Not yet tried on a real Android phone or with Lipila's sandbox (T23). That covers the share sheet with a picture, which only runs on the phone.
