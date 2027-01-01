---
paths:
  - "src/shared/utils/friends.js"
  - "src/shared/services/friends.js"
  - "src/shared/hooks/useFriends.js"
  - "src/shared/hooks/useRoomCore.js"
  - "src/shared/components/AddFriends.jsx"
  - "src/shared/components/InviteFriends.jsx"
  - "src/hub/GameInvite.jsx"
  - "src/shared/components/FriendRequest.jsx"
  - "src/hub/FriendsList*.jsx"
  - "database.rules.json"
  - "smoke/friends.smoke.test.js"
---

# Friends

Who may see that this device is online, and join its room (settled with Caden 2026-12-26). A group
(`groups.md`) is a shared points board; a friend is one other uid: a DEVICE, or a Google account on
several (`accounts.md`). Without an account a cleared browser loses its friends.

```
friendCodes/{CODE}          → uid           claimed once, on "Get my code"
friends/{uid}/{friendUid}   → { name, at }  "this person may see my status"
friendRequests/{to}/{from}  → { name, at }
status/{uid}                → { at, game?, room?, joinable? }
gameInvites/{to}/{from}     → { name, game, room, at, group? }
inviteGate/{from}/{to}      → when
```

- **One entry is one permission, and only its owner creates it.** Asking writes your own entry (so
  they can see you straight away) and a request. Accepting writes theirs. A status you are refused
  is therefore a friend who has not answered: "Hasn't accepted yet".
- **The other side may update or delete your entry, never create it.** Accepting writes their name and
  a new `at` into the asker's entry, and that new `at` is the signal to ask for the status again: a
  refused `onValue` never fires by itself.
- **Remove ends it for both**, and "Not now" is the same call. The asker may ask again.
- **By code the name is not known** until they accept, so the code stands in for it.
- **A rename updates it** (`tellMyName`): your name in each friend's entry, with a new `at` as the rules
  ask, and in each group's `members`. Best effort, each write apart.
- **Never automatic** (Caden turned that down): anyone from a shared link could see you online. A
  friend link, `/?friend=CODE`, only fills the code in.

## The connection

The free plan allows 100 at once, so `services/friends.js` opens one watch a page, only while wanted:

- `on` in `aniarcade_friends` (kept by a crash reset) holds it from the menu. It is set by adding,
  accepting or getting a code, and cleared when there is no friend, request, code, group
  or group invite left.
- `AddFriends` holds it while a lobby or final results is up, which is how a request reaches a
  device that never had a friend.
- After `HIDDEN_MS` in a hidden tab it goes offline, never while in a room.
- Firebase is imported on demand, or handed over by `useRoomCore` (`provideFirebase`). The hand-over
  also keeps the smoke suite honest: a late import there picks up another device's mock.

**"Appear offline"** (the gear, `services/settings.js`) removes this device's status and sends none, and keeps
invites out of `invites` without deleting them. The watch itself stays on: you still see your friends.

`useRoomCore` tells it the room (`setMyRoom`); `joinable` is "the view is a lobby". It sends nothing
without a friend. **A local game is never reported.** Two tabs share one status: closing either
clears it until the other next changes.

## Game invites

Settled with Caden 2026-12-26. Only friends who have AniArcade open: no phone notifications.

- **The receiver's device decides when an invite is over**, by listening to `rooms/{code}/open`:
  false is a game that started, missing is a room that closed. So no game hook and no sender has to
  take one back. The sender's `onDisconnect` deletes theirs, and `INVITE_LASTS_MS` (30 minutes) is the
  backstop for a room everybody crashed out of.
- **A friend, or somebody in the same group.** `group` names the one you share, for the rules to check.
- **The one-minute wait is its own node**, written in the same update (`reportGate`'s pattern),
  because "Not now" deletes the invite and must not reset the wait.
- **It never covers a turn, moves one, or pulls anyone out.** The card shows on the menu, in a lobby
  and over final results (`setCalm`, from `RoomShell`). Any other time a game is open, local ones
  too, it is a strip in the 24px between the top bar (`h-14`) and a Screen's first line (`pt-20`),
  `absolute` so it scrolls away. Change either height and it covers something.
- Joining goes through `followTable`, which bumps `visit` so an invite into the game already open
  mounts it afresh. `setMyRoom` carries the room's `leaveRoom`, which never reaches the database.

## Screens

- `InviteFriends.jsx`: in every lobby (`PlayerRoster`), friends who are online and not at the table, and
  one "Invite everyone" for each group.
- `FriendsList.jsx` tops the Friends page: requests, friends (the ones to join first), add by code,
  your code. Then groups and the room code box. Join goes through `followTable`.
- `AddFriends.jsx`: "Add friend" beside each player in every lobby and under final results, never
  mid-round. Uids come from `rooms/{code}/claims`. It needs `handoff.uid`, so a screen in a test
  without a room draws nothing. Its line says what a friend is for until this device has one; keep the
  part about being seen online in both wordings.
- Tapping a friend's name opens `FriendScore.jsx` (`results.md`).
- The bar's button counts requests and group invites ("Friends (1)"). The bots deny all of these buttons.
