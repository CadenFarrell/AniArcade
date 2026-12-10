// "Any popular show": the pool a table plays from when it has no lists, or
// would rather not use them. Every show in the stills pack's index (shared/
// services/stillsPack.js, ~440 of AniList's best-known), filtered by the same
// popularity and year dials the list pool answers to.
//
// AniFrame had it first; AniTune, AniRank and AniGuess read the same index the
// same way, so "popular" means one set of shows wherever it is offered. Pure:
// the caller loads the index and hands it in.
import { franchiseTitleKey } from '../utils/franchise';
import { showFor } from '../utils/stillsFormat';
import { filterByPopularity } from './popularity';
import { yearRangeIsOpen, YEAR_MIN, YEAR_MAX } from './showPool';

// The one `pool` setting, as every settings card offers it. A game whose
// popular pool narrows something further says so in its own help line.
export const POOLS = [
  { id: 'lists', label: 'Our lists', blurb: 'Shows from the table’s own lists.' },
  { id: 'popular', label: 'Any popular show', blurb: 'Any of the best-known shows, watched or not. No list needed.' },
];

export const isPopularPool = (prefs) => prefs?.pool === 'popular';

/**
 * Which of the table's players have each pack show on their list, by the fold
 * the pack keys on: Map<key, Set<playerId>>. In the popular pool this is how a
 * reveal can still say "from Ann's list" for a show that happens to be one.
 */
export function ownersByKey(players, index) {
  const owners = new Map();
  for (const p of players ?? []) {
    for (const anime of p?.animeList ?? []) {
      const show = showFor(index, franchiseTitleKey(anime?.title ?? ''));
      if (!show) continue;
      if (!owners.has(show.key)) owners.set(show.key, new Set());
      owners.get(show.key).add(p.id);
    }
  }
  return owners;
}

/**
 * The pack's shows under the popularity and year dials, each
 * `{ key, file, anilistId, title, alt, year, popularity, cover, owners }`.
 *
 * `title` is the pack's English-first title and `alt` the other one (romaji),
 * or null when they are the same; a title matcher should accept both.
 * `anilistId` is the show's AniList media id — the pack names each show's file
 * after it — or null for a file named some other way.
 */
export function popularShows(index, prefs = {}, players = []) {
  if (!index?.shows?.size) return [];
  let shows = [...index.shows.values()];
  if (!yearRangeIsOpen(prefs.yearFrom, prefs.yearTo)) {
    const from = prefs.yearFrom ?? YEAR_MIN;
    const to = prefs.yearTo ?? YEAR_MAX;
    shows = shows.filter((s) => s.year != null && s.year >= from && s.year <= to);
  }
  shows = filterByPopularity(shows, prefs.popularity);
  const owners = ownersByKey(players, index);
  return shows.map((s) => ({
    key: s.key,
    file: s.file,
    anilistId: /^\d+$/.test(s.file) ? Number(s.file) : null,
    title: s.title,
    alt: s.alt,
    year: s.year,
    popularity: s.popularity,
    cover: s.cover,
    owners: [...(owners.get(s.key) ?? [])],
  }));
}

/**
 * Everything a guess box may suggest, as `{ animeTitle, displayTitle }`: every
 * show in the pack, plus every title on the table's lists. Not the dealt round
 * — a box that only offered the ten answers would be a ten-way multiple choice
 * — and not only the lists, which in the popular pool would leave most answers
 * unsuggestable.
 */
export function popularSuggestions(players, index) {
  const out = [];
  const seen = new Set();
  const add = (animeTitle, displayTitle) => {
    if (!animeTitle || seen.has(animeTitle)) return;
    seen.add(animeTitle);
    out.push({ animeTitle, displayTitle: displayTitle || animeTitle });
  };
  for (const p of players ?? []) for (const a of p?.animeList ?? []) add(a?.title, a?.title);
  for (const s of index?.shows?.values() ?? []) add(s.title, s.alt ?? s.title);
  return out;
}
