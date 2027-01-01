---
paths:
  - "generateFacts.js"
  - "generateProfiles.js"
  - "animeCatalog.js"
  - "factSources/**"
  - "facts/**"
  - "public/facts/**"
  - "src/shared/utils/facts.js"
  - "src/shared/utils/outsideFacts.js"
  - "src/shared/utils/looks.js"
  - "src/shared/utils/packStats.js"
  - "src/shared/services/factPack.js"
  - "src/shared/services/anilistClient.js"
  - "src/shared/hooks/usePackBackfill.js"
  - "src/games/aniquiz/**"
---

# Fact packs

Every other game derives its answer key on the device from the profile; "who directed this" is
not derivable, so **the answer ships with the question.** `generateFacts.js`
(`npm run generate:facts`) writes `public/facts/pack-vN.json` behind `index.json`;
`shared/services/factPack.js` loads it; `shared/utils/facts.js` holds every pure part. AniQuiz
is the main reader (`src/games/aniquiz/CLAUDE.md`). The pack covers ~680 shows, so a missing
entry is normal, never a failed load (`factsFor` falls closed on an empty key list).

## Keys and assembly

- **A pack key is the SAME fold a profile keys on** — `franchiseTitleKey`, `characterNameKey`,
  re-exported through `facts.js` so generator and app cannot drift. "Only shows this room
  imported" is then a Set lookup at draw time, and nothing is regenerated to change targeting.
  `anilistId` is provenance only: identity is never id-based (ListManager's old ids and
  AniList's share no space).
- **Franchises group by AniList relations, exactly as an import does** (`toListEntry` +
  `groupIntoFranchises`, keyed on the canonical season's title) — folded titles split Re:Zero,
  Komi and Food Wars. A top-level `aliases` map sends each member title to the canonical key;
  `resolveShowKey` is the lookup, used by AniQuiz's `buildContext` and `packStats.js`.
- **Assembly is first-write-wins, per field.** `collect` emits each group's canonical season
  first, then by air date, and groups best-ranked first; last-write-wins once left Attack on
  Titan saying WIT 2013 beside MAPPA 2022 facts. "Per field" lets a later season fill gaps.

## What AniList supplies

- **Staff is paged** (`allStaffEdges`, `factSources/anilist.js`) while a credit is missing, at
  the SAME 20 per page (25 would skip entries 21–25), up to 15 pages, roles matched trimmed
  (`"Music "`). Credits match through `STAFF_CREDITS`/`pickCredit` in `facts.js`: a qualified
  credit ("Director (eps 1-199)") only when no plain one exists, and "Animation Director", "ADR
  Director", "Director of Photography" never match. "Script" is not series composition.
- **`popularityRank`** (1 = most popular) is pricing data, not clue material; a show without one
  is *obscure*, never *unknown and therefore easy*.
- **Stats** (`popularity`, `averageScore`, `startYear`, `showFavourites`, folded by
  `summarizeGroupStats` so they mean what an import's do) repair old profiles via `packStats.js`:
  `usePackBackfill` runs from AniRank's, AniTune's and AniFake's setup screens and lobbies only
  (never the hub — players who never open them never fetch the pack), fills only ABSENT show
  stats, and fills character `favourites` when stored 0 too (`?? 0` makes 0 ambiguous).
  `profileFingerprint` counts both, or a repair never reaches a room. Episodes are not
  backfilled: the pack's is one season, a profile's is summed. `duration` IS (AniRank's
  watch-time axis), because it is per episode on both sides; the fingerprint counts it
  separately, since it arrives on profiles that already had every other stat.
- **`supportingIn`** (favourites ≥ 1000, four per show) sits beside `appearsIn`, which still
  means MAIN — the cast clues say "main character".
- **`episodeTitles`** (pack-v6): `{ n, title }` from `streamingEpisodes`, parsed by
  `episodeTitlesFrom` ("Episode 8 - Frieren the Slayer"; placeholders dropped, one per number),
  at most `EPISODES_PER_SHOW` (8: the first, the last, six spread between) — the pack is one
  download, and a long-runner has hundreds. One season per franchise: the first member in emit
  order that has any. Fetched by a separate batched query (`EPISODES_QUERY`, fifty ids a
  request, cached `anilist-episodes-v1-<id>.json`, a miss as `[]`) rather than a MEDIA_QUERY
  field, which would have re-versioned every media cache. Coverage is whatever AniList links a
  streaming site for (nearly always Crunchyroll): 422/680 shows at v6. A film's entry takes none:
  its first member with titles is a related series, so Re;surrection carried Code Geass's. Some
  Crunchyroll titles carry an arc or numbering ("Icon - The Battle for Trost (7)", "Stage 01 -
  ") or are only numbers ("Page. 3"); the whole list was read on 2026-12-02 and those are
  trimmed or suppressed in `overrides.json` (its `_why` lists them).
- The catalog is the top 1000 by popularity. When a query changes, its cache files get a new
  suffix (`-v4`), so old fields can never be silently reused.

## Outside sources (v5, v7)

Only for fields AniList lacks. Each is a file in `factSources/` handed `collect()`'s groups,
looked up **by AniList id, never title** (DeepGHS, which has no ids, is the guarded exception below), and appended after AniList's rows — first-write-wins
means it can only fill a gap, never create a subject. What a response MEANS lives in
`outsideFacts.js`, with tests; adapters are network and cache. Both services filter on
**User-Agent**, which Node's `fetch` does not send, so the adapters set one (and do not share
AniTune's browser client). Caches are per id (`animethemes-v2-<id>.json`,
`wikidata-origin-v1-<id>.json`, `anilist-source-<id>.json`). The generator prints its coverage
figures every run, because a quiet drop from a source that is not ours looks like success.

- **`themes`** (AnimeThemes, matched through its AniList "resource"): `{ type, song, artists? }`,
  ≤ 4 OPs and 2 EDs, canonical season first; `artists` is absent when no performer is linked,
  which rules a song out of who-sings-it clues only. A **dub** group ("English Version - 4Kids")
  is dropped; a Japanese broadcast variant ("BD Version") is kept but ranked after the main
  sequence. Versions of one song count as ONE (`songKey`) and keep the plain title, or a clue
  offers a song beside its own remix. A null `sequence` reads as 1.
- **`serializedIn`, `originalPublisher`** (Wikidata, CC0; Jikan was refused as an unlicensed MAL
  scrape): the query climbs part-of-the-series first (season items lack "based on"), and reads
  the MAGAZINE's publisher, since a manga's own list is every licensee worldwide (light novels:
  Japanese publishers only, which yields the imprint). A work attaches only when its type
  matches AniList's `source`; a value the source contradicts itself on is dropped.
- **`originalYear`** comes from the source work's own AniList entry, not Wikidata, which was
  wrong in every checked disagreement; Wikidata is a fallback, and AniQuiz refuses a source year
  later than the premiere.

- **`looks`** (v7, characters; DeepGHS's Anime Character Index on Hugging Face, MIT, built from
  Danbooru tags, credited in the hub's Credits): `{ hair?, eyes?, glasses }`, one or two colour
  ids a trait from `shared/utils/looks.js`'s vocabulary (shared with the validator, AniQuiz and
  AniOut). One file, downloaded once and pinned to a dataset revision
  (`factSources/deepghs.js`, cache `deepghs-characters-<rev>.json`). **The one source matched
  by NAME** — it has no AniList ids — so `looksFor` demands three things: the name (word order
  ignored, long vowels shortened), the series (a copyright matching a romaji or English title
  of a show the character is in; `meta.groups[].titles`, `meta.cast`), and no clash with
  AniList's gender; at least `MIN_POSTS` tagged pictures, and two matches that disagree are
  dropped. Only colour and glasses tags are ever read (the site is adult-heavy). 685/2948
  characters at v7. **The matches were read by hand on 2026-12-02 and mistakes still got through**
  (Kanade Tachibana's blue hair, found in play; hair and eyes were read again on 2026-12-28, and the
  doubtful ones checked against AniList portraits). What DeepGHS gets wrong is
  co-occurrence — an animal, mascot or object takes the hair of whoever it is drawn beside
  (Pochita "blonde", Celty "glasses"), Krillin and Gohan come out blonde from Super Saiyan art
  — and those are corrected, or `looks: null`, in `overrides.json` (its `_why` lists them). An override
  replaces the whole `looks`, so it repeats the parts that were right. Skipping
  characters with no AniList gender would catch some, but also drops Inuyasha and Hange.
- **Looks are checked against the show's own Fandom wiki** (`factSources/fandomLooks.js`, 2026-12-31):
  where the wiki states colours and none is the pack's or near it (`checkLooks`), that trait is
  dropped. The wiki never supplies a colour, and saying nothing changes nothing. What went is in
  `facts/looks-dropped.json`, to read after a run; overrides still win.

The dub, variant and null-sequence rules came from a comparison against MyAnimeList's API
(2026-10-18, comparison only — nothing from MAL ships).

## Overrides, the loader, Node

- **`facts/overrides.json` is applied AFTER generation**, so a regeneration never clobbers a
  correction; a `null` suppresses a wrong fact. It holds Wikidata's wrong magazines, moved web
  serials and AnimeThemes' slips (misspelt titles, soundtrack pieces filed as OP1 — not a rule,
  since most uncredited first openings are real). Override theme arrays are built by running
  `themesFromAnimeThemes` over the cached records minus the bad entries, so caps and order match.
  The manifest's `facts` count moves only when an override fills or suppresses something.
- **Only an override changed? `npm run generate:facts -- --overrides-only`.** It rewrites the live
  pack under the next number and fetches nothing. Every run takes the next number itself, because
  `firebase.json` has browsers keep a pack, a cast folder and a stills folder for a year (Hosting's
  own hour until 2026-12-31): the name must move with the content. The `index.json` manifests and
  `/assets/` stay on the hour, since Hosting answers a missing file with `index.html`. It cannot undo an override that was taken out: that needs a full run.
- **The loader takes two fetches on purpose:** `index.json` is small and fetched `no-store`, the
  pack it names is immutable and cached hard, so a data fix is a new pack file plus one line of
  `index.json` — no rebuild. A bundled JSON `import()` would also be parsed by every player who
  never opens the game. Old packs are deleted: nothing asks for one by name.
- **`facts.js` carries explicit `.js` extensions** (and `franchise.js`'s import of
  `./ranking.js`), because the generator imports it under plain Node.
- **Both generators import `anilistClient.js`** (Node-safe despite its header) rather than
  hand-rolling a throttle — a copy is how a rate-limit fix reaches two callers out of three.
  AniList answers a request with **no `Referer`** with a 403 saying the API is "temporarily
  disabled due to severe stability issues": a bot filter, not an outage. `REFERER` in
  `anilistClient.js` fixes it (a no-op in the browser, which sends its own).
- A cold-cache run takes hours (staff paging on films); a warm one is quick and fully offline,
  **and reprints old numbers**: the caches never expire. `npm run refresh` is how data gets newer
  (`scripts/refresh-data.js`, logic in `shared/utils/factRefresh.js`): `--refresh` lays today's
  scores, popularity and favourites over the cached answers, fifty shows a request, and asks every
  source again about shows unfinished (or under 60 days finished) when they were cached. A failed
  request keeps the old answer, never drops the show. Then casts, stills, popular art and names. It
  prints what changed, stops if any count falls by over 5%, and never commits or deploys.
  A wiki that cannot be read keeps its last verdicts, read from `facts/looks-dropped.json`.
  **GitHub runs it on the 1st of every month** (`refresh-data.yml`) and opens a pull request from the
  branch `data-refresh`. "Ship the data refresh" means: read the pull request (shows gone, requests
  that failed, colours dropped), `git fetch origin data-refresh && git cherry-pick FETCH_HEAD` on top
  of main, `/ship`, then `git push origin --delete data-refresh`, which closes the pull request. If the
  cherry-pick conflicts, somebody regenerated since: abort it and run the workflow again.
  `FACTS_CACHE_DIR` points a worktree at the main checkout's cache.
- **Wikidata** (`query.wikidata.org/sparql`, generator only): needs an identifying
  `User-Agent`, kills queries past 60s (hence 40 ids a batch — the season → series path is the
  expensive part), and is POSTed to because the query outgrows a URL.
