// AniFrame's deal, the networked half: load the stills pack, draw the shows
// (deal.js decides which), and load only the dealt shows' frame files. Used by
// local play and by the host's device online (useAniFrameRoom), so both deal
// the same way.
import { dealOrder, framePool, makeQuestion, suggestionPool, withLookalikes } from '../deal';
import { loadShowStills, loadStillsIndex } from '../../../shared/services/stillsPack';
import { readRecentDeals, rememberDealt } from '../../../shared/utils/recentDeals';

const GAME_ID = 'aniframe';

// Why a deal came back empty, in the words the setup screen shows.
export const NO_PACK = 'Couldn’t load the frames. Check your connection and try again.';
const NO_LIST_FRAMES = 'None of these shows have frames yet. Try “Any popular show”, or pick more years.';
const NO_POPULAR_FRAMES = 'No shows match these settings. Pick more years, or a wider “How well known”.';

/**
 * → `{ round, suggestions, message }`. An empty round carries the message to
 * show instead. `onProgress({ done, total })` follows the frame files.
 */
export async function dealFrames(players, prefs, { onProgress, rng = Math.random } = {}) {
  const index = await loadStillsIndex();
  if (!index) return { round: [], suggestions: [], message: NO_PACK };
  const pool = framePool(players, prefs, index);
  const count = Math.max(1, prefs.roundSize ?? 10);
  if (!pool.length) {
    return { round: [], suggestions: [], message: prefs.pool === 'popular' ? NO_POPULAR_FRAMES : NO_LIST_FRAMES };
  }

  // Tried a round's worth at a time: a show whose file fails or holds nothing
  // the spoiler setting allows is replaced by the next one in the order, so a
  // dead file costs a frame from elsewhere rather than a short round.
  const order = dealOrder(pool, { recent: readRecentDeals(GAME_ID), count, rng });
  const round = [];
  let failed = 0;
  let at = 0;
  while (at < order.length && round.length < count) {
    const batch = order.slice(at, at + (count - round.length));
    at += batch.length;
    const files = await Promise.all(batch.map((e) => loadShowStills(e.file)));
    batch.forEach((entry, i) => {
      if (!files[i]) failed++;
      const q = files[i] ? makeQuestion(entry, files[i], { laterSeasons: prefs.laterSeasons, rng }) : null;
      if (q && round.length < count) round.push(q);
    });
    onProgress?.({ done: round.length, total: count });
  }

  if (!round.length) return { round: [], suggestions: [], message: failed ? NO_PACK : NO_LIST_FRAMES };
  rememberDealt(GAME_ID, round.map((q) => q.slug));
  return { round: withLookalikes(round, pool), suggestions: suggestionPool(players, index), message: null };
}
