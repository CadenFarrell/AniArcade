---
paths:
  - "src/shared/components/ListImport.jsx"
  - "src/shared/components/AnimeSearch.jsx"
  - "src/shared/components/ListManager.jsx"
  - "src/shared/services/listSources.js"
  - "src/shared/services/anilist.js"
  - "src/shared/services/importGroups.js"
  - "src/shared/utils/anilistFormat.js"
  - "src/shared/utils/listImport.js"
  - "src/shared/utils/profileMerge.js"
  - "src/shared/utils/franchise.js"
  - "src/shared/utils/castPaging.js"
  - "src/shared/utils/castPackFormat.js"
  - "src/shared/services/castPack.js"
  - "src/shared/services/castCache.js"
  - "src/shared/services/anilistClient.js"
  - "src/shared/services/listRefresh.js"
  - "src/shared/services/listRefreshPass.js"
  - "src/shared/utils/listRefresh.js"
  - "src/shared/hooks/useAutoRefreshList.js"
  - "generateCasts.js"
  - "workers/**"
---

# List import and sources

## Any tracker, one profile shape

A player imports from **AniList, MyAnimeList, Kitsu, or a MAL-format export file**, and every
game works from any of them, in a room where each player used a different site.
`ListImport.jsx` is the screen, `services/listSources.js` the network half,
`utils/listImport.js` the pure half.

**Another site only ever says WHICH shows; everything else comes from AniList.** Each source
reduces to AniList or MAL ids, `fetchMediaByIds` (`anilist.js`) hydrates them via `id_in` /
`idMal_in` in pages of 50, and every path builds entries with the same `toListEntry`
(`anilistFormat.js`), then the unchanged import (`groupIntoFranchises`, the checklist, the
character fetch, `mergeAnimeIntoProfile`). So **no game or room hook knows sources exist**. The
obvious alternative fails silently: every cross-player match is by fold, and MAL's data does not
fold to AniList's (other English titles, "Last, First" names, scores out of 10) — a MAL player
and an AniList player would share no shows, and nothing would look broken.

- Shows AniList has no entry for are **counted (`unmatched`) and shown**, or a shorter list reads
  as a failed import. Kitsu prefers its `anilist/anime` mapping, then `myanimelist/anime`.
- **MyAnimeList's API sends no CORS headers** (none on any response, 405 on preflight), so
  `workers/mal-proxy` — a one-route Cloudflare Worker, client id as a secret — answers with MAL
  ids and statuses only. With `VITE_MAL_PROXY_URL` unset the MAL tab asks for the export file,
  and an unreachable proxy offers the file from the error screen. Kitsu needs nothing.
- **Where a list came from is `listSource: { site, username? }`** via `listSourceOf`. Older
  profiles carry only `anilistUsername`, still read (and written for AniList), not migrated.
  `anilistImportedIds`/`anilistImportSettings` keep their names because they are still true after
  hydration. Every Refresh gates on `canRefreshList`, so a file profile or a MAL profile with no
  proxy never offers a refresh that would only open an upload box.

## Why an import is fast, and what keeps it correct

An import used to be ~35 serial AniList requests 2.2s apart — a minute or two for a 300-show
list, the slowest thing in the arcade. **Getting a profile onto another device is importing
again** (backup codes were tried and removed: `.claude/rules/profiles.md`), so this is the path
that has to be quick. Five pieces, each measured or tested:

- **The limiter (`anilistClient.js`).** AniList's 30/minute is a FIXED window (measured
  2026-10-26): spend it up front, four in flight, and wait only on a 429 until the
  `X-RateLimit-Reset` it names. **CORS hides `Retry-After` from the page** (`Number(null)` was
  0, so a 429 retried instantly) — every header goes through `headerNumber`.
- **Fifty shows a request** (`CHAR_BATCH_SIZE`), through one `Page(media(id_in:))`. **Never one
  aliased `Media` a show:** AniList counts each against the 30 a minute (measured 2026-12-29), so
  the old batches of 27 spent the minute on about 30 shows. A batch it finds too complex is
  halved, not fatal.
- **Paging stops at the cap** (`utils/castPaging.js`): page 1 of every season, then deeper pages
  only while one could still change the franchise's top 60 by favourites (the unseen-edge
  bound against the 60th's floor). One Piece read 12 pages to keep 60; it now reads 3.
  `castPaging.test.js` pins that the kept casts are IDENTICAL to paging everything, across
  seeds and settings — and it found a real bug doing so: `mergeCharacterEdges` took "MAIN,
  else first seen", so a character's survival depended on page ORDER; it now takes the best
  role any season gave. Exact except at a favourites tie with the 60th.
- **The cast pack** (`public/casts/`, `npm run generate:casts`, ~1500 most popular finished
  shows): a PRE-FILLED PAGE CACHE, copied into `anilist.js`'s `pageCache` before paging, so the
  paging and the filter cannot tell it from a live fetch, and any page it lacks is fetched live
  — stale or missing, an import is still right, only slower. Generated at the loosest settings
  (threshold 0, not main-only), which is deep enough for every setting. Pages are compact
  (`utils/castPackFormat.js`: name pre-resolved through `preferEnglishName`, bio pre-trimmed
  only where `trimDesc` is idempotent on it, CDN prefix stripped). Airing shows are left out
  (their casts still grow). Regenerating takes minutes; a new `vN/` replaces the old. Not
  precached by the service worker (an import needs AniList anyway).
- **The device cache** (`services/castCache.js`): every live page in IndexedDB for 30 days,
  never localStorage (the profiles' quota). Order: memory → pack → IndexedDB → network.

The progress bar counts FRANCHISES (the ticked rows), and the list fetch has its own Cancel.

## Re-imports repair saved characters

**`addOrBackfillCharacter` is the only way a re-import repairs a saved character** — before it,
any already-stored folded name was skipped and frozen at its import vintage. It follows
`backfillStats`' rule (fill absent fields, never overwrite, `== null` so a real `0` counts) and
returns a NEW object, because `mergeAnimeIntoProfile`'s `[...a.characters]` is shallow and the
objects are still the ones `ProfileProvider` holds in state.

Repairs count as `updatedChars`, apart from `addedChars` — "+0 characters" reads as a failure.
`classifyImportGroups`' `'stale'` state (every member fetched, no saved character carries
`favourites`) makes the checklist suggest those shows. Key it on **none** of the cast having it,
never "any lacks it": a fetch returns MAIN plus SUPPORTING above the favourites threshold, so a
minor character can never be filled and "any" would re-suggest the show forever. After a repair,
`preferred` falls through to `favourites` only when portrait and genres tie, so an older copy can
still win across players.

## Another account asks first; a list can be replaced

Any username used to merge into the open profile, silently, and became the account it refreshed from
(Caden's own list, 2026-12-29). Now `ListImport`'s `choose` step comes before the fetch whenever the
profile has shows and `sameListAccount` says the account is not its own (a file, or a profile with no
saved account, always asks). It compares with `base`, so "New profile" folding onto a saved name asks too.

- **Replace** imports onto `startListOver(base)`: no shows, no coverage, no saved account; the name,
  chosen character and import options stay. Nothing is saved until Done. "Replace my list" offers it for
  the same account too, the repair for a list that is already mixed.
- **Add** leaves the profile's own `listSource`, `anilistUsername` and import options alone, and does not
  stamp the refresh, since that account was not read. With no saved username, the new one is saved.
- Lobbies have no single-show editing on purpose (Caden): replace there, delete one show on the list page.

## The background refresh

**Every saved profile with a refreshable account re-reads its list on its own**
(2026-11-30, Caden's calls: every profile, six hours, a notice, no off switch).
`hooks/useAutoRefreshList.js`, called once in `HubScreen`, checks on mount, on the tab coming
back into view, on `online`, and when a game closes; it runs each profile whose stamp in
`aniarcade_list_refreshed` is `AUTO_REFRESH_MS` old, main profile first, ONE AT A TIME (they
share the limiter). `services/listRefresh.js`'s `fetchListUpdate` is the one-tap Refresh minus
the dialog: the same fetch, grouping and `classifyImportGroups` preselection, at the profile's
own `importSettingsOf` filters. Nothing new costs the list fetch alone. The pass loop is
`services/listRefreshPass.js`, imported on demand: the feature put ~1 KB on a hub startup
budget that had 1.3 KB left (119.52 of 120 KB with the split, 2026-11-30). What holds it correct:

- **Merged at commit, into `getProfile(id)`** (the provider's `profilesRef`), never the copy the
  fetch started from — a show deleted or a face picked during the wait would be undone. A
  profile deleted or pointed at another account meanwhile drops the result.
- **An open `ListImport` (`holdImportOpen`) drops the result and clears the stamp**: the dialog
  saves from the profile as it was when its import began, so it would silently undo a
  background write that landed first.
- **Stamped when the try settles, success or failure, never on a cancel** — a bad username or a
  429 waits six hours rather than retrying each focus, and StrictMode's remount (which aborts)
  costs nothing. A manual import stamps too. The stamps are their own key, never a profile
  field, which would move `profileFingerprint` and republish into rooms on every try.
- **Nothing starts under a game** (`paused`); the notice (`refreshNotice`, a `Banner` pinned
  low) waits for the hub and clears when a game opens. Failures say nothing.

A deleted show stays deleted (its ids are still covered), except one that airs a new season
(`'partial'`), the manual path's gap too. `PrivacyModal` says this in a sentence.

## Nothing on a list is typed in by hand

A made-up character had no portrait, `favourites` or id — the tiles skipped it, AniFake's fame
ranked it unknown, the pack could not cover it, and nobody else could recognise it. So shows come
from `AnimeSearch.jsx` (AniList `searchAnime`, added through `importGroups.js`'s
`buildImportedAnime`, the same cast fetch and filter as `ListImport`) or an import. A cast is not
editable (the tracker is where a list changes, then Refresh). The one edit is **deleting a whole
show**, because an update only ever adds (starting the whole list over is "Replace my list", below). Hand-made entries already saved stay, and so does every
reader of their shape (`CharacterReveal`'s hair and ability rows); don't add a hand-entry or
cast-editing path back.

## APIs and the proxy

- Kitsu (`kitsu.app/api/edge`, JSON:API, no auth, `Access-Control-Allow-Origin: *`):
  `filter[userId]` on `library-entries` with `include=anime.mappings`, following `links.next`.
  Users are looked up by `filter[slug]`, then `filter[name]` — plenty never set a slug.
- MyAnimeList, through the worker only: `/v2/users/{name}/animelist` with `X-MAL-CLIENT-ID`, one
  request per status (MAL's filter takes one); a 403 (private) and a 404 both become "not found".

```bash
cd workers/mal-proxy
npx wrangler dev --port 8788            # local; needs MAL_CLIENT_ID in .dev.vars
npx wrangler secret put MAL_CLIENT_ID   # one time, from myanimelist.net/apiconfig
npx wrangler deploy                     # then set VITE_MAL_PROXY_URL and rebuild
```

`wrangler` is a devDependency (like `firebase-tools`, so not bare on the PATH) and runs on
Workers' free tier, which takes no card.
