import { useEffect, useState, useSyncExternalStore } from 'react';
import { friendsState, holdFriends, readRoomUids, subscribeFriends } from '../services/friends';

/** The friends store. `hold` keeps the watch open while mounted: a room's screens, which are connected anyway. */
export function useFriends({ hold = false } = {}) {
  const state = useSyncExternalStore(subscribeFriends, friendsState);
  useEffect(() => (hold ? holdFriends() : undefined), [hold]);
  return state;
}

/** Who is at a room's table, `[{ id, name }]` without this player, and each one's device: `{ [playerId]: uid }`. */
export function useTable(room) {
  const [uids, setUids] = useState({});
  const roster = room.players ?? room.gameSession?.players ?? [];
  const others = roster.filter((p) => p.id !== room.myPlayerId
    && ['active', 'dropping'].includes(room.playerStatuses?.[p.id] ?? 'active'));
  // A seat is claimed before its player appears in the roster, so every
  // newcomer is in the read their arrival causes.
  const ids = others.map((p) => p.id).join('|');
  useEffect(() => {
    if (!ids) return undefined;
    let current = true;
    readRoomUids(room.roomCode).then((read) => { if (current) setUids(read); }).catch(() => {});
    return () => { current = false; };
  }, [room.roomCode, ids]);
  return { others, uids, myName: roster.find((p) => p.id === room.myPlayerId)?.name ?? '' };
}
