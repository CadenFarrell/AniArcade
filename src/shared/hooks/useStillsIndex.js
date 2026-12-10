import { useEffect, useState } from 'react';
import { loadStillsIndex } from '../services/stillsPack';

// The stills pack's index for a setup screen or lobby: which shows have frames,
// so "N shows in play" counts what can actually be dealt. `undefined` while it
// loads, `null` when it could not be reached (the screen says so; Start then
// tries again, since a failed load is forgotten).
//
// `enabled` false loads nothing and stays `undefined`: a game whose list pool
// never reads the pack (AniTune, AniRank, AniGuess) asks only once the table
// picks "Any popular show".
export function useStillsIndex(enabled = true) {
  const [index, setIndex] = useState(undefined);
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    loadStillsIndex().then((loaded) => { if (live) setIndex(loaded); });
    return () => { live = false; };
  }, [enabled]);
  return index;
}
