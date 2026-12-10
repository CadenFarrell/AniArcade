// What the "Any popular show" pool deals from (prefs `pool: 'popular'`), loaded
// from this site's own packs — never a third-party request:
//
//   shows       the stills pack's index, joined to the fact pack's scores
//               (utils/deck.js popularShowList); every show, since an index
//               entry is a few numbers.
//   characters  the main cast of a fresh sample of those shows (shared/
//               services/popularCast.js), since each show's cast is a file.
//
// Both come back as a profile's anime list, which utils/deck.js popularItems
// turns into cards exactly as it does a list's. Null when the show list
// itself cannot be reached; the caller says so in words.
import { loadStillsIndex } from '../../../shared/services/stillsPack';
import { loadFactPack } from '../../../shared/services/factPack';
import { loadPopularCast } from '../../../shared/services/popularCast';
import { popularShows } from '../../../shared/showGuess/popularPool';
import { getAxis } from '../axes';
import { popularShowList } from '../utils/deck';

export async function loadPopularList(axis) {
  const index = await loadStillsIndex();
  if (!index) return null;
  const resolved = getAxis(axis);
  if (resolved.items === 'characters') return loadPopularCast(popularShows(index, {}));
  // Only the score mode needs the fact pack; the index carries the rest.
  return popularShowList(index, resolved.id === 'rated' ? await loadFactPack() : null);
}

export const POPULAR_LOAD_FAILED = 'Couldn’t load the list of popular shows. Check the connection and try again.';
