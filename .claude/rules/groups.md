---
paths:
  - "src/shared/utils/groups.js"
  - "src/shared/services/groups.js"
  - "src/hub/Group*.jsx"
  - "src/shared/components/GroupInvites.jsx"
  - "src/shared/components/SaveGroup.jsx"
  - "database.rules.json"
  - "smoke/groups.smoke.test.js"
---

# Groups

Friends whose online games together add up to one board (settled with Caden 2026-12-26, replacing
the crew board, which was joined by code and added people up by name). The data and
what counts: the header of `utils/groups.js`. The games are the saved ones (`results.md`).

- **In only by accepting.** No codes. A member may ask their own accepted friends, or somebody they
  share a saved game with (`game` on the invite is the proof), which is what lets "Save this group?"
  ask a whole table. `Someone` may be a stranger to the rest of the group, so:
- **Being in a group never shows when you are online.** Only a friend sees that. "Invite everyone"
  therefore cannot say who it will reach.
- **Any member renames or adds. Only the maker removes. Anyone leaves**, and a maker hands over to the
  longest-standing member in the same write; the rules refuse a maker's exit without one. The last one
  out deletes the group and its games.
- **A renamed player's name follows** (`friends.js`'s `tellMyName`), leaving `from` and `at` alone, so the
  same games count.
- **`groupCounts` is the one rule for what counts**, for filing and for showing. Leaving recounts
  nothing: `past` keeps the leaver needed for the games of their time. Somebody who leaves twice keeps
  only the later stay.
- **`groupResults` holds copies** because somebody added later must see older games, which are not in
  their own list. The rules take a copy only if it matches the writer's own `results` entry; they
  cannot count players, so a copy with one left out would pass (on trust).
- **Filing**: each member after a game (`fileInGroups`, from `RoomShell`), and `fill` again when the
  board opens or the membership changes (`syncGroup`, once for each `groupSignature` a device sees).
- **The watch is friends.js's** (`watchGroups`): one connection. A device in a group, or invited to one,
  connects from the menu even with no friends.
- **"Save this group?"** (`SaveGroup.jsx`): exactly the same three or more in three of the last 50 saved
  games. `state/groupOffer` lets one person claim it; everybody else's copy goes for good.
- A board reads a month at a time. All time is read only when pressed.
