import { useEffect, useSyncExternalStore } from 'react';
import { friendsState, holdFriends, subscribeFriends } from '../services/friends';

/** The friends store. `hold` keeps the watch open while mounted: a room's screens, which are connected anyway. */
export function useFriends({ hold = false } = {}) {
  const state = useSyncExternalStore(subscribeFriends, friendsState);
  useEffect(() => (hold ? holdFriends() : undefined), [hold]);
  return state;
}
