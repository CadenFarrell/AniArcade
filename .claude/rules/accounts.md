---
paths:
  - "src/shared/utils/accountSave.js"
  - "src/shared/services/account*.js"
  - "src/shared/services/connection.js"
  - "src/shared/components/Account*.jsx"
  - "src/hub/online.js"
  - "src/hub/WelcomeModal.jsx"
  - "database.rules.json"
  - "smoke/account.smoke.test.js"
---

# Accounts: optional Google sign-in

So a cleared browser, a new phone or a new web address does not lose everything (settled with Caden
2026-12-27). Playing never needs one. Usernames are a later piece of work.

- **The first sign-in LINKS Google to the anonymous user**, so the uid and all that hangs off it stay.
  A second device is refused (`auth/credential-already-in-use`) and becomes the account's user.
- **The account wins on a second device**, after a warning if there is anything there to lose. Combining
  the two was turned down: nobody had played yet, so there was nothing to rescue.
- **Only from the menu, the Friends page and the welcome, never a room**: the uid can change under it.
  The page reloads when it does.
- **The pop-up opens straight from the tap.** `prepareSignIn` loads Firebase when the dialog opens, or
  phones block the window. Opening the picker loads nothing (`AccountRow` reads one key).

## The save

`saves/{uid}/revs/{part}` and `saves/{uid}/data/{part}`, by plain web request (`databaseUrl`), so saving
never holds one of the 100 free connections. The design is the header of `utils/accountSave.js`.

- **A new storage key a player would miss goes in `PARTS`**, and must be written through `storage.js`,
  whose `onWrite` starts the save. Not saved on purpose: pins, everything under the gear, recent deals and rooms, which
  are the device's.
- **Nothing is sent while `restoring`**, which survives a reload: a new phone would save its emptiness.
- **Changes from another device land only on the plain menu** (`accountHub.calm`): anything else holds a
  copy it would write back. `reloadProfiles` refreshes `ProfileProvider`'s.
- **Two offline devices merge** (`mergePart`): every game, the higher of each count, the profile used last.
- **The rules take `rev + 1` or nothing**, and both halves in one write.

## Leaving

Sign out saves, then empties the device; if the save fails it asks first. "Delete my account" asks Google
again (Firebase refuses an old sign-in), takes down everything online, and leaves the device its own data. It writes `closed/{uid}` last, without which
the rules refuse to delete saved games (`results.md`: they never change). Shared games stay in
other players' lists under a uid with no name.

## Test games

There is no way to remove a game or reset a record in the app, on purpose (Caden, 2027-01-01). Play tests in a
separate browser profile or a private tab, never signed in: it is another player, so no stats or boards move.

The way in stays with the profile (the picker and the Friends page), not in the gear's Settings, which also opens
mid-game, where signing in is not allowed (Caden, 2027-01-01).

## Setup, outside the repo

Google must be on in Firebase's console (Authentication, Sign-in method), and each address the app is served
from listed under Authorized domains. The window names `VITE_FIREBASE_AUTH_DOMAIN`,
`aniarcade.web.app` since 2027-01-01 (an older copy of `.env.local` brings back `aniguess-a08f7`); to change that, first add
`https://<domain>/__/auth/handler` to the Google client's redirect addresses. A custom domain needs all three,
plus the MAL proxy's `ALLOWED_ORIGINS`.

The smoke suite covers all but the pop-up itself, which needs a real browser and a real account.
