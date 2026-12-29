// Builds the ten cards a round is played with. Pure and offline: every field it
// reads is already on a saved profile, so local play touches no network — the
// property CLAUDE.md asks callers to preserve.
//
// Two pools, chosen by the axis (see ../axes.js): the shows on a profile, or the
// characters inside them. Both end up as the same card shape, so rules.js and
// RankBoard never learn which one they are holding:
//
//   { id, title, subtitle, imageUrl, value }
//
// `value` is the number the axis ranks by, already extracted — null on an
// opinion axis, where there is nothing objective to sort. Stamping it here is
// what keeps rules.js free of any knowledge of what is being ranked.
import { characterNameKey, normalizeCharacter } from '../../../shared/utils/character';
import { hasPortrait, isDealable } from '../../../shared/utils/characterPool';
import { franchiseTitleKey } from '../../../shared/utils/franchise';
import { shuffle } from '../../../shared/utils/random';
import { withoutShows } from '../../../shared/utils/showFilter';
import { resolveShowKey } from '../../../shared/utils/facts';
import { popularShows } from '../../../shared/showGuess/popularPool';
import { BOARD_SIZE } from '../rules';
import { getAxis } from '../axes';

// One entry per franchise. Grouped by title rather than by AniList relations
// because this runs against an already-saved profile, where relation data is
// long gone — franchiseTitleKey is the offline half of shared/utils/franchise.js.
//
// Without this a four-season run puts four near-identical cards on the board and
// the round turns into a memory test about which season was which.
function collapseFranchises(animeList, axis) {
  const byFranchise = new Map();
  for (const anime of animeList || []) {
    const key = franchiseTitleKey(anime.title);
    if (!key) continue;
    const value = axis.kind === 'fact' ? axis.valueFor(anime) : null;
    // A fact axis needs its number, and an entry saved before the import carried
    // one simply is not eligible for THIS axis — it may still be for another.
    if (axis.kind === 'fact' && value == null) continue;

    const existing = byFranchise.get(key);
    // Keep the lowest-valued season: for the year axis that is the franchise's
    // debut, which is the one people actually date and is stable regardless of
    // which seasons happen to be on a given profile.
    const better = !existing
      || (value != null && existing.value != null && value < existing.value);
    if (better) {
      byFranchise.set(key, {
        id: key,
        title: anime.title,
        subtitle: '',
        imageUrl: anime.coverImageUrl || '',
        value,
      });
    }
  }
  return byFranchise;
}

// One entry per character, keyed by folded name so the same person listed under
// three season titles is one card — the same identity rule AniGuess uses, and
// the reason ids are not used (AniList ids and the Date.now() ids on older
// hand-made entries share no id space, and the same person appears under several season titles).
function collapseCharacters(animeList, axis) {
  const byName = new Map();
  for (const anime of animeList || []) {
    for (const raw of anime.characters || []) {
      const char = normalizeCharacter(raw);
      const key = characterNameKey(char?.name);
      if (!key) continue;
      const value = axis.kind === 'fact' ? axis.valueFor(char) : null;
      if (axis.kind === 'fact' && value == null) continue;

      const existing = byName.get(key);
      // Keep the best-known copy: the highest favourites count is the one
      // mergeCharacterEdges already settled on across seasons, and a copy with a
      // portrait beats one without, since the card renders it.
      const better = !existing
        || (value != null && existing.value != null && value > existing.value)
        || (!hasPortrait(existing.imageUrl) && hasPortrait(char.imageUrl));
      if (better) {
        byName.set(key, {
          id: key,
          title: char.name,
          subtitle: anime.title || '',
          imageUrl: char.imageUrl || '',
          value,
        });
      }
    }
  }
  for (const [key, card] of byName) if (!isDealable({ name: card.title, imageUrl: card.imageUrl })) byName.delete(key);
  return byName;
}

/**
 * The cards eligible for a round.
 *
 * sharedOnly keeps only entries every player has, matching AniTune rather than
 * AniGuess: everyone ranks the same ten cards at the same time, so a card only
 * one player has seen is a guaranteed blind guess for the rest.
 *
 * `showsOff` is the table's pick of shows to leave out (shared/utils/
 * showFilter.js): taken off each list first, so a character from a show that
 * is off goes with it, and the players stay, so "shared" still means all.
 */
export function eligibleItems(players, { axis, sharedOnly = true, showsOff = [] } = {}) {
  if (!players?.length) return [];
  const resolved = getAxis(axis);
  const collapse = resolved.items === 'characters' ? collapseCharacters : collapseFranchises;

  const counts = new Map(); // key -> { entry, owners }
  for (const player of withoutShows(players, showsOff)) {
    for (const [key, entry] of collapse(player.animeList, resolved)) {
      if (!counts.has(key)) counts.set(key, { entry, owners: new Set() });
      const slot = counts.get(key);
      slot.owners.add(player.id);
      // Prefer the lowest value seen across players, so two lists disagreeing
      // about which season they saved can't change the answer.
      if (entry.value != null && slot.entry.value != null && entry.value < slot.entry.value) {
        slot.entry = entry;
      }
    }
  }

  return [...counts.values()]
    .filter((c) => !sharedOnly || c.owners.size === players.length)
    .map((c) => c.entry);
}

// Probes, not axes anyone plays: `kind` and `items` are the only two fields
// eligibleItems reads, and getAxis hands back an object that already carries
// them rather than trying to look it up.
const OPINION_SHOWS = { kind: 'opinion', items: 'shows' };
const OPINION_CHARACTERS = { kind: 'opinion', items: 'characters' };

/**
 * How many cards each opinion pool holds: { shows, characters }.
 *
 * An opinion axis applies no value filter — every show and every character is
 * eligible — so its count depends on nothing but which pool it draws from. The
 * setup screens need a count per custom prompt for the picker badges, and every
 * prompt a player has written shares one of these two numbers; counting them
 * individually would be a fresh pass over every player's whole list per prompt.
 */
export function opinionPoolCounts(players, { sharedOnly = true, showsOff = [] } = {}) {
  return {
    shows: eligibleItems(players, { axis: OPINION_SHOWS, sharedOnly, showsOff }).length,
    characters: eligibleItems(players, { axis: OPINION_CHARACTERS, sharedOnly, showsOff }).length,
  };
}

/**
 * Draws a round.
 *
 * Returns { deck, candidates, enough }. `candidates` and `enough` exist so the
 * setup screen can say *why* it will not start — with a small shared list, or an
 * axis whose field no profile has been re-imported for, this is the ordinary
 * failure rather than an edge case, and AniTune's "No playable songs found" is
 * the precedent for explaining it rather than disabling a button.
 *
 * `recent` (card ids) is what this device dealt lately, this match's earlier
 * rounds included: those cards are reached for last, then the ten are shuffled
 * again, or a repeat would always be a blind round's last card.
 */
export function buildDeck(players, {
  axis, size = BOARD_SIZE, sharedOnly = true, showsOff = [], items = null, perShow = null, recent = null, rng = Math.random,
} = {}) {
  // `items`: cards already worked out from somewhere other than the table's
  // lists — the popular pool (popularItems) — dealt exactly as a list's are.
  const candidates = items ?? eligibleItems(players, { axis, sharedOnly, showsOff });
  if (candidates.length < size) {
    return { deck: [], candidates: candidates.length, enough: false };
  }
  const mixed = shuffle(candidates, rng);
  const lean = Boolean(recent?.size);
  const shuffled = lean ? [...mixed.filter((c) => !recent.has(c.id)), ...mixed.filter((c) => recent.has(c.id))] : mixed;
  const drawn = perShow ? capPerShow(shuffled, perShow, size) : shuffled.slice(0, size);
  const deck = perShow || lean ? shuffle(drawn, rng) : drawn;
  return { deck, candidates: candidates.length, enough: true };
}

// The popular pool's character rounds: one show's main cast could be a third of
// the board (3 of 10 from Saiki K. in the check that found it), in a pool where
// nobody chose the shows and one a player has not seen should cost them little.
export const POPULAR_PER_SHOW = 2;

// The first `size` of `cards` taking at most `perShow` from any one show (a
// character card's subtitle), then the ones passed over, so a thin pool still
// fills the board: a preference, never a refusal. The caller shuffles again, or
// those extras would always be a blind round's last cards.
function capPerShow(cards, perShow, size) {
  const taken = new Map();
  const kept = [];
  const over = [];
  for (const card of cards) {
    const n = taken.get(card.subtitle) ?? 0;
    // A show card has no subtitle, and is never two of anything.
    if (card.subtitle && n >= perShow) { over.push(card); continue; }
    taken.set(card.subtitle, n + 1);
    kept.push(card);
  }
  return [...kept, ...over].slice(0, size);
}

/**
 * The popular pool's cards for an axis. `animeList` is the pool in a profile's
 * own anime shape (services/popularDeck.js), so it goes through the very
 * collapse a list does — one owner, nothing to share — and a card from it
 * cannot differ from the same show's card off a list.
 */
export function popularItems(animeList, axis) {
  return eligibleItems([{ id: 'popular', animeList: animeList ?? [] }], { axis, sharedOnly: false });
}

/**
 * The popular pool's shows as list entries: the stills pack's index (title,
 * cover, year, popularity) joined to the fact pack's AniList score by the same
 * franchise fold both key on. `facts` may be null (not loaded, or not needed):
 * every show then has no score, and the score mode has no cards — never a
 * made-up zero.
 */
export function popularShowList(index, facts) {
  return popularShows(index, {}).map((s) => ({
    id: s.anilistId ? `anilist_anime_${s.anilistId}` : s.key,
    title: s.title,
    coverImageUrl: s.cover || '',
    startDate: { year: s.year },
    popularity: s.popularity,
    averageScore: facts?.shows?.get(resolveShowKey(facts, s.key))?.averageScore ?? null,
  }));
}
