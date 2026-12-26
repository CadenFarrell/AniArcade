// The show pool shared by every "name the show" game (AniTune, AniFrame): which
// shows a table can be asked about, who owns each, and which other shows a
// partial guess could be confused with. Moved out of AniTune's questionPool.js
// when AniFrame needed the same answers — a second copy of "eligible" is how
// two setup screens start counting differently from what gets dealt.
//
// Option names keep AniTune's spelling (`sharedSongsOnly`), because that is the
// key AniTune's saved prefs and rooms already carry; AniFrame maps its own
// `sharedOnly` onto it.
import { franchiseTitleKey } from '../utils/franchise';
import { normalizeTitle } from '../utils/ranking';
import { withoutShows } from '../utils/showFilter';
import { answerAbbreviations } from '../utils/showAbbreviations';
import { distinctiveWords } from './titleMatch';
import { filterByPopularity, DEFAULT_POPULARITY_ID } from './popularity';
// The bounds of the release-year dial. Sentinels rather than nulls so the two
// setup screens can drive it with a pair of plain NumberInputs, and so "the
// range is untouched" is a comparison anyone can make (see yearRangeIsOpen).
// The floor is below the oldest thing AnimeThemes carries; the ceiling is far
// enough out that it never needs revisiting.
export const YEAR_MIN = 1960;
export const YEAR_MAX = 2100;

// AniList stores a FuzzyDate; the 1900 floor rejects its placeholder dates, not
// genuinely old anime. Same rule anirank/axes.js's release-year axis uses — and
// the same reason: a stat that is absent has to read as "not eligible", never as
// a silent zero.
export function releaseYear(anime) {
  const year = Number(anime?.startDate?.year);
  return Number.isFinite(year) && year > 1900 ? year : null;
}

// Whether the year dial is doing anything. Load-bearing rather than tidy: while
// the range is untouched, shows with no stored date must stay in the pool, and
// the moment it is narrowed they cannot be judged and have to go. Deciding that
// by "is the filter on" instead of per-show keeps a pre-stats profile playable.
export function yearRangeIsOpen(from, to) {
  return (from ?? YEAR_MIN) <= YEAR_MIN && (to ?? YEAR_MAX) >= YEAR_MAX;
}

/**
 * The anime eligible to be asked about, each with the players who own it.
 *
 * sharedSongsOnly is deliberately stricter than AniGuess's sharedShowsOnly.
 * There, one player is the guesser and the rest answer questions, so a show
 * only needs *one other* player to know it. Here everyone hears the same clip
 * and guesses at once, so a show is only fair if *every* player has it —
 * otherwise someone is guaranteed to be guessing blind.
 *
 * With the toggle off, the pool is the union of everyone's lists.
 * Either way entries are deduped by normalised title, since the same show can
 * appear in several players' lists under slightly different spellings.
 *
 * `owners` was always computed here and thrown away at the return. It is the
 * reveal's "whose list did this come from" line — AMQ calls it rig — and it is
 * the cheapest social hook in the game, so it now comes out with the anime.
 *
 * `showsOff` is the table's pick of shows to leave out (shared/utils/
 * showFilter.js), taken off each list first — the players stay, so "shared"
 * still means every one of them.
 */
export function eligibleEntries(players, {
  sharedSongsOnly = true,
  popularity = DEFAULT_POPULARITY_ID,
  yearFrom = YEAR_MIN,
  yearTo = YEAR_MAX,
  showsOff = [],
} = {}) {
  if (!players?.length) return [];

  const byTitle = new Map();
  for (const player of withoutShows(players, showsOff)) {
    for (const anime of player.animeList || []) {
      const key = normalizeTitle(anime.title);
      if (!key) continue;
      if (!byTitle.has(key)) byTitle.set(key, { anime, owners: new Set() });
      byTitle.get(key).owners.add(player.id);
    }
  }

  const entries = [...byTitle.values()];
  let kept = sharedSongsOnly
    ? entries.filter((e) => e.owners.size === players.length)
    : entries;

  if (!yearRangeIsOpen(yearFrom, yearTo)) {
    kept = kept.filter((e) => {
      const year = releaseYear(e.anime);
      return year != null && year >= (yearFrom ?? YEAR_MIN) && year <= (yearTo ?? YEAR_MAX);
    });
  }

  // filterByPopularity ranks the anime themselves, so hand it those and map the
  // survivors back. It returns its input untouched when the pool cannot answer
  // the popularity question at all, which is what keeps a pre-stats profile from
  // playing a round of nothing.
  const animeKept = new Set(filterByPopularity(kept.map((e) => e.anime), popularity));
  return kept
    .filter((e) => animeKept.has(e.anime))
    .map((e) => ({ anime: e.anime, owners: [...e.owners] }));
}

// The same pool without the ownership, for every caller that only wants a count
// or a list. Defined in terms of eligibleEntries so the two can never disagree
// about what "eligible" means.
export function getEligibleAnimeList(players, options = {}) {
  return eligibleEntries(players, options).map((e) => e.anime);
}

// The "N shows in play" readout both setup screens print. A settings object is a
// valid options object — the pool keys are named identically on purpose — so
// this is deliberately thin; it exists so the two screens cannot count
// differently from each other or from what prepareQuestions will deal.
export function eligibleCount(players, settings) {
  return eligibleEntries(players, settings ?? {}).length;
}

// True when a shared-songs game is actually playable — the UI needs this to
// explain why Start is disabled, the same way PlayerSetup does for AniGuess.
// Deliberately asks only the shared-lists question: a Start button greyed out by
// the popularity dial should say so in the dial's own words, not here.
export function hasSharedAnime(players) {
  return getEligibleAnimeList(players, { sharedSongsOnly: true }).length > 0;
}

// At most this many lookalike names per song. Stamped onto every dealt
// question and copied into the room, so it stays a handful of strings.
const MAX_LOOKALIKES = 12;

/**
 * → (question) => the names of OTHER shows in the pool that share a distinctive
 * word or an abbreviation with it (titleMatch.isCorrectTitleGuess's `lookalikes`).
 *
 * A partial guess ("death") is an answer only if it picks out one show; the
 * matcher cannot see the pool, so the deal hands each question the few names
 * it could be confused with. "Other" is by franchise (franchiseTitleKey), so a
 * second season is never a lookalike of the first — any season of the right
 * show is the right answer.
 */
export function lookalikeIndex(pool = []) {
  const shows = new Map();
  for (const q of pool) {
    if (!q?.slug || shows.has(q.slug)) continue;
    const names = [q.animeTitle, q.displayTitle].filter(Boolean);
    shows.set(q.slug, {
      names: [...new Set(names)],
      keys: new Set(names.map((n) => franchiseTitleKey(n))),
      words: new Set(names.flatMap((n) => distinctiveWords(n))),
      abbrs: new Set(names.flatMap((n) => answerAbbreviations(n))),
    });
  }
  return (question) => {
    const self = shows.get(question.slug)
      ?? { keys: new Set([question.animeTitle, question.displayTitle].filter(Boolean).map((n) => franchiseTitleKey(n))) };
    const words = new Set([question.animeTitle, question.displayTitle].filter(Boolean).flatMap((n) => distinctiveWords(n)));
    const abbrs = [question.animeTitle, question.displayTitle].filter(Boolean).flatMap((n) => answerAbbreviations(n));
    const out = [];
    const byInitials = [];
    for (const [slug, show] of shows) {
      if (slug === question.slug) continue;
      if ([...show.keys].some((k) => self.keys.has(k))) continue;
      // One that shares only an abbreviation is kept apart and put first, so a
      // long run of shared words cannot push it past the cap.
      const initials = abbrs.some((a) => show.abbrs.has(a));
      if (!initials && ![...show.words].some((w) => words.has(w))) continue;
      const into = initials ? byInitials : out;
      for (const n of show.names) if (!into.includes(n)) into.push(n);
    }
    return [...byInitials, ...out].slice(0, MAX_LOOKALIKES);
  };
}
