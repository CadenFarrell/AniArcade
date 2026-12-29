// Loads the main cast of a random handful of popular shows (shared/utils/
// popularCast.js), for AniRank's character cards and AniGuess's and AniFake's characters in
// the "Any popular show" pool.
//
// A SAMPLE, never the whole pool: each show is one cast-pack file, and a few
// hundred of them is megabytes for a game that deals ten cards or one
// character a player. A fresh sample each deal still reaches every show over
// a few games. Same-origin static files only (no third-party request), and a
// file that will not load just leaves its show out.
import { loadPackPages } from './castPack';
import { castFromPages } from '../utils/popularCast';
import { inNameStyle } from '../utils/dubNames';
import '../utils/dubNameTable';
import { currentNameStyle, loadNames } from './nameStyle';
import { shuffle } from '../utils/random';

export const POPULAR_CAST_SHOWS = 16;

/** `shows` are popularShows' entries; resolves to list entries with their main cast. */
export async function loadPopularCast(shows, { count = POPULAR_CAST_SHOWS, rng = Math.random } = {}) {
  const sample = shuffle((shows ?? []).filter((s) => s?.anilistId), rng).slice(0, count);
  if (!sample.length) return [];
  const style = currentNameStyle();
  // The pack holds AniList's own names, so they are put into the ones this device
  // or its room reads here (dubNames.js). Without the list for that, no cast: the
  // same people would come up under two names.
  const [pages, named] = await Promise.all([
    loadPackPages(sample.map((s) => s.anilistId)),
    loadNames(style).then(() => true, () => false),
  ]);
  if (!named) return [];
  return inNameStyle({ animeList: castFromPages(sample, pages) }, style).animeList;
}
