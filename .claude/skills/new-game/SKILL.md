---
name: new-game
description: Add a new game to AniArcade end to end — the folder, the menu entry, rules.js and its two hooks, settings, the rules sheet, results and history, the playtest strategy, the smoke test and the docs. Use when asked to build, add or scaffold a new game. Args, the game's id and title (e.g. "anidraft AniDraft") and, if decided, its pitch.
---

# Add a new game

A game touches about a dozen places, and the rules for each live in different docs. This
skill is the ORDER and the checklist; the docs it names hold the rules. Read each named doc
when you reach its step — do not work from memory of another game's file, which is how the
first seven games drifted apart.

The reference game is the most recent one in `src/hub/registry.js` (AniAct as of writing):
`git log --stat --grep='Add <Title>'` on it lists every file a new game touched, shared ones
included. Copy its SHAPE, never its code.

## 0. Pin the spec first

CLAUDE.md's working agreement applies: one round of questions before building. Settle how a
round plays, who sees what (that decides `state/` vs `secrets/` vs `assignments/`), player
counts, what ends a match, what is scored, the settings, and what the game reads from a
profile (and what it does when a stat is missing — `CLAUDE.md` "Profiles and identity").
Check `GAME_IDEAS.md` for an existing write-up of the idea.

## 1. Menu entry and identity

- `src/games/<id>/index.js`: the descriptor `{ id, title, kana, blurb, shortBlurb, accent, players,
  available, Component, howTo }`. `players: { min, max? }` is the count on the hub tile, as plain
  numbers (importing `rules.js` here would pull the game into the hub's bundle). **`Component: lazyGame(() => import('./<Title>Game'))`**, never a
  static import (root `CLAUDE.md` "Hub and game registration"; mechanics in
  `src/hub/CLAUDE.md`). `kana` is katakana only — the font is cut to that block
  (`.claude/rules/styling-assets.md`; `kanaText.test.js` fails anything else).
- One line in `src/hub/registry.js`'s import list and `games` array.
- **Accent:** every accent is spoken for. A new game gets a new DECORATIVE ink in
  `src/index.css`'s `@theme` (comment: why this hue, its nearest existing ink, both contrast
  ratios) as TWO values, the fill `--color-pop-x` (≥ 4.5:1 under `text-paper`) and the text
  `--text-color-pop-x` (≥ 4.5:1 on `surface-2`), then one entry in
  each accent map: `shared/ui/accents.js` (both maps), `shared/ui/Badge.jsx`,
  `shared/ui/Wordmark.jsx`, `shared/components/Lobby.jsx`,
  `shared/components/OnlineIdentityCard.jsx`. `git grep -n "magenta:"` finds them all.
- Nothing to draw behind it: `Backdrop` hangs the player's own covers, seeded by the game's id and redrawn each visit.
- The title's big word (after "Ani") must differ from every other game's
  (`shared/utils/splitTitle.test.js`), and the roster must not leave a lone tile on a tablet
  or wider (`src/hub/boardLayout.test.js` — if it fails, that is a decision for the user).

## 2. The cover and the two modes

- `<Title>Game.jsx` is a mode picker built from `shared/components/ModePicker.jsx`, with the
  tagline in `copy.js`. Never copy another game's picker.
- `LocalGame.jsx` and `OnlineGame.jsx` are thin view-routers holding a `view` string and
  rendering dumb screens from `components/`. `OnlineGame.jsx` wraps every screen in
  `RoomShell`'s `shell()`, with `seats` (the ids dealt in) so a late joiner is told they sit out.
- A refresh must not lose a one-device game: `LocalGame` uses `useSavedRound` + `ResumePrompt`, the
  round hook takes `{ resumed, onProgress }`, and the game is a row in `src/games/resume.test.jsx`
  ("Resuming a one-device game" in `.claude/rules/shared-screens.md`).
- Screens are built from the shared pieces in `.claude/rules/shared-screens.md` — keep
  their headings and button words, which the playtest bots read.

## 3. rules.js — all game logic

`src/games/<id>/rules.js`: pure functions, no React, storage or network, each taking a slice
of state and returning `{ patch }` (plus `next` / derived values). Turn order, scoring and
phase changes live here and nowhere else. Cover it with `rules.test.js` (pure, node). A
deal or other big pure piece gets its own module and test (`deal.js` in the reference game).

## 4. The two hooks over the same rules

- `hooks/use<Thing>Round.js` — local, `useState`.
- `hooks/use<Thing>Room.js` — online, configuring `shared/hooks/useRoomCore.js` with
  `storageKey: '<id>_online_room'`, `playersPath`, `initialState`, `normalizeState`.
  **Read `.claude/rules/online-rooms.md` first.** It decides what goes in `state/` and
  what in `secrets/` / `assignments/` (picked by WHO must not see it), the normalize-at-
  every-entry rule, readiness gates over the active roster, one-shot keys, and the
  departure-reconciliation effect that stays per-game. A hook that lists fields instead of
  spreading `core` must pass `handoff: core.handoff`.
- A lobby that reads a profile's list calls `useRepublishProfile`
  (`.claude/rules/profiles.md`).

## 5. Settings

`prefs.js` with one `DEFAULT_PREFS` literal (it IS the schema) + `prefs.test.js`, and ONE
settings card rendered by both setup and the lobby. Adding an option touches four places:
`.claude/rules/settings-cards.md`.

## 6. The rules sheet

`howTo.js` exporting `HOW_TO = { goal, players, sections: [{ title, items }] }`, built from
`rules.js` and `prefs.js` constants so a retuned number reaches it (reference: the newest
game's `howTo.js`). `src/hub/howTo.test.js` fails a game without one or one printing
`undefined`.

## 7. The final results

- The FINAL results screen calls `useRecordResult(descriptor.id, players, winnerIds,
  { places, scores })` once — never a between-rounds screen (`.claude/rules/play-history.md`).
- Online, the final results' `shell()` call passes `{ nextGame: true }`
  (`.claude/rules/online-rooms.md`, "Next game").
- The final results carry `Awards`: a `<thing>Awards` function in `rules.js` (the reference game's is `actAwards`), five good and five roasts,
  built on `shared/utils/awards.js` (`.claude/rules/shared-screens.md`, the awards section;
  `hub/awards.test.js` checks every game from its source). The same ten titles go on the
  descriptor as `awards: { good: [...], roasts: [...] }` (the trophy page's award collection);
  the same test fails a descriptor whose list differs from `rules.js`. And
  `awardMeanings.js` beside it, default-exporting `{ [title]: 'what it takes' }` for all ten
  (the collection shows it when a chip is tapped; the test fails a missing or stale title).
  Not on the descriptor: that is in the hub's startup bundle.

## 8. Tests outside the game folder

- `<Title>Game.test.jsx`: a component test — `// @vitest-environment jsdom` docblock and
  `vi.mock('shared/services/firebase')` (`.claude/rules/testing.md`).
- `playtest/strategies/<id>.js` + its line in `playtest/strategies/index.js`. Without one
  the playtest fails on purpose. Internals: `playtest/CLAUDE.md`.
- `smoke/<id>.smoke.test.js` driving the real online hook per simulated device
  (`smoke/CLAUDE.md`).
- The registry-wide tests pick the game up by themselves (`everyGame.test.jsx`, `HubScreen.test.jsx`,
  `howTo.test.js`, `boardLayout.test.js`, `splitTitle.test.js`, `kanaText.test.js`,
  `playHistory.test.jsx`, `RecordScreen.test.jsx`).

## 9. Docs

- `src/games/<id>/CLAUDE.md`: the design notes — what a round is, why the rules are what
  they are, the room's node choices, anything a later change could re-break.
- Root `CLAUDE.md`: nothing, unless the game's folder name differs from its id (as AniWave's
  `wavelength/` and AniTag's `categories/` do) — then add it to the "Each game's design notes"
  sentence's list of exceptions.
- `.claude/skills/playtest/SKILL.md`: add the id to the description's list of game ids.
- `README.md`: one row in the games table.
- `GAME_IDEAS.md`: remove or mark the idea as built.

## 10. Verify, in this order

1. `npm run gate`: lint, tests, build and size (the hub budget: a game that leaks into the
   startup bundle fails here).
2. `npm run playtest -- --game <id>` (local layer, in the background).
3. Commit and ship with `/ship`. The push runs the new game's smoke file and its online and
   browser playtest layers on GitHub (`.github/workflows/playtest.yml`). A new game
   touches `rules.js` and `hooks/`, so `/ship` waits for the smoke job before deploying.
   A failure in the NEW game's smoke file or playtest is real; replay it locally by seed.
