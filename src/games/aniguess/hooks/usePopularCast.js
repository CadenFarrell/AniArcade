import { useEffect, useState } from 'react';
import { loadStillsIndex } from '../../../shared/services/stillsPack';
import { loadPopularCast } from '../../../shared/services/popularCast';
import { popularShows } from '../../../shared/showGuess/popularPool';

// The "Any popular show" pool for one assignment: the main cast of a fresh
// sample of the pack's well-known shows (shared/services/popularCast.js), as
// list entries, so pickRandomCharacter and AnimeBrowser deal from them exactly
// as from a player's own list. `undefined` while it loads, `null` when the
// show list could not be reached, and nothing at all is loaded unless
// `enabled` (the 'lists' pool never touches a pack).
//
// Every device that deals builds its own sample: online the pick is made on
// one non-assignee's device and written to the assignee's slot, so the others
// need the CHOSEN character, never the same pool.
export function usePopularCast(enabled, { popularity, yearFrom, yearTo } = {}) {
  const [list, setList] = useState(undefined);
  useEffect(() => {
    if (!enabled) return undefined;
    // The dials are the round's settings, fixed while an assignment is on
    // screen, so a reload only ever replaces a finished list.
    let live = true;
    loadStillsIndex()
      .then((index) => (index ? loadPopularCast(popularShows(index, { popularity, yearFrom, yearTo })) : null))
      .then((loaded) => { if (live) setList(loaded); });
    return () => { live = false; };
  }, [enabled, popularity, yearFrom, yearTo]);
  return list;
}
