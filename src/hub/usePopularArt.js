import { useEffect, useState } from 'react';

// Popular shows and faces for a visitor with no list of their own
// (popularArt.js, shaped like a profile), or null until they arrive. Imported
// only when `needed`: a player with a list, nearly every visit, never downloads it,
// and the startup budget (.size-limit.js) never carries it.
//
// A failed import answers with an empty list rather than null, so what waits on
// it stops waiting and PosterWall hangs the arcade's own print.
const NONE = { animeList: [] };

export function usePopularArt(needed) {
  const [art, setArt] = useState(null);
  useEffect(() => {
    if (!needed || art) return undefined;
    let live = true;
    import('./popularArt').then((m) => { if (live) setArt(m.POPULAR); }, () => { if (live) setArt(NONE); });
    return () => { live = false; };
  }, [needed, art]);
  return art;
}
