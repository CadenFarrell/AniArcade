# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Working agreement

**Ask everything in one round before building, then build the whole thing.** Any task, however
small, starts with the questions needed to pin the spec — an assumption made silently at the
start becomes work that has to be thrown away and redone. This sets *when* a round happens,
not how big it is: a one-line tweak earns one question, not a padded set of four.
If the request already settles everything, skip the round and build. For infra, config or
tooling, the safe-default rule below applies instead.

Use option menus only for genuinely concrete alternatives (2–4 of them); ask open design
questions — "how should X behave?" — in plain prose, because a menu forces a pick before the
mechanics are on the table. Both can go in the same round.

After the answers land, run to completion: no approval gates, no progress check-ins. If an
ambiguity the round missed turns up mid-build, stop and ask rather than guess — but treat that
as evidence the opening round was too thin.

## Decision & Clarification Style
- When I give you 2 or more unrelated tasks or a list of ideas at once, automatically group them into safe, independent lanes (flagging shared-file or deploy conflicts), use subagents/worktrees where appropriate (one or two at a time: the laptop is short on memory), and ask one round of questions for the first lane before building.
- If I give you a new feature, a batch of sizeable tasks, or changes touching database rules, CI, or deploy setup while we aren't in Plan mode, pause and remind me to switch to Plan mode (Shift+Tab) before editing any files. Remind me once; if I say go ahead, continue without it.
- Before the first file edit in a session, check for another live Claude session in this repo (`ListAgents`) and for uncommitted changes this session didn't make (`git status`). If either turns up, work in a git worktree (`.claude/rules/worktrees.md`), unless the task is to continue those uncommitted changes, which a new worktree won't contain.
- When a choice has real trade-offs, include a plain-English breakdown (no jargon):
  1. A 2-sentence comparison of the options.
  2. Why the recommended option fits best.
  3. The worst-case downside of the main alternative.
- For unclear infra, config, or tooling questions, pick the safest non-destructive default, state assumptions in one line, and only pause for explicit approval on database rules or MAL proxy deploys (Hosting goes out unprompted), branch merges/rebases other than `/ship`'s own worktree steps, or removing, skipping or weakening a test.
- When you finish a task or batch of tasks, end with a short plain-English status checklist: what is Done (with proof it passed), what is Still Pending or needs my action, and anything you Skipped.
- After shipping a visual or gameplay tweak, end with the single URL or screen I should click through to verify it.

## Commands

```bash
npm run test:smoke    # online hooks vs the Firebase emulator (starts and stops it; runs on GitHub per push)
npm run generate      # regenerate seedProfiles.js from AniList (Node script)
npm run generate:facts # regenerate the fact pack in public/facts/ (Node script)
npm run generate:casts # regenerate the cast pack in public/casts/ (Node script, a few minutes)
npm run generate:stills # regenerate AniFrame's episode stills in public/stills/ (Node script)
npm run generate:popular # regenerate the art a visitor with no list sees (src/hub/popularArt.js)
npm run generate:names # regenerate who is family-first (src/shared/utils/familyFirst.js) and who is spelled shorter in English (shortNames.js)
npm run refresh       # all of the above but seedProfiles, brought up to date, then what changed (up to an hour). GitHub runs it monthly and opens a pull request: "ship the data refresh" is in fact-packs.md
npm run gate          # lint, build, size and the tests this change can break (-- --all: every test)
npm run size          # the hub's startup budget, over dist/ (run npm run build first)
npm run knip          # unused files, exports and dependencies, across app, bots and scripts
```

CI (`.github/workflows/ci.yml`) runs `npm run lint`, `npm test`, `npm run build` and
`npm run size` on every push and pull request, on Linux, the tests dealt to three machines beside
the rest. That makes the filesystem **case-sensitive** there, unlike
this Windows checkout, so an import whose casing is off passes here and fails in CI (the
`kanaText.js` story in `.claude/rules/styling-assets.md` is the same trap the other way round).

**The slow suites run on GitHub, not the laptop** (`.github/workflows/playtest.yml`, since
2026-12-17): the smoke suite and every playtest layer on each push (only the games the push
reaches since each layer was last green) and nightly (everything, if anything changed). Caden does not want to wait on
hour-long shells, so **never run the online or browser layer, a full sweep or the smoke suite
locally** unless asked or replaying one failure; locally run only the local layer for the
game being worked on (`npm run playtest -- --game <id>`, a few minutes). Anything over a
couple of minutes goes in the background, never a foreground wait: no `sleep` or `until` loop
on a log or a run either, since a background command's exit already wakes Claude. Waiting on
GitHub is `node scripts/ci-wait.js [CI|Playtest] [--job smoke]`, in the background; it needs
no token and prints each failure with its replay command.

**An advisory hook checks a file after the `Edit` or `Write` tool changes it**
(`.claude/hooks/check-edit.mjs`, PostToolUse in `.claude/settings.json`): ESLint errors and an
import whose casing only Windows forgives, in `src/`, `playtest/` and `smoke/`; and in `src/` the
styling "nevers" below (`min-h-screen`, `text-white`, `white/N`/`black/N`, emoji, a game
imported statically). It never blocks: the edit has happened, and its findings come back to
Claude to fix. It skips `scripts/`, `sw/`, `workers/` and the root files, and never sees a file
changed from the shell: `npx eslint <file>` covers those. In a worktree it uses that worktree's own config. It loads ESLint from a bundle it builds once per install. `node
.claude/hooks/check-edit.mjs --all` sweeps the tree after a rule there changes. Lint also
carries `eslint-plugin-jsx-a11y` for `src/**/*.jsx`; where a rule meets deliberate code
(focus moved on purpose, the combobox's unfocused options) it is off or disabled in place with
the reason beside it. `knip.jsonc` says why each exception stands.

The `typescript` devDependency (5.x) is there for Claude Code's TypeScript LSP plugin alone:
nothing imports it and the project has no `tsconfig`, but `typescript-language-server` needs a
`tsserver.js`, which the global TypeScript 7 (the native port) does not ship. Keep it.

Three project skills cover the repeated procedures: `/new-game` (every place a new game
touches, in order), `/ship` (green gate, own-hunks commit, push, CI, deploy only what
changed) and `/find-art` (human-made art: where to look, licences, editing tools).

`npm test` is vitest (config in `vite.config.js`'s `test` block): a `.test.js` is a pure module,
a `.test.jsx` a component test that needs a `// @vitest-environment jsdom` docblock and a
`vi.mock('shared/services/firebase')` (vitest loads `.env.local`, which is production). The
traps behind both are in `.claude/rules/testing.md`.

**Run tests only when a change can break them.** A change whose every path ends in `.md` runs
nothing — no tests, lint or build, mid-work or at `/ship` (nothing lints, builds or fs-scans a
`.md`; CI skips those pushes too). While building code, don't rerun after each edit — the edit
hook already lints what it covers as it is written. When a piece is done, run only what it touches
(`npx vitest run src/games/<game>`, or the shared module's own `.test.js`), once. CI runs the
full suite on every push, and nothing is deployed until it is green. So `/ship`'s gate leaves out
the other games' own tests when only one game changed (`playtest/core/affected.js`); shared code,
config or any doubt still runs them all. The full output is long, and every retry reads it again.

`smoke/` is the online half (`npm run test:smoke`), kept out of `npm test` on purpose; how
its harness simulates one device per player is in `smoke/CLAUDE.md`. Never `await` an
`act()` that might not resolve: it holds every React update in the process.

Playtest bots (`npm run playtest`, or `/playtest`) play every game through the real screens and
find buttons by their words: a renamed heading or button needs a matching change in
`playtest/strategies/`, and a new game needs a strategy. Commands and internals:
`playtest/CLAUDE.md`. Read `playtest-report/summary.md`, never `index.html`.

Firebase is `npx firebase` (a devDependency; bare `firebase` works only inside npm scripts).
Deploying goes through `/ship`: Hosting unprompted, database rules and the MAL
proxy only on Caden's OK. Worktrees (shared `node_modules`, one emulator per machine, branches on
hold): `.claude/rules/worktrees.md`. The two Hosting sites, the emulator's database namespace and
`.env.local`: `.claude/rules/hosting.md`.

## Architecture

### Hub and game registration

`src/hub/registry.js` is the entire arcade menu. A game is a folder under `src/games/`
whose `index.js` default-exports a descriptor (`{ id, title, kana, blurb, accent,
players, available, Component, howTo }`) plus one line added to that array. `Component` receives a single
`onExit` prop and owns everything from there.

**`Component` is always `lazyGame(() => import('./<Game>Game'))`, never a static import.**
Everything else on the descriptor is the menu and stays eager; the game's code downloads on
demand, so the hub paints after ~100 KB gzipped instead of the whole arcade's ~300 KB. A new
game that imports its component statically pulls itself — and anything only it uses — back
into the hub's startup bundle: the edit hook flags it as it is written, and `npm run size`
(`.size-limit.js`, in CI; it counts whatever the built `index.html` loads first, and its header
holds the budget's history) fails the build.

**The budget is an alarm for accidents, not a target** (Caden, 2027-01-01). While it passes, don't
mention it, and don't bend a feature to save bytes: what the first screen draws may load at the
start, and anything else goes in `onDemand.js`. When it fails, look for an accident first (a game or
Firebase pulled in), then move out what the first screen doesn't need, and if it is still over,
raise it by up to 5 kB, log that in the header and tell Caden in one line afterwards. Ask only when one
change needs more than that.

The hub's own rarely-opened views and dialogs load on demand too (`src/hub/onDemand.js`). The mechanics (idle preload,
the loading screen, the reload-not-reset error) are in `src/hub/CLAUDE.md`.

Each game's top component (`<Game>Game.jsx`) is a local/online mode picker built from
`src/shared/components/ModePicker.jsx` (**never copied from another game's file**), which delegates
to `LocalGame.jsx` or `OnlineGame.jsx`: thin view-routers that hold a `view` string and render
dumb screens from `components/`. Its cards are named "Play on this device" / "Play online"
because the tests and bots find them by those words. The cover, tiles and `ArcadeMark`:
`src/hub/CLAUDE.md`. A new game: `/new-game`.

**Every game ships a rules sheet: `howTo: () => import('./howTo')`**, whose `HOW_TO` is built
from the game's own `rules.js` and `prefs.js` constants, so a retuned number reaches the sheet
by itself. `hub/howTo.test.js` fails a game without one, or one printing `undefined`. Change a
game's rules, check its sheet.

### rules.js — the central invariant

`src/games/<game>/rules.js` holds all game logic as pure functions: no React, no storage,
no network. Each takes a slice of round state and returns a `{ patch }` (sometimes plus
`next` view / derived values) for the caller to apply however its persistence layer works.

Every game pairs two hooks over that one `rules.js`, both in `games/<game>/hooks/`: a
local one backed by `useState`, and an online one backed by Firebase RTDB. Same rules,
two persistence layers.

This is what keeps turn order, scoring, and phase transitions from drifting between local
and online play. **Change game behaviour in `rules.js`, not in the hooks** — and the
`*.test.js` files that cover it are the reason it stays testable without a DOM or a
network.

**Each game's design notes are its `src/games/<game>/CLAUDE.md`** (AniWave is `wavelength/`,
AniTag `categories/`), which loads only when Claude works in that folder. Read the relevant one
before changing a game's behaviour from shared code, where it will not load on its own.

### Online rooms (Firebase Realtime Database)

**The room lifecycle is `shared/hooks/useRoomCore.js`, not per-game.** A game's online hook
configures the core and adds only its own rules bindings and its departure reconciliation
(its options and what it owns: `.claude/rules/online-rooms.md`).

All games share one `rooms/{code}` namespace (codes are app-wide, 5 chars, no `0/O/1/I`):
`createdAt`, `open`, `memberUids/{uid}`, `claims/{playerId}` and `state/`, which every member
reads in full. **Anything a player must not learn goes in a sibling node, never `state/`** —
`assignments/{playerId}` (hidden from its owner) or `secrets/{playerId}` (only its owner reads),
picked by *who must not see it*, a choice whose two mistakes are both silent. RTDB drops empty
objects/arrays and the nulls in an array, so every room hook normalizes at every entry point
before `rules.js` sees state. Every readiness gate counts the *active* roster
(`usePresence`/`rosterSnapshot`, a 20s grace in server time), or one closed tab wedges the room.

**Read `.claude/rules/online-rooms.md` before touching any room data.** It loads with the room
hooks, `rules.js`, `database.rules.json` and `smoke/`, and holds the node table, the
hidden-role lessons, one-shot keys, the RTDB traps, presence, room deletion, invite links and
"Next game" (a host takes the whole table from a room's final results into another game's
room: `shared/utils/handoff.js`, one `state/next` node in the old room). A new game opts in
with `{ nextGame: true }` on its final results' `shell()` call.

The shared screens every game is built from — `SetupLayout`/`StartBar`, `Lobby`,
`PlayerSlots` and `portraitsFor`, `Results`, and the in-round pieces (`Handoff`, `PlayerRow`,
`RoundHeader`, `ResultImpact`, `SpeechBubble`, `PlayerFace`) — are in
`.claude/rules/shared-screens.md`. Build a new screen from them, never from another game's
file, and keep their headings and button words: the playtest bots read them.

### Play history

Every finished game is a line in `aniarcade_history`. Each game's FINAL results screen calls
`useRecordResult(gameId, players, winnerIds, { places, scores })` once — never a between-rounds
`RoundEnd`, which would count a game several times. Ties, solo tables, team wins, the online
scope and the head-to-head: `.claude/rules/play-history.md`. **Achievements** (lifetime
milestones and award tallies, `aniarcade_achievements`) are written by that same call and by
`Awards`, so no results screen does anything extra; same file.

### Saved games

Every finished ONLINE game is kept once in RTDB, by device id and place, never by name:
`results/{uid}/{id}`, saved from `RoomShell`. Every shared scoreboard adds up those same games with
one scoring (`placePoints` in `night.js`). `.claude/rules/results.md`.

### Friends

A friend is another DEVICE that may see this one online and join its room: `friends`,
`friendRequests`, `friendCodes` and `status` in RTDB, through `services/friends.js`, which connects
only on a device with a friend, a request or a code. Any lobby can invite the ones who are online
(`gameInvites`), and an invite never covers a turn. `.claude/rules/friends.md`.

### Groups

Friends whose online games together add up to one board: `groups`, `groupInvites`, `playerGroups` and
`groupResults` in RTDB. In only by accepting, no codes; a game counts if everyone in the group at that
time played. "Save this group?" comes up on final results. `.claude/rules/groups.md`.

### Accounts

Google sign-in is optional and keeps the same uid; signed in, profiles, history, achievements, settings and
player-made lists are saved in `saves/{uid}`. A new storage key a player would miss goes in `PARTS`
(`utils/accountSave.js`). `.claude/rules/accounts.md`.

### Crash reports, feedback, wake lock

Crash reports and feedback are write-only RTDB nodes sent through `shared/services/reports.js`.
That file imports Firebase **dynamically**, so the hub's bundle carries no SDK:
`.claude/rules/reports.md`. `shared/hooks/useWakeLock.js` (one call in `HubScreen`) keeps the
screen on while a game is open, because a locked phone drops a room connection the way a
closed tab does.

### Game settings

Every game's options are one `DEFAULT_PREFS` literal in `games/<game>/prefs.js` — it **is**
the schema — stored in the one arcade-wide key `aniarcade_game_prefs`, and each game has one
settings card rendered by both its setup screen and its lobby. Adding an option touches four
places, listed with the rest in `.claude/rules/settings-cards.md` (loads with `prefs.js` and
the settings, setup and lobby files).

### Recent deals

`shared/utils/recentDeals.js` remembers what each game dealt lately on the dealing device
(never room state). It is a **preference, never a filter** (`preferFresh`, or a rank penalty),
because a small shared list is exactly where a filter would leave nothing to deal. Repeats
WITHIN a match are each game's own state. A HIDDEN character is remembered only once revealed
(`shared/hooks/useRememberDealt.js`), and drawn from at least `HIDDEN_FRESH_MIN` fresh ones or from
everybody, so what was dealt lately never gives an answer away. The file's header has the rest.

### Profiles and identity

Player profiles (name + anime list + characters) live in localStorage under
`aniguess_profiles`, shared by every game — a historical name: **never rename it**, or every
saved profile is orphaned. **Components use `useProfileStore` (`src/shared/context/profileContext.js`),
never `useProfile()` directly**, which writes storage and re-renders nothing else.

**What a profile stores is narrower than what the import fetches** — read the stored-fields
table in `.claude/rules/profiles.md` before relying on a field. The stats are **absent, not
null,** on profiles imported before them, and a character's
`favourites` is written `?? 0`: anything that ranks or filters by them must treat missing as
"not eligible" and say so on screen. Online, the room holds a *copy* of each profile, and a
lobby that reads a list calls `useRepublishProfile`. Names (Ash/Satoshi, and
Light Yagami/Yagami Light) are shown the device's chosen way, online the host's (same file).
Identity is by folded name, never id
(`characterNameKey`, `profileIdFromName`), so no screen gets a "type your name" box and
nothing on a list is typed in by hand. The two layers, the room copy, auto-seating and why
ids do not line up: `.claude/rules/profiles.md`.

### List sources: any tracker, one profile shape

AniList, MyAnimeList, Kitsu or a MAL-format file all produce the same profile shape: another
site only says WHICH shows; everything else is hydrated from AniList, so no game or room hook
knows sources exist. The details — and why building from MAL's own data silently breaks a
mixed room — are in `.claude/rules/list-import.md`.

### Fact packs: the answers a profile cannot derive

`public/facts/` serves a generated pack (`npm run generate:facts`) of answers a profile cannot
derive. AniQuiz reads it, AniPeek's hint cards fall back to it, and AniRank, AniTune and
AniFake read its stats only through `usePackBackfill`. A missing entry is normal, never a failed load, and a pack key is the same
fold a profile keys on (`franchiseTitleKey`, `characterNameKey`). Versions, outside sources,
`facts/overrides.json` and AniList's no-`Referer` 403 are in `.claude/rules/fact-packs.md`.

### Network

**Local play touches no third-party network** (no `.env.local` → `firebaseEnabled` false,
`ensureInitialized()` never called). Keep it that way: it requests same-origin static files and
AniList CDN images, with five named exceptions (AniTune's songs, AniFrame's stills, the
background list refresh, friends, a signed-in player's save). What is allowed, the exceptions, the external
clients' limits and the test that pins it: `.claude/rules/network.md`. Adding a request from
anywhere else is a decision, not an edit.

### Offline: the service worker

A production build ships `/sw.js`, so local play works with no signal. It answers only for
the files it precached and `/assets/` chunks, never another origin, and never caches an HTML
answer to a file request. The rest: `.claude/rules/service-worker.md`.

### Styling

Tailwind v4 with all design tokens in the `@theme` block of `src/index.css` — restyling
means editing values there, not sweeping components. Each accent has a fixed semantic job
(pink = primary/guessing/brand, purple = secondary/whose-turn, lime = yes/correct/ready,
red = no/wrong/destructive, amber = warnings/scores/timer, blue = asking); don't pick them by
vibe at the call site. UI primitives are imported from the `src/shared/ui` barrel (`Combobox`
and `NumberInput` from their own files: the hub never draws one, and the barrel is its startup bundle). The full
design system and its "nevers" are in `.claude/rules/styling.md`, which loads with any
`.jsx`/`.css` file (textures, type, art, the shell and sound: `.claude/rules/styling-assets.md`);
the edit hook flags the nevers as they are written.

### Generated files — don't read these

`seedProfiles.js` (from `npm run generate`; a console seed script, not an app module),
`public/facts/pack-*.json`, `public/casts/` (from `npm run generate:casts`; shape in
`shared/utils/castPackFormat.js`), `public/stills/` (from `npm run generate:stills`; shape in
`shared/utils/stillsFormat.js`), `src/hub/popularArt.js` (from `npm run generate:popular`), `src/shared/utils/familyFirst.js` and `shortNames.js` (from
`npm run generate:names`), `package-lock.json`, `.anilist-cache/` and `.facts-cache/` are
generated blobs of up to 1.7 MB with no architectural information. `.claude/settings.json`
denies reading them and `.ignore` keeps them out of repo-wide Grep/Glob; to look up one key,
`grep` the file by path from the shell. Never hand-edit them. For the pack's shape read
`shared/utils/facts.js`. The hand-edited files beside them are `animeCatalog.js` (the show
list both generators read) and `facts/overrides.json`.

## Conventions

Comments here explain *why*, and heavily so — most are hard-won API, Firebase, or
accessibility findings that would be re-broken without them. Match that density rather
than stripping it. ESLint treats unused vars as errors, with `varsIgnorePattern: '^[A-Z_]'`.

**Files over ~40 KB are read in parts, never whole:** Grep for the spot, then `Read` with
`offset`/`limit`. That covers `aniquiz/famousLines.js` and `clues.js` (whose own tool is
`node scripts/famous-lines.js`), the large `rules.js` files (`categories/`, `anifake/`) and
their `rules.test.js`.
