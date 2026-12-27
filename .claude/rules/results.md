---
paths:
  - "src/shared/utils/results.js"
  - "src/shared/services/results.js"
  - "src/shared/services/connection.js"
  - "src/hub/FriendScore.jsx"
  - "src/shared/utils/night.js"
  - "database.rules.json"
  - "smoke/results.smoke.test.js"
---

# Saved games

Every finished ONLINE game, kept once, that every shared scoreboard adds up (settled with Caden
2026-12-26). The record's shape and reasons: the header of `utils/results.js`.

- **Local games never reach it.** `RoomShell` saves, after `recordNight`; local play has no shell.
- **One game, however many devices report it.** The night's transaction picks one line, whose `id`
  (`{server time}_{ROOM}`) every device reads back. Each then writes the same update; the rules take
  the first and refuse the rest. A page older than this writes a line with no id, and that game is not saved.
- **The update puts a copy under every player**, all or nothing, and a device reads only its own list.
- **Uids, not names; places, not points.** `placePoints` (`night.js`) is the one scoring.
- **Never changed, never undone.** Caden turned an undo down. The one deletion is a whole list, by a uid
  that is `closed` for good (deleting an account, `accounts.md`), and it can never save again.
- A game that ranks nobody is not saved. Nor is one with a player whose uid is missing from `claims`:
  without them everybody else's points would be wrong for good.
- **On trust, like the rest of a room**: any member could write a made-up result, but only for people
  who were in that room.
- Totals start 2026-12-26. Older games never knew their devices.
