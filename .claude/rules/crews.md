---
paths:
  - "src/shared/utils/crew.js"
  - "src/shared/services/crew.js"
  - "src/hub/Crew*.jsx"
  - "src/shared/components/Crew*.jsx"
  - "src/shared/utils/crewInvite.js"
  - "src/shared/hooks/useRecordResult.js"
  - "database.rules.json"
  - "smoke/crew.smoke.test.js"
---

# The crew board

A standing table shared by a group of friends across their devices (friend-scale roadmap #4,
built 2026-12-10). It sits between game night (`night.js`, which dies with its rooms) and play
history (`history.js`, which never leaves the device). Settled with Caden:

- **A crew is joined by code.** Each DEVICE joins, and a device can be in several crews.
- **Every game the device records counts, local or online, on trust.** There are no accounts,
  no referee and no admin.
- **The device that posted a game can take it back for an hour**, and nobody else ever can
  (settled 2026-12-22; until then no line was ever deleted). See "Undo" below.
- **The board ranks by game night's scoring**: a point per player finished above (`nightPoints`).
  Games played and wins show beside it.
- **It shows this month by default**, with a stepper back through past months and an All time toggle.
- **A crew counts from the day the device joins.** Nothing is backfilled from history.

## Data

```
crews/{CODE}/
  createdAt        claim, write-once; CODE is the room alphabet, 5 chars
  name             1–30, any member writes
  members/{uid}    true; a uid adds or removes ITSELF, and only where createdAt exists
  lines/{key}      { at, game, name, pts, size, won, by }; members only; never overwritten,
                   deletable only by `by` within an hour of `at`
```

- **One line per PERSON per game, posted by the device that recorded that person.** That is
  history's rule (`useRecordResult`'s scope): online each device has only its own player,
  locally every seated player. So nothing is counted twice across devices, and a friend
  whose phone never joined still counts at a local table on a crew device.
  - The price is that the board never sees a game as one object. Nothing needs it to, because
    standings are per person.
- **Only `added` lines are posted.** These are the lines history actually took (`recordGame`), so
  a results screen mounting twice posts once, as with achievements.
- **A person is the folded name** (`profileIdFromName`), shown under their latest spelling.
  Names are a field, never a key (`night.js`'s reason).
- **The rules mirror every cap in `utils/crew.js`.** `pts < size`, `size` is 2–20, and `$other`
  is refused at the crew and on each line.
  - `at` is CLIENT time, bounded to the last 30 days and up to a minute ahead, because the
    outbox sends late.
  - The line key must match `lineKey`'s shape.
- **There's no `.write` on `crews/{code}` itself**, so a crew is never deleted. A member reads
  the whole crew; a non-member reads nothing, not even `createdAt`. That is why `createCrew`
  claims a code with a plain `set` that a taken code refuses, never a transaction (a
  transaction has to read).

## Undo

`undoCrewLines(refs)` in `services/crew.js`; `UNDO_MS` in `utils/crew.js` mirrors the rule's hour,
counted from `at` (when the game ended).

- **It takes back the whole game**: every line this device posted for it, which online is only its
  own player's. The lines of one game share their `at` to the millisecond, and `undoableGames`
  groups them by that.
- **On final results it clears every crew; on a board, that board only.** One tap, no dialog.
- **It touches the board alone.** Play history, achievements and the game night keep the game.
- **`by` is the poster's uid, added as the line is SENT**, not when it is queued: a device that has
  only played offline has no uid yet. It is optional in the rules, because a phone on a cached old
  build posts without it, and a line without it can never be undone.
- **The outbox is emptied of the lines first**, or the next flush would post them again. Then each
  is deleted on the server even if it was still queued, since a send whose answer was lost stays
  queued. A line that never arrived is refused (no `by` to match), so a refusal is followed by a
  read: gone is success, still there is "too late".
- **A new field on a line ships rules first, hosting second.** `$other` refuses an unknown field and
  the outbox drops a refused line, so hosting first would silently lose every game posted between
  the two deploys.

## The outbox

Lines are never sent directly. `postCrewGame` queues them under `aniarcade_crew_outbox`
(capped at 500, oldest dropped) with their crew key already made, then `flushCrewOutbox`
sends them.

- A refusal drops the line. That covers a resend of a line that landed, and a line the
  rules will never take.
- Anything else keeps it.
- Offline, the flush does nothing, since an RTDB write with no connection neither resolves
  nor rejects.
- The hub flushes on mount and on the `online` event, and the board flushes before it reads.
  So a local game played with no signal posts on a later visit.

`aniarcade_crews` and the outbox are both in `PRESERVED_KEYS`.

**A device in no crew loads nothing**: `postCrewGame` returns before the dynamic
`import('./firebase')`. That is what keeps the root CLAUDE.md's "local play touches no network"
true for everyone who never joins one.

**The connection is cached per module instance** (one sign-in check a page). In
`smoke/crew.smoke.test.js` each simulated device therefore connects right after its own
`doMock`. Used for the first time after the next device's mock, it would import THAT
device's Firebase and act as the wrong uid. That happened: an "outsider" read a crew.

## Screens

- **The button.** `CrewButton` is the bar's "Friends", beside the trophy: the board lives on the
  Friends page, under the room code box (Caden, 2026-12-26). The group is still called a crew. It shows whenever the build has
  a database (`services/crewsAvailable.js` reads `import.meta.env`, never the SDK; the hub imports
  the crew service itself only on demand, for the startup budget), with or without a
  profile, because a crew is the device's.
- **The screen.** `CrewScreen` is an on-demand hub view (`onDemand.js`). It shows Start and
  Join with no crew, and otherwise the board: a switcher when there are several, Share invite,
  the month stepper or All time, Refresh, and Leave.
- **Reading.** The board reads once on open and on Refresh, and never subscribes.
- **The crew line on final results.** `Results.jsx`'s `CrewLine`, under the Unlocked card in
  `Awards`, says what this game posted: "+2 pts for Friday Crew" online, or every seated player
  with their points at a local table (a zero included), naming every crew this device is in.
  `postCrewGame` publishes the post to an in-memory store (`subscribeCrewPosts`/`lastCrewPost`)
  because it runs in the results screen's effect, after the line has mounted; the line shows only
  a post made since it mounted. It reads no board, so it shows offline too, adding "Posts when
  you're back online" when `navigator.onLine` was false. It lands with the Unlocked card's beat
  and has no sound of its own (settled with Caden 2026-12-10).
- **See crew board**, on that crew line: this month's rows in a dialog (`CrewBoard.jsx`'s
  `CrewBoardModal`), because going to the hub's screen would leave the room.
- **Inviting a room** (`CrewInvite.jsx`, settled with Caden 2026-12-26): in every lobby and under
  final results, anyone offers the table one of their crews or a new one, and every other device
  gets Join and Not now. The offer is `state/crewInvite` (`utils/crewInvite.js`, read by
  `useRoomCore` onto `handoff.crew`), so no rule changed. **It never joins a device by itself**:
  Caden turned that down, for the invite link's reason below. The game already on screen does not
  count, and a new room starts with no invite. `CrewPitch` is the one description of a crew.
- **Undo.** A quiet link on that crew line, and on the board a "Posted from this device in the last
  hour" card (`RecentPosts`), drawn only when there is a game to undo.
- **Invite links.** `/?crew=CODE` (`inviteLink.js`'s `readCrewInvite`) opens the board past the
  title with the code filled in. Joining is still a press: from then on the device posts every
  game it finishes, which a stranger's link must not switch on by itself.
- **The bots stay out.** The playtest bots deny `friends` and the room invite's buttons, so
  they never wander in or make a crew.
