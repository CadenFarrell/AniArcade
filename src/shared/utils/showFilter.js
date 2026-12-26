// "Which shows are in play": the table's own pick of which of its shows a game
// may deal from, the same in every game that draws from the lists.
//
// Stored per game as `showsOff` in that game's prefs — the shows switched OFF,
// never the ones on. That way round is the AniQuiz `topicsOff` precedent and the
// reason is the same: a show imported after the pick was made is on, so a new
// list never arrives half-excluded, and a table that never opens the picker
// plays exactly what it always played. An empty list is the default and means
// "every show".
//
// A show is named by `franchiseTitleKey` — the arcade's show key (AniRank's
// card id, AniQuiz's subject, the fact pack's key) — so "Attack on Titan" and
// "Attack on Titan Season 2" are one row in the picker and one switch, and a
// pick made in AniRank means the same shows if a table copies it to AniQuiz.
//
// **What a pick narrows, and what it never touches.** It narrows the POOL a
// game deals from and the count its setup screen shows, through the pool
// function's own `showsOff` option, so the two cannot disagree. It never
// touches the players themselves: faces (`portraitsFor`), the answer and decoy
// indexes (AniName's, AniChain's, AniPeek's, AniSketch's, AniGuess's
// suggestions) and anything else that reads a whole list keep reading it whole,
// because an excluded show is still a show a player knows — a guess naming it is
// still a guess, and a face from it is still that player's face.
import { characterNameKey } from './character';
import { franchiseTitleKey } from './franchise';

/** The key a show is switched off by. */
export const showKey = (title) => franchiseTitleKey(title ?? '');

/**
 * A stored pick, repaired: a list of non-empty strings, de-duplicated, or [].
 * RTDB drops an empty array (so a room hands back undefined) and a saved blob
 * is only shape-checked by mergePrefs (an array of junk passes), so every
 * reader goes through this.
 */
export function cleanShowsOff(value) {
  if (!Array.isArray(value)) {
    // A room can hand an array back as an index-keyed object.
    if (value && typeof value === 'object') return cleanShowsOff(Object.values(value));
    return [];
  }
  return [...new Set(value.filter((v) => typeof v === 'string' && v))];
}

/**
 * Each player with the switched-off shows taken off their list. Characters
 * live under their show's entry, so they go with it. Returns the same array
 * (not a copy) when nothing is off, so a memo keyed on it does not churn.
 */
export function withoutShows(players, showsOff) {
  const off = new Set(cleanShowsOff(showsOff));
  if (!off.size || !players) return players;
  return players.map((p) => {
    const list = p?.animeList ?? [];
    const kept = list.filter((a) => !off.has(showKey(a?.title)));
    return kept.length === list.length ? p : { ...p, animeList: kept };
  });
}

/**
 * One row per show across the table, for the picker: `{ key, title, imageUrl,
 * owners }`, owners being the names of the players who have it. A franchise
 * listed as several seasons is one row, titled by its shortest title (the
 * series name rather than "Season 3") with the first cover found.
 * Alphabetical, so a long list is scannable.
 */
export function tableShows(players) {
  const rows = new Map();
  for (const p of players ?? []) {
    for (const a of p?.animeList ?? []) {
      if (!a?.title) continue;
      const key = showKey(a.title);
      let row = rows.get(key);
      if (!row) {
        row = { key, title: a.title, imageUrl: a.coverImageUrl ?? null, owners: [] };
        rows.set(key, row);
      }
      if (a.title.length < row.title.length) row.title = a.title;
      if (!row.imageUrl && a.coverImageUrl) row.imageUrl = a.coverImageUrl;
      const name = p.name ?? '';
      if (name && !row.owners.includes(name)) row.owners.push(name);
    }
  }
  return [...rows.values()].sort((x, y) => x.title.localeCompare(y.title, undefined, { sensitivity: 'base' }));
}

/**
 * The show keys of these titles, de-duplicated: what a show-level pool (AniTune's
 * entries, AniGuess's assignable shows) hands the picker as its `onlyShows`.
 */
export function showKeysOf(titles) {
  return [...new Set((titles ?? []).filter(Boolean).map(showKey))];
}

/**
 * Every show, on any seated list, whose cast holds one of these characters (by
 * the folded name a character pool keys on). What a character-level pool hands
 * the picker as its `onlyShows`: a pool entry names ONE show (`series`), but the
 * same person listed under two franchises is one entry, and `withoutShows` only
 * takes them out of the deal once every show holding them is off — so each of
 * those shows can still deal them, and each belongs in the list.
 */
export function showsWithCharacters(players, characterIds) {
  const ids = new Set(characterIds ?? []);
  const keys = new Set();
  if (!ids.size) return [];
  for (const p of players ?? []) {
    for (const a of p?.animeList ?? []) {
      if (!a?.title) continue;
      if ((a.characters ?? []).some((c) => ids.has(characterNameKey(c?.name)))) keys.add(showKey(a.title));
    }
  }
  return [...keys];
}

/** How many of these rows a pick leaves on. */
export function countOn(rows, showsOff) {
  const off = new Set(cleanShowsOff(showsOff));
  return rows.reduce((n, r) => n + (off.has(r.key) ? 0 : 1), 0);
}

/**
 * The keys of the shows on EVERY player's list: what the "Shared shows only"
 * switch of AniName and AniDodge hands the picker as its `onlyShows`.
 */
export function sharedShowKeys(players) {
  const lists = (players ?? []).map((p) => new Set((p?.animeList ?? []).filter((a) => a?.title).map((a) => showKey(a.title))));
  if (!lists.length) return [];
  return [...lists[0]].filter((k) => lists.every((l) => l.has(k)));
}

/**
 * The same switch on an answer index (`shows`: key → { owners }), as keys to
 * add to a `showsOff`: the shows somebody holds and somebody else does not.
 * Off the index rather than the titles, because the index has already joined
 * the seasons the fact pack files as one show.
 */
export function unsharedKeys(index, tableSize) {
  return [...index.shows.values()].filter((s) => s.owners.size && s.owners.size < tableSize).map((s) => s.key);
}
