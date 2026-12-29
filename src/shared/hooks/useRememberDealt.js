import { useEffect } from 'react';
import { rememberDealt, sameDeal } from '../utils/recentDeals';

/**
 * Remember what `gameId` dealt, once it may be known: `ids` is null until then.
 *
 * An effect rather than a call beside the deal, for the games that deal inside a
 * state updater (which React may run twice) and for the ones dealing something
 * HIDDEN: AniGuess, AniFake and AniChain remember a character only once the
 * table has seen it, so storage never names a live answer. Online every device
 * may call it then, since what it stores is on everybody's screen.
 *
 * `extend` adds to the game being played instead of starting the next entry. A
 * remount showing the same reveal again (a refresh, StrictMode) writes nothing,
 * or one round would push an older game out of the memory twice.
 */
export function useRememberDealt(gameId, ids, { extend = false } = {}) {
  const key = ids?.length ? JSON.stringify(ids) : null;
  useEffect(() => {
    if (!key) return;
    const dealt = JSON.parse(key);
    if (!sameDeal(gameId, dealt)) rememberDealt(gameId, dealt, { extend });
  }, [gameId, key, extend]);
}
