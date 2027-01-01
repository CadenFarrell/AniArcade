---
paths:
  - "src/shared/components/SetupLayout.jsx"
  - "src/shared/components/Lobby.jsx"
  - "src/shared/components/PlayerSlots.jsx"
  - "src/shared/components/PortraitPicker.jsx"
  - "src/shared/components/Portrait.jsx"
  - "src/shared/components/Results.jsx"
  - "src/shared/components/TablePortraits.jsx"
  - "src/shared/components/Handoff.jsx"
  - "src/shared/components/ResumePrompt.jsx"
  - "src/shared/hooks/useSavedGame.js"
  - "src/shared/components/PlayerRow.jsx"
  - "src/shared/components/RoundHeader.jsx"
  - "src/shared/components/ResultImpact.jsx"
  - "src/shared/components/SpeechBubble.jsx"
  - "src/shared/components/PlayerFace.jsx"
  - "src/shared/context/tablePortraitsContext.js"
  - "src/shared/utils/portrait.js"
  - "src/shared/utils/podium.js"
  - "src/games/**/components/*Setup.jsx"
  - "src/games/**/components/*Lobby.jsx"
  - "src/games/**/components/*Results.jsx"
  - "src/games/**/LocalGame.jsx"
  - "src/games/**/OnlineGame.jsx"
  - "playtest/strategies/**"
---

# Shared screens: setup, lobby, in-round and results

Build a new screen from these pieces, never from another game's file — every hand-copied set
(rosters, setup columns, shells) drifted. Their headings and button words are what the
playtest bots and tests find things by; keep them when touching any of them.

**Every setup screen and lobby is `SetupLayout.jsx`:** a `GameBanner` (a neon sign in the game's colour)
(`aside` carries the lobby's `RoomCode`), players left and
settings right (stacked on a phone), and a `StartBar` pinned to the viewport bottom with one
status line — what is ready, or the first thing that is not. A screen supplies `left`,
`right` and `start`; its warnings stay in its own `left`. `Lobby.jsx` draws what every lobby
shares (`RoomCode`, `PlayerRoster` with the game's `badgeFor` — omitted where nothing reads a
list — and "Change game" / "Suggest a game" under it, `LobbyImport`, and `LobbySettings`, the host's card or a guest's read-only copy); each lobby keeps its settings, gates and Start.

**Players are character-select slots** (`PlayerSlots.jsx`: `LocalRoster` locally,
`PlayerRoster` in a lobby). `portraitsFor` gives each player their best-known character that
nobody seated before them already wears — friends' lists overlap, and two slots in one face
read as one person seated twice. A player can choose the face (`PortraitPicker.jsx`, from the
slot — any seat locally, only your own online — or the hub's profile list): one `portraitKey`
(a `characterNameKey`) on the PROFILE, so it is the same in every game and travels into rooms
(`profileFingerprint` counts it). A choice beats an automatic face; two players choosing one
character leaves it with whoever sat first, and the other slot says "Taken by <name>".

- A local setup screen must swap the updated profile into its seated copies (`LocalRoster`'s
  `onUpdate`): those copies are what Start hands the game.
- Clearing back to Automatic DELETES the key — RTDB rejects a write carrying `undefined`.
- **Layout (Caden, 2026-12-01):** two across with a wide 3:2 face, "Add player" as a button in
  the Players heading (`onAdd`), and every per-player control behind a tap on the face
  or the name row under it, one button round both (`PlayerSlot`'s `menu`): "Options for <name>" opens a panel over the slot holding "Change
  character", "Add list" or "Update list" (by whether they have one) and "Remove". Square slots scrolled, and three
  across piled chips on small faces. A slot with ONE item (your own seat in a lobby that reads no lists) makes the
  face and name that button. The crown and AniGuess's drag grip stay on the face as `corner`, since they
  say something rather than do it. Shared items are `slotItems.js` (`chooseFaceItem`,
  `listItem`, `removeItem`), apart so the component file exports only components.
- The accessible names stay "Add player", "Remove <name>", "Add <name>'s list" / "Update <name>'s list", "Choose
  <name>'s character", now behind "Options for <name>" — a test or bot opens the face first
  (`chooseOnSetup` in `PortraitPicker.test.jsx`; the fallback bot never presses "options for").

**One name for bringing a list in: "Add my list"** (Caden, 2026-12-26; it was six buttons under
four names). It is a big button only where a player has NO list: the welcome, the profile picker,
the online create/join screen (games that read lists), a lobby (`LobbyImport`, whose `needed` is
false under "Any popular show"), the list page. With a list it is "Update my list", in the profile
and behind your own face in a lobby. Both open the one dialog, `ListImport`.

**The button that leaves a reveal is `HostNext`**, never a plain `Button`, on any screen online play
draws: `<HostNext readyKey={round} variant="primary" size="lg" onClick={onNext}>Next round</HostNext>`.
`readyKey` must differ between any two such screens of one game (`online-rooms.md`).
On a screen only local play draws, and on a between-rounds results bar, it is `NextButton`, which `HostNext`
is built on: **Enter presses it from anywhere**, after a short guard so the Enter that locked an answer
cannot skip the reveal (Caden, 2026-12-27). Never in setup, a lobby, a handoff or on "Play again".
A staged reveal wraps it in `CeremonyContext`, so Enter waits for the last thing to land.

**Every results screen is `Results.jsx`:** the screen's title ("Final Scores", "Reveal") is the
first heading with the game's name a line above it — the playtest strategies tell a results
screen by that heading — then a `Splash`, `Standings` with a face on every row, the game's
recap, and the replay in the same `StartBar`. The splash is the winner on a final screen
(`podium.js`'s `splitPodium`: a tie shares it, a table of one is "Finished", not "Winner"),
the round's best between rounds (AniGuess's `RoundEnd`, AniTag's round screen; neither in a one-round game), the fake on
AniFake's reveal, the best board on AniRank's. `ResultsLayout` takes the table in SEAT order
and shares portraits with `portraitsFor`, so a winner wears their setup slot's face
(`Portrait.jsx` draws both). The stamp's `stamp-in` is from-state, so reduced motion leaves it
stamped. Online, a FINAL results screen also carries the "Next game" card under the recap
(`NextGame.jsx`, slotted in by `RoomShell` — `.claude/rules/online-rooms.md`); its buttons are
"Play <Game> next" for the host and "Suggest <Game>" for anyone else, which the bots' fallback never presses. Above it sits the night's running score (`Night.jsx`'s `TonightCard`, a region named "Tonight")
with the host's "End the night"; that puts `NightChampion` ("Night Champion", "Keep the night
going") over the room on every device. The bots press neither button.

**Every FINAL results screen carries `Awards`** (never a between-rounds stop): superlatives
for good play and playful roasts of bad play. Each game derives its own in its `rules.js`
(`matchAwards`, `quizAwards`, `turfAwards`…, whose doc comment lists them) from what its match
log recorded. The house rules, settled with Caden (2026-11-05) and checked by
`hub/awards.test.js` from each game's source:

- **Five good and five roasts a game**, and the card shows two of each (`pickAwards`; a side
  that earned fewer gives its slots to the other), so it is neither a press release nor a pile-on.
- **Every title unique across the arcade.** "Butterfingers" in five games named none of them.
- **A moment over a count:** the detail quotes the character, clue, bet or answer ("Bet 1,200
  on the Daily Double — and lost"). A plain "most X" total stays only where the number is the
  joke ("Asked 23 questions").

`shared/utils/awards.js` holds the arithmetic: `tally`/`sumBy`/`longestRuns` per player, then
`clearLeader`/`clearBest` — **a tie drops the award** (never picked by seat) and a count has a
minimum, so one slip is not a "most". `award(title, player, detail, { weight, roast })`: `roast`
is the bad side, `weight` ranks within a side (~3 for the rare feats), and within each side the
card names someone new while it can. `Awards` also tallies what it showed into each profile's
achievements and carries the "Unlocked" card under itself (`.claude/rules/play-history.md`). A log field an award needs goes into the round's log line
and its normalizer — RTDB drops empties, and most normalizers rebuild from named fields — and
an award reads a line from before the field existed as "unknown", never as zero. Awards say
nothing a game hides: AniDraft's come from the tallies, never the ballots.

**From 1024px wide, a round is two halves** (`RoundSplit.jsx`, 2026-12-31): who is playing and what is
asked on the left, what to do about it on the right, stacked in the same order below that. Use it with
`<Screen width="split">` and `<StartBar width="split">`, in the local and online file alike. A whole-screen
handoff, and a round that fits one column (AniAct, AniChain's words), stays one column. Never let the last
thing in the left half be a button or a list the pinned bar can cover.

**Three short moments round a match** (Caden, 2026-12-31), all decoration:

- **The game's name, like a title card** (`matchCall.js`; "Ready? Go!" until 2027-01-01, dropped because most games open on setup): `useMatchCall()` in each `LocalGame`'s start (Start and Play again, never Resume), and
  `RoomShell` as a room leaves its lobby. Every game has it, and **a game
  that opens on a clock starts it as the card goes** (`utils/matchOpening.js`, 2027-01-01): online the first deadline is
  set `FIRST_CLOCK_MS` later in the room, never by waiting for the card, which each phone finishes at its own moment; on one device
  what opens waits out `callLeft()` (`LocalClock`, AniTune's `ClipPlayer`, AniFrame's cover). Its words are
  CSS, so no test or bot reads them.
- **The winner's takeover** (`Celebrate.jsx`; picked by Caden from six, 2027-01-01): `<Splash celebrate>`, on FINAL
  results only. They fill the screen for two seconds, then drop into their panel and confetti fires. It is the one
  decoration that takes a press, which ends it, since a press through it would hit a button nobody can see.
- **A lobby seat lights up** for somebody who joins while you watch (`PlayerRoster`).

**In-round, the faces are the thread.** `TablePortraits.jsx` shares portraits once (seat
order) for everything past setup — `RoomShell` provides it online, each `LocalGame` locally —
and `usePlayerPortrait(player)` looks one up by id, so a player wears one character everywhere.

| piece | is |
| --- | --- |
| `Handoff` | pass the device: the next player's portrait panel, which turns over like a card for each new player, name slab, the game's own button words; `compact` (face square beside the slab) where it sits inside a round screen (AniName, AniOut), or its button falls under the fold |
| `PlayerRow` | the table as a row of faces, NOW (purple, whose-turn) on the active one, score and a status mark under each |
| `RoundHeader` | the round's heading, a small tab ("Turn 3", "Song 2/10"), a hint, the clock inside it |
| `ResultImpact` | a right/wrong landing: speed lines and a ✓/✗ block for 750ms, plus its sound |
| `SpeechBubble` | a question or a name as a speech balloon |
| `PlayerFace` | one player's face at row size, beside (never instead of) their name, found by id |

- `PlayerFace` goes on rows only: never inside a sentence ("Liam got it!" — busy), never
  beside a character card (AniGuess's who-is-who), where a face — itself a character — reads
  as part of the answer.
- `ResultImpact` fires online only for THIS player's result and plays the sound itself, so
  frame and sound cannot disagree. It is aria-hidden and pointer-events-none: decoration over a
  screen that already says the result, never a layer that eats a tap.
- The bots read "<name>'s Turn", "Clues", "I'm X — show me", "Accuse <name>". A dimmed player
  dims their FACE, never the text, which axe flags under 4.5:1.

**`AloneScreen` ("Everyone else left") covers any online game whose other players have all gone**,
drawn by `RoomShell`: the room code, "See the scores", "Back to lobby", "Leave the room". No game
draws its own (`.claude/rules/online-rooms.md`). The bots press none of its buttons.

**Never `window.confirm`, `alert` or `prompt`** (`shared/hooks/noBrowserConfirm.test.js` fails
one): the browser's box looks pasted in, says "OK", and on a phone holds the room's updates.
Ask through `useConfirm()` (`{ ask, dialog }`, render `{dialog}` yourself):

- **Leaving a game is `PauseScreen`** (`kind: 'pause'`) — a full sheet in the open game's colour
  with ポーズ, "Keep playing" focused over the crimson leave. `HubButton`'s `confirm` (a message,
  or `{ title, message }`) asks with it; so do a room's Leave and AniTune's Back to setup. The
  bots press "Leave to the hub" in `exitToHub`.
- **Anything else is `ConfirmDialog`** — a delete, a reset, a host ending a round. Cancel first
  and focused; the confirm is `danger` unless `tone: 'primary'` (it destroys nothing).
- Both buttons say their action ("Delete Mia" / "Keep", "Abandon round" / "Not yet").
- **Never render the sheet inside a top-bar portal:** `TopBar`'s backdrop-blur makes it the
  containing block for `fixed` children. A confirm over another dialog renders BESIDE that
  `Modal`, not in its panel (the Modal root scrolls); Escape answers only the topmost dialog.
- Online, pass a `scope` (round + phase, or the seat) so a question the room has moved past is
  dropped rather than answered against the next round.

## The browser's back button

Chrome's back, and a phone's back swipe, press a way back that is already on the screen (Caden,
2027-01-01; they used to leave the site, mid-game too). `shared/hooks/useBrowserBack.js` has the levels:
an open dialog or panel, a step that loses nothing (`SAFE`), the Hub button's question, "← Back", the
hub. On the plain menu back leaves the site. `shared/services/browserBack.js` is the only file that
touches `history`, and its header says why it keeps four spare entries and when it adds them.

- **A new screen gets it from `Screen`'s `onBack`, `Modal`, `useConfirm` and `HubButton`.** A loose
  `GhostButton` that goes back takes `back={BACK.STEP}`; a panel closed by Escape calls the hook.
- **It never rewinds a round**, and mid-round or in a room it asks, and a second press leaves for the hub
  (only when back asked; a question a tap asked just closes). Don't give a mid-round quit button `SAFE`.
- A `Modal` with `closeOnBackdrop={false}` or not dismissible swallows the press. `ResumePrompt` lets it
  through (`backThrough`), since closing that one throws the saved game away.

## Resuming a one-device game

A refresh or a closed tab never loses a one-device game: `LocalGame` keeps it under
`<gameId>_session` (`shared/hooks/useSavedGame.js`, whose header has the contract) and
`ResumePrompt` offers it back over setup. Players are saved as ids. A game whose `LocalGame` is
one `game` object uses `useSavedRound`; one with a match round it (AniRank, AniFake, AniTurf) or
its own resume rule (AniTune, AniFrame) uses `useSavedGame`; AniGuess has its own older save and
only shares the prompt. The round hook takes `{ resumed, onProgress }`: it opens on the first and
calls the second from an effect after every change.

- **Never save who has the device in hand** (`holding`, `seen`, `readyFor`). Whoever refreshed is
  not whoever had it, so leaving it out is what brings a card or a ballot back behind its pass
  screen. How far the device has been passed is saved.
- **Clear by the final results, not after**, or a resumed finish is counted twice in the history.
- The Hub button's `confirm` is the hook's `leave`: it says "saved" only when the write stuck.
- A `deadlineAt` moves by the time away. A `LocalClock` just starts its turn again.
- `src/games/resume.test.jsx` closes and reopens every game, and a new game is a row in it;
  `npm run playtest -- --game <id> --chaos` makes every bot leave and come back.
