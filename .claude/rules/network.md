---
paths:
  - "src/shared/services/**"
  - "src/games/*/services/**"
  - "src/shared/hooks/useAutoRefreshList.js"
  - "src/shared/showGuess/**"
  - "src/shared/components/Portrait.jsx"
  - "src/hub/HubScreen.jsx"
  - "src/hub/HubScreen.test.jsx"
  - "src/hub/everyGame.test.jsx"
  - "src/shared/testing/hub.js"
---

# What the app requests, and from where

The root `CLAUDE.md` holds the rule — **local play touches no third-party network** (no
`.env.local` → `firebaseEnabled` false, `ensureInitialized()` never called). This file is what
that rule allows, and the exceptions to it.

## External clients

Each documents its own limits and quirks in its header: AniList
(`src/shared/services/anilistClient.js`, ~30 requests/min), AnimeThemes
(`src/games/anitune/services/animethemesClient.js`), Kitsu and MyAnimeList
(`.claude/rules/list-import.md`) and Wikidata (`.claude/rules/fact-packs.md`).

## What local play may request

Same-origin static files only (`/facts/`, `/casts/`, `/stills/`, fonts, `/art/`, `/sounds/`, and `/version.json` in a
production build),
plus portraits and covers from AniList's CDN as `<img>` tags: the player's own imported ones
(the wall of covers behind every screen included, `PosterWall.jsx`), popular shows' for a visitor
with no list (`src/hub/popularArt.js`), and in an "Any popular show" pool (AniFrame, AniTune, AniRank, AniGuess, AniFake;
`src/shared/showGuess/popularPool.js`) the packs'.

## The five exceptions

- **AniTune**: its songs come from AnimeThemes even on one device (`src/games/anitune/CLAUDE.md`).
- **AniFrame**: its episode stills are Kitsu's (`media.kitsu.app`, added with Caden's OK 2026-12-26) and
  Crunchyroll's images, loaded as
  `<img referrerPolicy="no-referrer">` (`src/games/aniframe/CLAUDE.md`).
- **The hub's background list refresh**: re-reads a list imported BY USERNAME from its own site
  every six hours while the hub is open (`useAutoRefreshList`, `.claude/rules/list-import.md`).
  A profile with no saved account sends nothing.
- **Friends**: a device with a friend, a group, a request or a friend code stays connected to the arcade's own
  Firebase from the menu, local games included, and says it is online. It never says which local
  game. A device with none connects to nothing (`.claude/rules/friends.md`).

- **A signed-in player's save**: read from the arcade's own Firebase each time the menu comes up, and sent a few
  seconds after a change, local games included. Google itself is contacted only from the sign-in dialog. A
  device nobody signed in on sends nothing (`.claude/rules/accounts.md`).

Not an exception, because it is online play: the Friends page's "Join a room" reads one room's `game` from
Firebase, only when a player presses Join (`services/roomLookup.js`, which loads the SDK then).

## The test that pins it

`src/hub/HubScreen.test.jsx` and `everyGame.test.jsx`: their `fetch` stub (`serveOnlyOwnFiles`,
`src/shared/testing/hub.js`) fails every URL except `/facts/` and `/stills/`.
A new request from the hub's startup path fails it — add it here as an exception only as a
decision, never to make the test pass.
