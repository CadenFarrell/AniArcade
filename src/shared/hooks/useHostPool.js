import { useEffect } from 'react';

// Which pool this lobby is set to deal from, the host's answer on every device.
//
// The settings live on the host's device until Start, so a guest's lobby used
// to read its OWN saved pool: told to import a list for a game that needed
// none, or not told when it did. The host's lobby writes its choice to
// state/hostPool as it changes (useRoomCore's lobbyPool), and everyone else
// reads that. Only the pool: it is the one setting a guest acts on.
//
// A room with no answer yet reads as null, so a guest is treated as in the
// default pool, the players' lists. A new host writes theirs the moment the
// crown reaches them, since this runs in their lobby too.
export function useHostPool(room, pool) {
  const { isHost, lobbyPool } = room;
  const shared = lobbyPool?.value ?? null;
  const share = lobbyPool?.share;
  useEffect(() => {
    if (isHost && share && shared !== pool) share(pool);
  }, [isHost, share, shared, pool]);
  return isHost ? pool : shared;
}
