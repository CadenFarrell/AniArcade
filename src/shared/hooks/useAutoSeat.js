import { useCallback } from 'react';
import { useProfileStore } from '../context/profileContext';
import { storage } from '../services/storage';
import {
  LAST_TABLES_KEY, LATEST_TABLE, autoSeat, lastTableFor, normalizeLastTables, rememberedIds,
} from '../utils/autoSeat';
import { readHistory } from './useRecordResult';

/**
 * The couch, seated before anyone taps anything — for every local setup screen
 * (see utils/autoSeat.js for who and why).
 *
 *   const { seat, remember } = useAutoSeat('anifake', MIN_PLAYERS);
 *   const [players, setPlayers] = useState(seat);
 *   …on Start: remember(players);
 *
 * `max` is optional, for a game that seats only so many (AniDraft).
 *
 * `seat` belongs in the useState initializer: it reads storage, so it must run
 * once per mount, and the provider has the profiles synchronously on the first
 * render. `remember` is local Start only — an online lobby's table is whoever
 * joined, not who is on this couch. It writes the game's own table and the
 * latest one, which is what the next game, whichever it is, seats.
 */
export function useAutoSeat(gameId, min, max = Infinity) {
  const { profiles, activeId } = useProfileStore();

  const seat = useCallback(() => autoSeat({
    profiles,
    activeId,
    lastTable: lastTableFor(normalizeLastTables(storage.getItem(LAST_TABLES_KEY)), gameId),
    history: (activeId && readHistory()[activeId]) || [],
    min,
    max,
  }), [profiles, activeId, gameId, min, max]);

  const remember = useCallback((players) => {
    const tables = normalizeLastTables(storage.getItem(LAST_TABLES_KEY));
    const ids = rememberedIds(players);
    storage.setItem(LAST_TABLES_KEY, { ...tables, [gameId]: ids, [LATEST_TABLE]: ids });
  }, [gameId]);

  return { seat, remember };
}
