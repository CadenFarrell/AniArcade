// The deal: one category a round, decided once on the dealing device. Only the
// category travels (`{ kind, key, label, known }`) — every device rebuilds the
// answers from the room's profiles and its own pack (answers.js), so a genre
// with four hundred shows behind it is not copied into the room.
//
// Pure, with an injectable rng, so a seed is a replay.
import { OFFERS, roundsFor } from './prefs';
import { shuffle } from '../../shared/utils/random';
import { KINDS, buildIndex, categoriesFor } from './answers';
import { resolveShowKey } from '../../shared/utils/facts';
import { isUsed } from './rules';
import { cleanShowsOff, unsharedKeys } from '../../shared/utils/showFilter';

// Weighted order without replacement: heavier kinds tend to come first.
function weightedOrder(kinds, rng) {
  const left = [...kinds];
  const out = [];
  while (left.length) {
    const total = left.reduce((s, k) => s + KINDS[k].weight, 0);
    let r = rng() * total;
    const i = left.findIndex((k) => (r -= KINDS[k].weight) < 0);
    out.push(...left.splice(i < 0 ? left.length - 1 : i, 1));
  }
  return out;
}

// The table's show pick (shared/utils/showFilter.js), as the pack keys the
// index files shows under. RTDB drops an empty list, hence cleanShowsOff.
const offKeys = (pack, showsOff) => new Set(cleanShowsOff(showsOff).flatMap((k) => [k, resolveShowKey(pack, k)]));

/**
 * Every category the opener may take with 'any': what the lists support, less
 * the shows switched off and whatever this game has already played.
 */
export function openCategories(game, deal, index) {
  return categoriesFor(index, offKeys(index.pack, deal?.showsOff)).filter((c) => !isUsed(game, c));
}

/**
 * Deals a game. Returns `{ deal }`, or `{ error, found }` when the lists hold
 * fewer categories than rounds.
 *
 * `settings`: `{ laps, seconds }` (prefs.js), dealt as laps × the players
 * dealt in (prefs.roundsFor), or a direct `rounds`. `pack` is the indexed fact pack
 * or null. A category leans toward shows more of the table holds: a
 * "characters from X" only its importer has seen is a round only they can bid.
 *
 * No kind comes up twice running when another can, and no category twice.
 * "Characters from X" and "main characters from X" count as one show, so the
 * same cast is never asked for twice in a game.
 *
 * With `settings.pick` 'three' or 'any' each round also gets `offers`: its own
 * category and up to two more, of other kinds when there are any, for the opener
 * to choose from. They are dealt after every round has one, so a small list
 * gives fewer offers rather than failing. A missing `pick` is 'random'.
 */
export function dealGame(players, settings, pack = null, rng = Math.random, { recent = null } = {}) {
  const rounds = roundsFor(settings, players.length);
  const index = buildIndex(players, pack);
  // "Shared shows only" is worked out here, for the table being dealt in, and
  // rides on as part of the show pick: 'any' reads it later on other phones.
  const showsOff = [...cleanShowsOff(settings?.showsOff), ...(settings?.sharedOnly ? unsharedKeys(index, players.length) : [])];
  const off = offKeys(pack, showsOff);
  const byKind = new Map();
  for (const cat of shuffle(categoriesFor(index, off), rng)) {
    if (!byKind.has(cat.kind)) byKind.set(cat.kind, []);
    byKind.get(cat.kind).push(cat);
  }
  // Most-held first, with noise, so the lean is a lean and not a wall — and
  // a category this device dealt lately (shared/utils/recentDeals.js) after
  // every one it did not, or the same table met the same top casts each night.
  const stale = (c) => (recent?.has(categoryId(c)) ? 1 : 0);
  for (const list of byKind.values()) {
    list.sort((a, b) => (stale(a) - stale(b)) || ((b.owners + rng() * 1.5) - (a.owners + rng() * 1.5)));
  }

  const usedShows = new Set();
  // The next category, from a kind outside `avoid` when there is one.
  const take = (avoid) => {
    const kinds = [...byKind.keys()].filter((k) => byKind.get(k).length);
    const order = [...weightedOrder(kinds.filter((k) => !avoid.includes(k)), rng), ...kinds.filter((k) => avoid.includes(k))];
    for (const kind of order) {
      const list = byKind.get(kind);
      const i = list.findIndex((c) => !(KINDS[kind].byShow && usedShows.has(c.key)));
      if (i < 0) { list.length = 0; continue; }
      const [{ key, label, known }] = list.splice(i, 1);
      if (KINDS[kind].byShow) usedShows.add(key);
      return { kind, key, label, known };
    }
    return null;
  };

  const cats = [];
  while (cats.length < rounds) {
    const next = take(cats.length ? [cats.at(-1).kind] : []);
    if (!next) break;
    cats.push(next);
  }

  if (cats.length < rounds) {
    return { error: `These lists hold ${cats.length} categor${cats.length === 1 ? 'y' : 'ies'}. This game needs ${rounds}.`, found: cats.length };
  }
  const deal = { rounds, namingMs: (settings?.seconds ?? 60) * 1000, cats };
  if (settings?.pick !== 'three' && settings?.pick !== 'any') return { deal };
  // One more for every round before a third for any, so a short list is shared out.
  const offers = cats.map((c) => [c]);
  for (let n = 1; n < OFFERS; n++) {
    for (const offer of offers) {
      const extra = take(offer.map((c) => c.kind));
      if (extra) offer.push(extra);
    }
  }
  return { deal: { ...deal, pick: settings.pick, offers, showsOff: cleanShowsOff(showsOff) } };
}

/** A category's identity across games: its kind and its key. */
export const categoryId = (c) => `${c.kind}:${c.key}`;
/** The categories a deal asks or offers, for recentDeals. */
export const dealtKeys = (deal) => (deal?.offers?.flat() ?? deal?.cats ?? []).map(categoryId);
