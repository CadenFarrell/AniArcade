import { useEffect, useState } from 'react';
import { loadStillsIndex } from '../../../shared/services/stillsPack';
import { loadFactPack } from '../../../shared/services/factPack';
import { popularShowList } from '../utils/deck';

// The popular pool's shows for a setup screen or lobby's counts, loaded only
// once the table picks "Any popular show". `undefined` while it loads, `null`
// when the show list could not be reached (Start then tries again in the deal).
// The fact pack is asked for alongside, for the score mode's count; it failing
// only leaves that mode without cards.
export function usePopularShowList(enabled) {
  const [list, setList] = useState(undefined);
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    Promise.all([loadStillsIndex(), loadFactPack()]).then(([index, facts]) => {
      if (live) setList(index ? popularShowList(index, facts) : null);
    });
    return () => { live = false; };
  }, [enabled]);
  return list;
}
