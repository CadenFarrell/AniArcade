import { useCallback, useEffect, useState } from 'react';
import { loadStillsIndex } from '../../../shared/services/stillsPack';
import { loadPopularCast } from '../../../shared/services/popularCast';
import { popularShows } from '../../../shared/showGuess/popularPool';

const entryId = (show) => `anilist_anime_${show.anilistId}`;
const unopened = (show) => ({
  id: entryId(show), title: show.title, coverImageUrl: show.cover || '', characters: null, show,
});

// The "Any popular show" pool for one assignment: the main cast of a fresh
// sample of the pack's well-known shows (shared/services/popularCast.js), as
// list entries, so pickRandomCharacter and AnimeBrowser deal from them exactly
// as from a player's own list. `cast` is `undefined` while it loads, `null` when
// the show list could not be reached, and nothing at all is loaded unless
// `enabled` (the 'lists' pool never touches a pack).
//
// Picking by hand is the other half: `shows` is EVERY show under the dials,
// with `characters: null` until `openShow` fetches that one show's file. The
// sample alone was ~16 random shows, so the character somebody had in mind was
// usually not there; loading them all would be hundreds of files.
//
// Every device that deals builds its own sample: online the pick is made on
// one non-assignee's device and written to the assignee's slot, so the others
// need the CHOSEN character, never the same pool.
export function usePopularCast(enabled, { popularity, yearFrom, yearTo } = {}) {
  const [cast, setCast] = useState(undefined);
  const [shows, setShows] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    // The dials are the round's settings, fixed while an assignment is on
    // screen, so a reload only ever replaces a finished list.
    let live = true;
    loadStillsIndex()
      .then(async (index) => {
        if (!index) return { cast: null, shows: [] };
        const pool = popularShows(index, { popularity, yearFrom, yearTo }).filter((s) => s.anilistId);
        const loaded = await loadPopularCast(pool);
        return {
          cast: loaded,
          // Best known first, since only the first dozen show before a search.
          shows: [...pool]
            .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
            .map((s) => ({ ...(loaded.find((a) => a.id === entryId(s)) ?? unopened(s)), alt: s.alt })),
        };
      })
      .then((next) => {
        if (!live) return;
        setCast(next.cast);
        setShows(next.shows);
      });
    return () => { live = false; };
  }, [enabled, popularity, yearFrom, yearTo]);

  // An empty cast is stored as [], which the browser says in words; a file that
  // failed to load is retried the next time the show is opened (castPack.js
  // forgets it).
  const openShow = useCallback(async (entry) => {
    if (!entry?.show || entry.characters?.length) return;
    const [loaded] = await loadPopularCast([entry.show]);
    setShows((list) => list.map((a) => (
      a.id === entry.id ? { ...a, characters: loaded?.characters ?? [] } : a
    )));
  }, []);

  return { cast, shows, openShow };
}
