---
paths:
  - "src/shared/utils/friends.js"
  - "src/shared/services/friends.js"
  - "src/shared/hooks/useFriends.js"
  - "src/shared/hooks/useRoomCore.js"
  - "src/shared/components/AddFriends.jsx"
  - "src/shared/components/FriendRequest.jsx"
  - "src/hub/FriendsList*.jsx"
  - "database.rules.json"
  - "smoke/friends.smoke.test.js"
---

# Friends

Who may see that this device is online, and join its room (settled with Caden 2026-12-26). A crew
(`crews.md`) is a shared points board; a friend is one other DEVICE, because there are no accounts.
Google sign-in, optional, is planned after this: until then a cleared browser loses its friends.

```
friendCodes/{CODE}          → uid           claimed once, on "Get my code"
friends/{uid}/{friendUid}   → { name, at }  "this person may see my status"
friendRequests/{to}/{from}  → { name, at }
status/{uid}                → { at, game?, room?, joinable? }
```

- **One entry is one permission, and only its owner creates it.** Asking writes your own entry (so
  they can see you straight away) and a request. Accepting writes theirs. A status you are refused
  is therefore a friend who has not answered: "Hasn't accepted yet".
- **The other side may update or delete your entry, never create it.** Accepting writes their name and
  a new `at` into the asker's entry, and that new `at` is the signal to ask for the status again: a
  refused `onValue` never fires by itself.
- **Remove ends it for both**, and "Not now" is the same call. The asker may ask again.
- **By code the name is not known** until they accept, so the code stands in for it.
- **Never automatic** (Caden turned that down): anyone from a shared link could see you online. A
  friend link, `/?friend=CODE`, only fills the code in.

## The connection

The free plan allows 100 at once, so `services/friends.js` opens one watch a page, only while wanted:

- `on` in `aniarcade_friends` (kept by a crash reset) holds it from the menu. It is set by adding,
  accepting or getting a code, and cleared when there is no friend, request or code left.
- `AddFriends` holds it while a lobby or final results is up, which is how a request reaches a
  device that never had a friend.
- After `HIDDEN_MS` in a hidden tab it goes offline, never while in a room.
- Firebase is imported on demand, or handed over by `useRoomCore` (`provideFirebase`). The hand-over
  also keeps the smoke suite honest: a late import there picks up another device's mock.

`useRoomCore` tells it the room (`setMyRoom`); `joinable` is "the view is a lobby". It sends nothing
without a friend. **A local game is never reported.** Two tabs share one status: closing either
clears it until the other next changes.

## Screens

- `FriendsList.jsx` tops the Friends page: requests, friends (the ones to join first), add by code,
  your code. Then the room code box and the crew board. Join goes through `followTable`.
- `AddFriends.jsx`: "Add friend" beside each player in every lobby and under final results, never
  mid-round. Uids come from `rooms/{code}/claims`. It needs `handoff.uid`, so a screen in a test
  without a room draws nothing.
- The bar's button counts requests ("Friends (1)"). The bots deny all of these buttons.
