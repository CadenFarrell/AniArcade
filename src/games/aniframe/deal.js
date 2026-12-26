// AniFrame's deal, the pure half: which shows a table can be shown, and how a
// dealt frame becomes a question. No network and no storage — the caller
// (services/dealFrames.js) loads the stills pack and hands it in — so the
// choices are testable against a fake index.
import { franchiseTitleKey } from '../../shared/utils/franchise';
import { shuffle } from '../../shared/utils/random';
import { eligibleEntries, lookalikeIndex, releaseYear } from '../../shared/showGuess/showPool';
import { popularShows, popularSuggestions } from '../../shared/showGuess/popularPool';
import { compactStill, showFor, stillsToDeal } from '../../shared/utils/stillsFormat';

// Each frame's crop centres on a point drawn from the middle of the frame. Not
// the exact centre every time (that would teach the table where to look), and
// not the edges, where a 4× crop is mostly letterbox, sky or floor.
const FOCUS_MIN = 0.2;
const FOCUS_MAX = 0.8;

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

  if (prefs.pool === 'popular') {
    return popularShows(index, prefs, players).map((s) => ({
      key: s.key,
      file: s.file,
      animeTitle: s.title,
      displayTitle: s.alt ?? s.title,
      coverImageUrl: s.cover,
      year: s.year,
      owners: s.owners,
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

// Everything the guess box may suggest: shared/showGuess/popularPool.js, where
// AniTune's popular pool reads it too.
export const suggestionPool = popularSuggestions;

/**
 * The order to try shows in: shuffled, with the ones dealt lately (`recent`, a
 * Set newest first) after all the rest, longest ago first. Not preferFresh,
 * which gives up on its memory once too few fresh shows are left: two friends
 * share few shows, so that is every second game, and they got last game's back.
 */
export function dealOrder(pool, { recent = null, rng = Math.random } = {}) {
  const shuffled = shuffle(pool, rng);
  if (!recent?.size) return shuffled;
  const ages = [...recent];
  const age = (e) => ages.indexOf(e.key);
  return [
    ...shuffled.filter((e) => !recent.has(e.key)),
    ...shuffled.filter((e) => recent.has(e.key)).sort((a, b) => age(b) - age(a)),
  ];
}

/** What the device remembers a dealt frame by: its image, which outlives a regenerated pack. */
export const frameKey = (question) => compactStill(question.stillUrl);

// A frame this device has not shown lately, or, once a show has none left, the
// one shown longest ago. `seen` is a Set of frameKeys, newest first. Picked at
// random, a show's dozen frames repeated about one time in ten (Caden's
// playtest, 2026-12-26).
function pickStill(stills, seen, rng) {
  const at = new Map([...(seen ?? [])].map((k, i) => [k, i]));
  const fresh = stills.filter((s) => !at.has(compactStill(s.url)));
  if (fresh.length) return fresh[Math.floor(rng() * fresh.length)];
  return stills.reduce((old, s) => (at.get(compactStill(s.url)) > at.get(compactStill(old.url)) ? s : old));
}

/**
 * One pool entry and its show file → a question, or null when the file holds
 * no frame. The frame and its crop are drawn here, at the deal, so every
 * device in a room — and a resumed local game — shows the same picture zoomed
 * on the same spot. `numbered`: the season counts, so prefer frames that have one.
 */
export function makeQuestion(entry, file, { numbered = false, seen = null, rng = Math.random } = {}) {
  const stills = stillsToDeal(file, { numbered });
  if (!stills.length) return null;
  const still = pickStill(stills, seen, rng);
  const span = FOCUS_MAX - FOCUS_MIN;
  return {
    id: `${entry.file}:${stills.indexOf(still)}`,
    // `slug` is what the shared pool helpers group a show by (lookalikeIndex).
    slug: entry.key,
    animeTitle: entry.animeTitle,
    displayTitle: entry.displayTitle,
    stillUrl: still.url,
    episode: { n: still.n ?? null, title: still.title ?? null },
    // What the season setting grades against; null is graded on the show alone.
    season: still.season ?? null,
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
