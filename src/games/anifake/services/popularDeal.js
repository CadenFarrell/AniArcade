// What a round draws from in the "Any popular show" pool (prefs `pool:
// 'popular'`): the main cast of a fresh sample of well-known shows, loaded from
// this site's own packs, never a third-party request. They go through the very
// collapse a list's characters do, so rules.dealRoles and every card take them
// unchanged. The list pool stays utils/pool.js's eligibleCharacters.
import { loadStillsIndex } from '../../../shared/services/stillsPack';
import { loadPopularCast } from '../../../shared/services/popularCast';
import { isPopularPool, popularShows } from '../../../shared/showGuess/popularPool';
import { collapseCharacters } from '../../../shared/utils/characterPool';

export const POPULAR_LOAD_FAILED = 'Couldn’t load the popular shows’ characters. Check the connection and try again.';
export const POPULAR_TOO_FEW = 'Not enough characters in the popular shows picked. Widen the years or “How well known”.';

/** The pool's dials out of a settings object, or null for a table playing its lists. */
export const popularDials = (settings) => (isPopularPool(settings)
  ? { popularity: settings.popularity, yearFrom: settings.yearFrom, yearTo: settings.yearTo }
  : null);

/**
 * The fame level the draw should use. Off in the popular pool: the dial there
 * already picked well-known SHOWS and only their main cast is loaded, so a
 * second cut would leave a 16-show sample dealing the same few faces.
 */
export const dealFame = (settings) => (isPopularPool(settings) ? 'any' : settings?.fame);

/**
 * Pool entries for one deal. Null when the packs could not be reached, which is
 * not the same as [], dials so narrow that no show fits them: the first is
 * worth trying again, the second is not.
 */
export async function loadPopularPool(settings) {
  const index = await loadStillsIndex();
  if (!index) return null;
  const shows = popularShows(index, popularDials(settings) ?? {});
  if (!shows.length) return [];
  const cast = await loadPopularCast(shows);
  if (!cast.length) return null;
  return [...collapseCharacters(cast).values()];
}
