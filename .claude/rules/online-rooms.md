---
paths:
  - "src/shared/hooks/useRoomCore.js"
  - "src/shared/hooks/usePresence.js"
  - "src/shared/hooks/useOnline.js"
  - "src/shared/utils/presence.js"
  - "src/shared/utils/inviteLink.js"
  - "src/shared/utils/handoff.js"
  - "src/shared/components/NextGame.jsx"
  - "src/shared/context/inviteContext.js"
  - "src/shared/components/RoomSetup.jsx"
  - "src/shared/components/RoomShell.jsx"
  - "src/shared/components/Lobby.jsx"
  - "src/games/**/hooks/use*Room.js"
  - "src/games/**/OnlineGame.jsx"
  - "src/games/**/components/Online*.jsx"
  - "src/games/**/rules.js"
  - "database.rules.json"
  - "smoke/**"
---

# Online rooms (Firebase Realtime Database)

## `useRoomCore`, and what stays per-game

AniGuess and AniTune each grew their own room lifecycle first and the copies drifted; a game's
online hook now configures the core and adds only its own rules bindings:

```js
useRoomCore({ storageKey, playersPath, initialState, normalizeState, onExitRoom })
```

- `storageKey` — `<game>_online_room`, per-game so two games' saved rooms can't clobber
  each other.
- `playersPath` — where the roster lives under `state/`. Genuinely differs
  (`gameSession/players` in AniGuess, `players` elsewhere); the join transaction and the
  roster read both follow it.
- `normalizeState` — repairs what RTDB dropped, at the single point state enters the hook.

It owns codes, `memberUids`/`claims`/`open`, create/join/leave, the `onValue`
subscription, presence and the grace-window clock, `guard`/`bestEffort`, `patchState`, the
`once` one-shot, and host migration. What stays per-game is the
departure-reconciliation effect: noticing *that* someone left is generic, deciding what
their absence broke is not.

## The tree, and where a hidden value goes

Codes are app-wide — every game shares `rooms/{code}` — claimed by a `runTransaction` on
`rooms/{code}/createdAt`; 5 chars, no `0/O/1/I`.

```
rooms/{code}/
  createdAt              claim marker
  open                   accepting joins
  game                   the game's id, written once; anyone signed in may read it
  memberUids/{uid}       → playerId   (the membership check every other rule reads)
  claims/{playerId}      → uid        (stops two devices claiming one seat)
  state/                 what the whole room subscribes to (players, turn + score
                         state, presence/{playerId}, view/game phase)
  …                      a game may add its own sub-nodes alongside these
```

Every member reads `state/` in full, so anything a player must not learn goes in a sibling
node whose **security rule** — not a client check — hides it. Pick by who must not see it:

| node | read | write | for | used by |
| --- | --- | --- | --- | --- |
| `assignments/{playerId}` | everyone **except** the owner | everyone except the owner | a value about you that you alone must not learn | AniGuess (your character) and AniTag (your category), with everyone's picks for you beside it (`shared/utils/pickBoard.js`: one pick and one vote per player, never a shared slot the next writer wipes) |
| `secrets/{playerId}` | the owner **only** | any member | a value only you may learn | AniFake (your card), AniWave (target, `readroom`'s card — see its CLAUDE.md), AniTurf (the key, in both clue-givers' nodes), AniChain (the turn's card, in both givers' nodes), AniSketch (the drawer's offer and pick, dealt by the drawer's own device) |

**The rules know a seat by its claim as well as `memberUids`** (2027-01-01), since a device names its own
`memberUids` seat: a secret needs both, an assignment needs membership and not being its owner's device.
Nobody new becomes a member once `open` is false, or in a seat somebody has claimed
(`smoke/roomRules.smoke.test.js`).

`secrets/` write is any member, not "the host", because the host is a `state/` value the rules
cannot cheaply check and members are already trusted with `state/`. In AniTurf
**a clue-giver's own device DEALS the key** and hands the other one a copy, so no guesser's device
ever holds it — at the price that only a clue-giver's device can answer a guess, and the dealing
effect must wait for the first `secrets/` snapshot or it deals over the real key on every refresh
(`src/games/aniturf/CLAUDE.md`).

**A node nothing hides still belongs beside `state/` when it is written often**: AniSketch's `sketch/{gameNo}-{turn}` carries the drawing four writes a second,
which inside `state/` would re-fire every member's whole-room subscription. Its rules cap each
write's shape and size (`src/games/anisketch/CLAUDE.md`).

**Each row in the other node exposes the value to exactly the people it is hidden from**, and
the round would look normal: an AniTag category (known to the table, hidden from one) in
`secrets/` is readable by precisely that one. Ask "who is this hidden from" before reaching for
either — both mistakes are silent. (AniTag once used both rows; its "pick your own" mode, the
`secrets/` one, was removed for the table picking each player's category.)

What every `secrets/` consumer inherits from AniFake:

- **`useRoomCore`'s subscription never sees `secrets/`** (a sibling of `state/`): the game hook
  needs its own `onValue` on `rooms/{code}/secrets/{myPlayerId}` (`useRoom.js`'s
  `readAssignment` is the same shape).
- **Stamp each card, never clear between rounds.** A clear is N writes that can half-fail and
  leave the old answer readable; a stamp makes a stale card invisible with no write. Cards carry
  `forRound` and `forDeal` (a round can be re-dealt) and render only when BOTH match, because the
  two superseding writes arrive in either order.
- **Whoever computes the deal learns it.** With no server the host holds the answer in the
  clear; keep it out of React state and `state/` (AniFake's bounded `dealtRef`, `fakeRef`,
  `secretNamesRef` are in `src/games/anifake/CLAUDE.md`).

Hidden-role patterns, each argued in `src/games/anifake/CLAUDE.md` — read it before building
one: never hand the reveal to one device (each publishes only its own card once the vote
closes); a vote nobody may be seen casting is one shared latch, not a tally; when a rule cannot
be enforced where the state lives, make what it protects worthless; a re-deal creates common
knowledge the hidden role lacks, so publish the discard.

**A one-shot key must name whatever it happens once per.** `useRoomCore` clears
`reconciledRef` on a view *change*, so `once('runoff')` latches for the life of the `vote` view
— which is what caps the runoff at one. A phase that repeats without the view changing needs
the repeating value in the key (`redeal:${round}:${game.deal}`) or it fires once and wedges the
room. Host migration and the card check are the two such cases so far.

**A guest's lobby shows the host's settings, read-only** (Caden, 2026-12-26). The host's lobby
writes its whole settings object to `state/lobbySettings` as one JSON string
(`hooks/useLobbySettings.js`), and every lobby reads `settings` from that hook, so a guest's counts
and warnings are about the game being played, never their own saved options. Read off the raw
snapshot like `next`; a hook that names its fields passes `lobbySettings: core.lobbySettings`.
`LobbySettings.jsx` draws the card (`settings-cards.md`).

**Only the device that won the banking claim moves the room to the results.** When any device may
end a round, one transaction (`bankedAt`/`bankedRound`) picks who writes the totals, and the
winner writes them BEFORE the view. A loser that writes the view too can overtake those totals,
and the table sees results with the points missing; it waits on `useRoomCore`'s `viewLeft(from)`
and moves the room itself only when that gives up (the winner closed their tab in between).

## What a room downloads

Measured on the emulator (`playtest/core/dataUse.js`), against the free plan's 10 GB a month.
**The lobby is nearly all of it**: a table of four with 200-show lists (0.9 MB a profile) downloads
~18 MB before Start, a table of six with 50-show lists ~10 MB, and it grows in proportion to list
size. "Next game" makes a new room, so it pays for a lobby again; a rematch in the same room does not.

It was ~51 and ~34 MB until 2026-12-28, when joining and republishing ran a transaction on the whole
players list. **Write one seat, never the list** (`writeSeat` in `useRoomCore.js`, `utils/seats.js`):

- The slot is chosen first and checked inside the transaction: empty for a newcomer, still theirs for
  somebody seated. Anything else chooses again. `smoke/seats.smoke.test.js` joins three at once.
- A Start that shrinks the list under a join leaves a gap, so the core closes gaps before
  `normalizeState`. Slot numbers come from the RAW list only.
- `joinRoom` holds one listener on `state` until the hook's own takes over, so the room downloads once.
- 18 is near the floor. The database sends every write back to its writer, and a transaction's reply
  carries the value once more; only the second could go, for ~3 MB and a harder race.

**Players keep their identity between changes** (`createStateReader` in `utils/seats.js`, 2026-12-28).
Every change delivers the whole `state`, and rebuilding everyone's lists made one tap cost 70 to 470 ms
(four 200-show lists, production build, Chrome slowed 4x). Now it is 8 to 30, in all 17 lobbies and the
rounds measured. What keeps it so:

- `state.players` and `activePlayers` are the same arrays until a list or the table really changes. A
  second listener, on the players list alone, says when; it is attached after the room's own, which
  answers it, so it downloads nothing.
- A game's `normalizeState` works its players out from the raw players alone, never the rest of `state`.
- Never edit a player in place, and `useMemo` anything counted over whole lists in a lobby or its
  settings card, keyed on `active`/`players`. A new `{}` or `[]` per snapshot in the key undoes it.

After Start a device downloads 12 to 530 KB a game (AniTurf and AniDodge most, AniDodge up to
1.7 MB in one run), mostly `state/game`, which each move rewrites whole. Not yet checked against
the live server, which may send less than the emulator for the same write. Current figures: the
notices on any Playtest run.

## Outside `rooms/`: reports

(The READABLE nodes outside `rooms/` are friends', `.claude/rules/friends.md`, saved games', `results.md`, and
groups', `groups.md`.)

`reports/{crashes,feedback}/{uid}/{id}` and `reportGate/{uid}/{kind}` (`.claude/rules/reports.md`)
are **write-only**: no rule grants a read, so nothing in the app can
list them. A report is written in ONE multi-path `update` with its gate set to the server
`now`; the report's rule reads the gate's new value through `newData.parent()` ×4 (the
multi-path trap below is about `root`, which sees the old tree), and the gate's rule refuses
a stamp within 30s (crashes) or 60s (feedback) of the last. Every field is capped and
`$other` is refused, so a hand-made write cannot grow a report. `smoke/reports.smoke.test.js`.

## RTDB traps

- **Multi-location `update()` rules evaluate against the pre-update tree**, so a batch writing
  `memberUids` beside paths whose rules need it fails. Write and `await` `memberUids` first.
- **Empty objects/arrays are not stored**, so every room hook normalizes at EVERY entry point —
  the `onValue` subscription *and* inside transaction callbacks (raw stored values) — before
  `rules.js`, which calls `.includes`/`.every` unguarded.
- **An array with gaps comes back sparse, or as an object keyed by index** once mostly empty,
  and `map`/`forEach` skip holes. Copy `anirank/rules.js`'s `normalizeBoard`, which handles all
  three shapes with a plain index loop.
- **Normalize against everyone in the room, never the active roster.** Fed active ids, a
  normalizer drops departed players' entries on the next write and their answers are gone by
  the reveal. Filter to active only at the gate.

## Saved rooms, deletion and invites

The room a device is in is saved under `<game>_online_room`, so a refresh rejoins; Firebase
persists the anonymous uid, so the membership rules still pass.

**Rooms are deleted with no server of our own** (free Spark tier; each room copies every
player's profile):

- **The last one out deletes it** — `leaveRoom`, when every OTHER player is `left`
  (`isLastToLeave`). `gone`/`dropping` players crashed and may refresh back, so their room is
  kept. The delete runs after the presence write and `exitRoom`, so the leaver never sees "That
  room no longer exists".
- **The next create sweeps anything a day old.** Nothing may list `rooms/` (it would cascade
  into every `secrets/`), so `createRoom` also writes `roomIndex/{createdAt}_{code} → code`,
  whose rules allow exactly `orderByKey().endAt(...)` over keys older than a day. The time is a
  13-digit STRING because the rules refuse any comparison of `query.endAt`/`startAt` to a number
  (measured), while equal-length digit strings sort like numbers. The rules check the key against
  `rooms/{code}/createdAt`, so a live room cannot be filed as stale, and `createdAt` is SERVER
  time (`serverOffsetRef`) because the rules age it against the server's `now`.

`rooms/$code/.write` allows only a DELETE — by a member, or anyone once a day old (a member could
already wipe `state/`). A presence `onDisconnect` into a deleted room is refused, since
`memberUids` went with it, so no stub is left. `smoke/cleanup.smoke.test.js` covers this.

**"Join a room" on the Friends page** (`hub/JoinRoomCard.jsx`, `services/roomLookup.js`): the code alone finds
the game, from the `game` label `createRoom` writes (its id is `useInvite().gameId`, so a hook mounted
with no HubScreen labels nothing). It then takes the handoff path below with `create: false`, so a
typed code beats a saved room. A room with no label (an app from before 2026-12-26) asks for the link.
**A code typed inside a game is checked against the same label** (`joinRoom`, before it writes anything), and
`RoomSetup` opens the right game: a device in another game's room sat on "Loading…" while that lobby
counted it as a player (2026-12-29).

**Invite links** (`inviteLink.js`): `/?game=<id>&join=<CODE>` — the game rides along so a link
opens its game before anything is read from the database. `HubScreen` reads it once, strips it with `replaceState`, skips the
title and opens the game; `inviteContext.js` carries it in, plus the open game's id that the
lobby's **Share invite** (`navigator.share`, else clipboard) builds from. `ModePicker` routes to
online once (`routed`, so Back does not bounce forward); `RoomSetup` joins once there is a
profile and `room.uid` is set — after `useRoomCore` restored any saved room, which wins. With no
profile it opens the picker first.

**Next game, same table** (`shared/utils/handoff.js`, `NextGame.jsx`): from an online room's
FINAL results the host picks another game and the table moves with them, no code shared. It
rides the invite path above, and four things hold it together:

- **One node in the OLD room, `state/next`**: `{ gameId, by, byName }` at the pick, `code` added
  once the new room exists. In `state/` because nothing in it is hidden and every member already
  writes there, so no rule changed. `useRoomCore` reads it off the RAW snapshot (`handoff.next`),
  since every `normalizeState` rebuilds from named fields and would drop it.
- **Two writes, because only the new game can build its room** (its `initialState`). The host's
  device writes the pick, leaves, opens the new game (`invite.follow` in `HubScreen`, with
  `handoff.create`), `RoomSetup` creates the room and `announce`s the code back. That last write
  lands AFTER the host left, which works only because leaving keeps `memberUids`.
- **Followers hold the old room open.** Everyone else's `RoomShell` swaps to `FollowScreen` and
  waits in the room until the code lands, then leaves and joins it (`invite.code`). So the room
  outlives the host's leave, and the last follower out deletes it as usual. A follower stuck
  past `FOLLOW_PATIENCE_MS` may `cancel` the pick (any member can).
- **A handoff beats a saved room** in the new game: `useRoomCore` forgets one instead of
  restoring it, or a device that once closed a tab there lands back in that stale room.

A game opts in by passing `{ nextGame: true }` to its final results' `shell()` call; `RoomShell`
hands `ResultsLayout` the picker through `NextGameSlotContext`, so no results component knows,
and between-rounds screens never show it. A new game's room hook that lists fields rather than
spreading `core` must pass `handoff: core.handoff`. `smoke/handoff.smoke.test.js` and
`NextGame.test.jsx` cover it; the browser layer's online spec chains AniWave into AniTag.

**Anyone may suggest the next game** (`state/wishes/{playerId}`, a game id; Caden, 2026-12-26).
Everyone sees the same list with each game's blurb; the host's tap picks, anyone else's puts their
name on it. It rides on `handoff` (`wishes`, `wish`, `clearWishes`), only active players' names are
drawn, and the host's lobby clears it ONCE, as it opens (`useLobbySettings`), so a suggestion made
in the lobby stays.

**Only the host moves a room on; everyone else says Ready** (Caden, 2026-12-26: guests were starting
rounds other people were still reading). Every reveal's button is `shared/components/HostNext.jsx`,
which reads `RoomTurnContext` from `RoomShell`: the host gets Next with "1 of 2 ready. Waiting for
Kai.", a guest gets Ready, local play gets the plain button. Next is never disabled, so nobody who
wandered off can stop the table. `state/ready/{playerId}` holds the KEY of the screen they are ready
on (`utils/ready.js`), so rounds need no clearing; the core clears it in the lobby. Each room hook's
own button action (`next`, `advance`, `nextTurn`, `revealNext`, `finishGame`) returns early for a guest
too. Automatic moves (clocks, departures) stay any device's: never put them behind `isHost`.

**One reveal has no host to press Next:** AniGuess's character card, which the host may be the one
player who cannot see. Everyone reading it presses Ready and it moves on when none is left
(`notReady` in `utils/ready.js`, `revealWaiting` in its `useRoom`).

**Every lobby can change the game too** (`ChangeGame`, drawn by `PlayerRoster`; Caden, 2026-12-26):
the same list and the same `state/next` move, from "Change game" (host) or "Suggest a game". Never
mid-game. **A lobby left with `next` set is not deleted by its last one out** (`leaveRoom`): the
host can switch again before their friends arrive, and those friends join the kept room, read
`next` and follow on. The day-old sweep takes it.

**Game night** (`shared/utils/night.js`, `Night.jsx`; settled with Caden 2026-11-16): a running
table across every game one online table plays — a point for every player you finish above —
shown under a room's final results from the first game on ("Tonight"), until the host presses
"End the night" and every device shows `NightChampion`. Online only, and nothing of it reaches
history or achievements.

- **One more node beside `next`, `state/night`**: `{ games: [{ id, game, title, accent, results:
  [{ name, pts }] }], open, ended }`, read off the raw snapshot like `next` and handed out on
  the same `handoff` object, so no game's hook or results screen knows it exists. `results` is
  a LIST: a folded name can hold `.`, `$`, `/` or `[`, which RTDB refuses in a key. A player is
  one person across rooms by folded name (`profileIdFromName`), never by room id.
- **Every final results screen reports through `useRecordResult`** (the history scope's
  `night`), on every device, and a transaction keeps one line: it appends unless `counted` is
  set, and `useRoomCore` deletes `counted` once the ROOM is back in a lobby view
  (`LOBBY_VIEWS`: `lobby`, and AniGuess's `setup`). Never keyed on the outcome (an identical
  rematch is a second game), on what a device is showing (a loading screen would re-arm it), or
  on "the view changed": AniQuiz's results come up on `round` and the view turns to `results`
  a moment later, which counted one game three times. `night.test.js` fails a game whose
  `returnToLobby` goes to a view not in the list.
- **It also names the saved game.** The winning line's `id` is read back by every device, so the whole
  table saves one record (`.claude/rules/results.md`).
- **The host's device carries it** (`handoff.carry`, in `RoomSetup` between `createRoom` and
  `announce`): read from the room the table is leaving, written without `open` or `ended`.
- A game that ranks nobody (`winnerIds = []` with no places, a table of one) adds no line.

**One group for the table** (`state/groupOffer`): whoever pressed "Save this group?" first, claimed with
`handoff.claimGroup`. `.claude/rules/groups.md`.

## Presence and the departed-player problem

`usePresence.js` keeps `state/presence/{playerId}` alive with `onDisconnect` (server-side: no
`beforeunload`, no heartbeat). `utils/presence.js`'s `rosterSnapshot` classifies each player
active / dropping / gone / left against a 20s `GRACE_MS` in SERVER time
(`Date.now() + serverTimeOffset`), so every device agrees on the boundary.

**The last one left mid-game waits instead of ending it** (all games; Caden, 2026-12-26).
`useRoomCore`'s `alone` is true when nobody else is active and the view is not a lobby.
`RoomShell` then draws `AloneScreen` over the game, and the core hands the game hooks
`holdRoster`'s roster, in which the last player to leave still counts as here: nothing is skipped
and nothing ends, so they can come back to the same turn. Only `playerStatuses`, `dropping` and the
core's own work (moving the crown, deleting the room) see the real roster. So a game's own "fewer
than two players" effect no longer fires at one player; `AloneScreen`'s "See the scores" calls the
hook's `seeScores` instead (absent where a game cannot end early). Clocks keep running behind it. A
hook that names its fields passes `alone: core.alone`.

**Somebody can join as Start is pressed** (2026-12-27): `joinRoom` read `open` just before Start
closed it, so they are in the roster, present, and not in the deal. Two duties for a game:

- **No gate may wait on them.** Filter the active roster by who was dealt in (`game.order`,
  `teams`, the keys of `lives`), or the table waits for an answer that cannot come: AniFake froze.
- **Tell them.** Pass `seats` (the ids dealt in) to `RoomShell`, which says "This game started just
  before you joined. You’re in the next one." `sitsOut="round"` where every round is dealt afresh.
  Pass null where a newcomer simply plays (AniRank, AniWave, AniTag, AniTune and AniFrame outside
  Last one standing).

AniGuess's Start replaces its player list with whoever it dealt in, which can drop them from the
room's list. Their lobby puts them back (`useRepublishProfile`, `updateMyProfile`'s `seat`).

`RoomShell` also says "Ben left the room" and "Ben is back" for five seconds
(`useLeaveNotices.js`), from the statuses each device already has.

Every readiness gate counts the roster, so a closed tab would wedge the room forever: rules
functions take `skipIds` or an already-active roster, with escape hatches `skipDepartedTurn`,
`releaseBuzz`, `revealNow` and `nextHostId` (host migration). Preserve this in new room logic.
