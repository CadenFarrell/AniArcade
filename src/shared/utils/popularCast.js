// The characters of the "Any popular show" pool (shared/showGuess/popularPool.js),
// in exactly the shape an imported list carries them, so a game deals them
// through the same code it deals a list with. Pure: the caller loads the cast
// pack's pages (shared/services/castPack.js loadPackPages) and hands them in.
//
// Only the MAIN cast (settled with Caden, 2026-12-10, for AniGuess): the
// table has to know who a character is to answer questions about them, and
// in this pool nobody chose the shows. AniRank's character cards draw from the
// same pool.
import { filterAndMapCharacterEdges } from './anilistFormat';
import { hasPortrait } from './characterPool';

// A show's edges across every page the pack holds for it ('id:1', 'id:2', …),
// stopping at the first page it lacks.
export function edgesFor(pages, anilistId) {
  const edges = [];
  for (let n = 1; ; n += 1) {
    const page = pages?.get(`${anilistId}:${n}`);
    if (!page) break;
    edges.push(...(page.edges ?? []));
  }
  return edges;
}

/**
 * Popular shows (popularShows' entries) and their pack pages → list entries
 * `{ id, title, coverImageUrl, startDate, popularity, characters }`, the
 * profile's own anime shape. A show the pack has no main cast for is left out,
 * and so is a character with no portrait: every game that deals one draws it.
 */
export function castFromPages(shows, pages) {
  const out = [];
  for (const show of shows ?? []) {
    if (!show?.anilistId) continue;
    const firstPage = pages?.get(`${show.anilistId}:1`);
    const characters = filterAndMapCharacterEdges(edgesFor(pages, show.anilistId), {
      mainOnly: true,
      genres: firstPage?.genres ?? [],
    }).filter((c) => hasPortrait(c.imageUrl));
    if (!characters.length) continue;
    out.push({
      id: `anilist_anime_${show.anilistId}`,
      title: show.title,
      coverImageUrl: show.cover || '',
      startDate: { year: show.year },
      popularity: show.popularity,
      characters,
    });
  }
  return out;
}
