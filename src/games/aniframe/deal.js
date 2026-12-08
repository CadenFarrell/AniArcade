// AniFrame's deal, the pure half: which shows a table can be shown, and how a
// dealt frame becomes a question. No network and no storage — the caller
// (services/dealFrames.js) loads the stills pack and hands it in — so the
// choices are testable against a fake index.
import { franchiseTitleKey } from '../../shared/utils/franchise';
import { shuffle } from '../../shared/utils/random';
import { preferFresh } from '../../shared/utils/recentDeals';
import {
  eligibleEntries, lookalikeIndex, releaseYear, yearRangeIsOpen, YEAR_MIN, YEAR_MAX,
} from '../../shared/showGuess/showPool';
import { filterByPopularity } from '../../shared/showGuess/popularity';
import { showFor, stillsToDeal } from '../../shared/utils/stillsFormat';

// Each frame's crop centres on a point drawn from the middle of the frame. Not
// the exact centre every time (that would teach the table where to look), and
// not the edges, where a 4× crop is mostly letterbox, sky or floor.
const FOCUS_MIN = 0.2;
const FOCUS_MAX = 0.8;

// Which of the table's players have this show on their list, by the same fold
// the pack keys on. In the 'popular' pool this is how the reveal can still say
// "from Ann's list" for a show that happens to be one.
function ownersByKey(players, index) {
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
 * The shows this table can be dealt, each joined to its stills-pack entry:
 * `{ key, file, animeTitle, displayTitle, coverImageUrl, year, owners }`.
 *
 * 'lists' is AniTune's pool exactly (eligibleEntries: shared-only, popularity,
 * years, the shows left out), narrowed to the shows the pack has frames for.
 * The answer is then the player's own title for the show — what they would
 * type — with the pack's romaji as the alternate the matcher also accepts.
 *
 * 'popular' is every show in the pack, filtered by the same popularity and year
 * dials. The show picker is a pick from the table's lists, so it does not apply.
 */
export function framePool(players, prefs = {}, index) {
  if (!index?.shows?.size) return [];
  const owners = ownersByKey(players, index);

  if (prefs.pool === 'popular') {
    let shows = [...index.shows.values()];
    if (!yearRangeIsOpen(prefs.yearFrom, prefs.yearTo)) {
      const from = prefs.yearFrom ?? YEAR_MIN;
      const to = prefs.yearTo ?? YEAR_MAX;
      shows = shows.filter((s) => s.year != null && s.year >= from && s.year <= to);
    }
    shows = filterByPopularity(shows, prefs.popularity);
    return shows.map((s) => ({
      key: s.key,
      file: s.file,
      animeTitle: s.title,
      displayTitle: s.alt ?? s.title,
      coverImageUrl: s.cover,
      year: s.year,
      owners: [...(owners.get(s.key) ?? [])],
    }));
  }

  const out = [];
  const seen = new Set();
  const entries = eligibleEntries(players, {
    sharedSongsOnly: prefs.sharedOnly !== false,
    popularity: prefs.popularity,
    yearFrom: prefs.yearFrom,
    yearTo: prefs.yearTo,
    showsOff: prefs.showsOff ?? [],
  });
  for (const { anime, owners: who } of entries) {
    const show = showFor(index, franchiseTitleKey(anime.title ?? ''));
    // Two list titles that fold to one franchise (a sequel listed on its own)
    // are one show here, or it could be dealt twice.
    if (!show || seen.has(show.key)) continue;
    seen.add(show.key);
    out.push({
      key: show.key,
      file: show.file,
      animeTitle: anime.title,
      displayTitle: show.alt && show.alt !== anime.title ? show.alt : show.title,
      coverImageUrl: anime.coverImageUrl || show.cover,
      year: releaseYear(anime) ?? show.year,
      owners: who,
    });
  }
  return out;
}

/**
 * Everything the guess box may suggest: every show in the pack, plus every
 * title on the table's lists. Not the dealt round — a box that only offered
 * the ten answers would be a ten-way multiple choice — and not only the lists,
 * which in the 'popular' pool would leave most answers unsuggestable.
 */
export function suggestionPool(players, index) {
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

/** The order to try shows in: shuffled, with shows dealt lately pushed out when enough are left. */
export function dealOrder(pool, { recent = null, count = 10, rng = Math.random } = {}) {
  return preferFresh(shuffle(pool, rng), (e) => e.key, recent, count);
}

/**
 * One pool entry and its show file → a question, or null when the file holds
 * no frame the spoiler setting allows. The frame and its crop are drawn here,
 * at the deal, so every device in a room — and a resumed local game — shows
 * the same picture zoomed on the same spot.
 */
export function makeQuestion(entry, file, { laterSeasons = false, rng = Math.random } = {}) {
  const stills = stillsToDeal(file, { laterSeasons });
  if (!stills.length) return null;
  const at = Math.floor(rng() * stills.length);
  const still = stills[at];
  const span = FOCUS_MAX - FOCUS_MIN;
  return {
    id: `${entry.file}:${at}`,
    // `slug` is what the shared pool helpers group a show by (lookalikeIndex).
    slug: entry.key,
    animeTitle: entry.animeTitle,
    displayTitle: entry.displayTitle,
    stillUrl: still.url,
    episode: { n: still.n ?? null, title: still.title ?? null },
    focus: { x: +(FOCUS_MIN + rng() * span).toFixed(3), y: +(FOCUS_MIN + rng() * span).toFixed(3) },
    coverImageUrl: entry.coverImageUrl || null,
    year: entry.year ?? null,
    owners: entry.owners ?? [],
  };
}

/**
 * The dealt questions, each stamped with the other shows in the pool a partial
 * guess could be confused with (the shared matcher's `lookalikes`).
 */
export function withLookalikes(questions, pool) {
  const lookalikesFor = lookalikeIndex(pool.map((e) => ({ slug: e.key, animeTitle: e.animeTitle, displayTitle: e.displayTitle })));
  return questions.map((q) => ({ ...q, lookalikes: lookalikesFor(q) }));
}
