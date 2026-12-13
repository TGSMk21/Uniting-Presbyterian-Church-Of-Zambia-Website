# T22: The app's Give page

**Design:** `docs/design/GIVING.md` ("The app").

## Scope

- **Ways in:** a Give card under the greeting on Home, and a Give row at the top of Settings. The tabs and top bar are unchanged.
- **The form:** the branch (the member's own by default), tithe, offering or one of the branch's projects, the amount (K20, K50, K100, K200 or their own), their Mobile Money number (the network is worked out from it), an optional name, and whether to remember the number. The total comes from the church's server: "Gift K100.00 + fee K2.50 = K102.50", and the button reads "Give K102.50".
- **Waiting:** "Check your phone and enter your Mobile Money PIN", with the amount and network. The app asks the server often at first, then less often. After a minute: "Didn't get the prompt? Try again".
- **The result:** a receipt with the reference and the network's transaction ID, shared as text or saved as a picture; or a plain reason with "Try again".
- **Safe to repeat:** one random key per set of details, so pressing Give twice, or trying again after a lost answer, never starts a second gift. The server asks before the same amount is given again within minutes.
- **On the phone:** a waiting gift's token only, so closing the app doesn't lose it, and the number only if the member chose to remember it. "Delete my information" removes both.

## Not in scope

The privacy page and Google Play's data-safety answers (T23). Trying it with Lipila's sandbox and on real phones (T23).

## Done when

The app's tests, lint and build pass, a phone-sized browser run of every path passes against the backend and a stand-in Lipila, and the branch is merged into `claude/phase-5-dashboard-gxzpfx`.
