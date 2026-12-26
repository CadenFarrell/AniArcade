// Which season of its show each AniList entry is, for AniFrame's season
// setting. AniList has no such field: a show is a chain of separate entries,
// and "season 3" lives only in how their titles are written.
//
// The rule throughout is null over a guess. A frame with no season is graded on
// its show alone (shared/showGuess/rules.js), which costs a table nothing; a
// wrong number tells somebody who was right that they were wrong.
//
// Pure and Node-safe: only the generator (generateStills.js) reads it. What it
// still gets wrong is corrected by hand in stillsSeasons.js.

// Above this, a run is a long-runner (Naruto, One Piece, Hunter x Hunter) that
// sites cut into "seasons" each their own way, so no number is the right one
// for any of its show.
export const LONG_RUN = 60;

const WORDS = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7 };
const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };

/** The season a title states outright ("Season 3 Part 2", "2nd Season", "II"), or null. */
export function statedSeason(title) {
  const t = String(title ?? '').toLowerCase();
  const plain = /\bseason\s*(\d{1,2})\b/.exec(t) ?? /\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/.exec(t) ?? /\bs(\d{1,2})\s*$/.exec(t);
  if (plain) return Number(plain[1]) || null;
  const word = /\b(first|second|third|fourth|fifth|sixth|seventh)\s+season\b/.exec(t);
  if (word) return WORDS[word[1]];
  // Numerals close a title, bar a "Part 2" after them ("Overlord II").
  const roman = /\s(ii|iii|iv|vi|v)\s*(?:[:,-]?\s*(?:part|cour)\s*\d+)?\s*$/.exec(t);
  return roman ? ROMAN[roman[1]] : null;
}

const isFinal = (titles) => titles.some((t) => /\bfinal season\b/i.test(t));
const isLaterPart = (titles) => titles.some((t) => /\b(?:part|cour)\s*(?:[2-9]|ii|iii)\b/i.test(t) || /\b(?:2nd|second)\s+cour\b/i.test(t));

const airKey = (d) => (d?.year ?? 9999) * 10000 + (d?.month ?? 99) * 100 + (d?.day ?? 99);

/**
 * Map<id, season | null> for one franchise. `members` are
 * `{ id, titles: string[], format, startDate, episodes }`; `overrides` is
 * stillsSeasons.js, id -> season or null, which beats everything here.
 *
 * Only the format the show itself runs in is counted: TV, or ONA for a show
 * that never aired on TV. An OVA between two seasons is nobody's season 2.
 */
export function seasonNumbers(members, overrides = {}) {
  const out = new Map(members.map((m) => [m.id, null]));
  const main = members.some((m) => m.format === 'TV') ? 'TV' : 'ONA';
  const run = members.filter((m) => m.format === main).sort((a, b) => airKey(a.startDate) - airKey(b.startDate));

  if (!run.some((m) => m.episodes > LONG_RUN)) {
    let last = 0;
    let lastFinal = false;
    for (const m of run) {
      const titles = m.titles.filter(Boolean);
      const final = isFinal(titles);
      const stated = titles.map(statedSeason).find((n) => n != null) ?? null;
      let season;
      if (Object.hasOwn(overrides, m.id)) season = overrides[m.id];
      else if (stated != null) season = stated;
      else if (final) season = lastFinal ? last : last + 1;
      else if (last && isLaterPart(titles)) season = last;
      else season = last + 1;
      out.set(m.id, season);
      if (season != null) last = season;
      lastFinal = final;
    }
  }
  for (const m of members) if (Object.hasOwn(overrides, m.id)) out.set(m.id, overrides[m.id]);
  return out;
}

/**
 * How many episodes of its season aired before each entry, id -> count: 12 for
 * "Season 3 Part 2", whose own episode 1 is the season's thirteenth. 0 where an
 * earlier part's length is unknown.
 */
export function episodesBefore(members, seasons) {
  const out = new Map(members.map((m) => [m.id, 0]));
  const run = members.filter((m) => seasons.get(m.id) != null).sort((a, b) => airKey(a.startDate) - airKey(b.startDate));
  for (const m of run) {
    const earlier = run.slice(0, run.indexOf(m)).filter((e) => seasons.get(e.id) === seasons.get(m.id));
    if (earlier.every((e) => e.episodes > 0)) out.set(m.id, earlier.reduce((sum, e) => sum + e.episodes, 0));
  }
  return out;
}
