---
paths:
  - "firebase.json"
  - ".firebaserc"
  - "hosting/**"
  - "database.rules.json"
  - ".env.local.example"
  - "workers/**"
  - "smoke/**"
---

# Firebase: hosting, deploys, the emulator

Moved from the root `CLAUDE.md`, which keeps only the pointer. `/ship` reads this before a
hosting deploy.

```bash
npx firebase emulators:start --only database,auth --project demo-aniguess
npx firebase deploy --only database    # database.rules.json
npx firebase deploy --only hosting     # dist/ — run npm run build first
```

**Who says yes.** Hosting deploys run unprompted as part of `/ship`, once CI is green. Database
rules and the MAL proxy (`npx wrangler deploy`) wait for Caden's OK every time: a bad hosting
deploy is undone by the next one, but bad rules open or lock everyone's rooms at once and the
proxy is shared. `.claude/settings.json`'s `ask` rules raise that prompt, and
`settings.local.json` allows exactly `npx firebase deploy --only hosting`. So spell the commands
as above: another spelling (`hosting:aniarcade`, no `--only`) is not pre-approved.

The CLI is `firebase-tools` in devDependencies, not a global install, so a bare `firebase`
in a shell is "command not found". npm scripts are the exception — they put
`node_modules/.bin` on the PATH, which is why `test:smoke` can call it bare.

The arcade lives at **`aniarcade.web.app`**, a second Hosting site in the Firebase project
`aniguess-a08f7` (a project ID can never change, so the console, the database
`aniguess-a08f7-default-rtdb` and the old site's address keep the old
name). `firebase.json`'s `hosting` is a list of two: `aniarcade` serves `dist/`, and the
project's original site `aniguess-a08f7.web.app` 301s every path there from
`hosting/old-address/` (renamed before release, so nothing was stranded). The bare `/` needs
its own redirect rule — `/:path*` does not match it, and the placeholder page served instead
would drop an invite link's query, which a redirect keeps. One deploy updates both. A new
origin the app is served from must also be in the MyAnimeList proxy's `ALLOWED_ORIGINS`
(`workers/mal-proxy/wrangler.toml`), redeployed, or that import breaks there,
and set up for Google sign-in (`accounts.md`). The proxy's own
commands are in `.claude/rules/list-import.md`.

**The security headers in `firebase.json` are on `aniarcade` alone** (2027-01-01). Google sign-in loads a
frame from `/__/auth/` on `aniarcade.web.app`; Hosting leaves our headers off its own `/__/` pages, which is
what lets localhost frame it too. Never
add `Cross-Origin-Opener-Policy: same-origin`: it cuts the sign-in window off. Which scripts may run is a tag
in the built page (`sw/scriptPolicy.js`, which says why): a new outside script, or an inline one added in
the browser, must be allowed there or it silently does not run.

`.env.local` (copied from `.env.local.example`) holds the `VITE_FIREBASE_*` config. When
pointing at the emulator, `VITE_FIREBASE_DATABASE_URL` must use the `-default-rtdb`
suffixed namespace — the wrong namespace connects to a rules-less database instead of the
one your rules were deployed to.
