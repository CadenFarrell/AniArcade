// The deal: which characters go under the tiles, in what order, with their
// wrong answers and their hint cards — everything a round needs, decided once
// so the table never waits on a lookup and a room's guests never need the pack.
//
// Pure, with an injectable rng, so a seed is a replay.
import { shuffle } from '../../shared/utils/random';
import { franchiseTitleKey } from '../../shared/utils/franchise';
import { resolveShowKey } from '../../shared/utils/facts';
import { FORMAT_NOUNS, SOURCE_LABELS } from '../../shared/utils/mediaLabels';
import { CHOICE, CHOICES, FREE_TILES, HINTS, SPARES, TILES, TYPED } from './rules';
import { preferFresh } from '../../shared/utils/recentDeals';
import { everyCharacter, portraitPool } from './utils/pool';

const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// The show's facts as card text. The player's own import first — it is the
// show THEY listed, and it is on the device with no pack at all — then the
// pack for anything missing: older imports carry none of these, and the
// playtest fixtures carry only the year. A fact neither has is left out, and
// its card says so rather than offering a blank.
function hintsFor(series, players, pack) {
  const key = franchiseTitleKey(series);
  const fromList = {};
  for (const p of players) {
    for (const a of p.animeList ?? []) {
      if (franchiseTitleKey(a.title) !== key) continue;
      for (const f of ['studio', 'format', 'source', 'seasonYear']) {
        if (fromList[f] == null && a[f] != null && a[f] !== '') fromList[f] = a[f];
      }
      if (fromList.startYear == null && Number.isInteger(a.startDate?.year)) fromList.startYear = a.startDate.year;
    }
  }
  const packed = pack?.shows?.get(resolveShowKey(pack, key)) ?? {};
  const pick = (f) => fromList[f] ?? packed[f] ?? null;

  const year = pick('seasonYear') ?? pick('startYear');
  const source = SOURCE_LABELS[pick('source')];
  const format = FORMAT_NOUNS[pick('format')];
  const out = {};
  if (typeof pick('studio') === 'string' && pick('studio')) out.studio = pick('studio');
  if (Number.isInteger(Number(year)) && year) out.year = String(year);
  if (format) out.format = capitalize(format);
  if (source) out.source = source;
  return Object.fromEntries(HINTS.filter(({ id }) => out[id]).map(({ id }) => [id, out[id]]));
}

// Three wrong answers that cannot be ruled out by a glance at the options:
// from the same show first (a picture of a Bebop character beside three
// Bebop names), then the same gender, then anyone. AniFake's pickDecoy idea,
// widened to a set. Never the answer, never two of one person.
//
// With hint cards in the game, at most ONE wrong option shares the show. The
// hints describe the show (studio, year, format, source), so four names from
// one show all fit every hint, and a card bought for 4 tiles told the bidder
// nothing. One same-show decoy keeps the options from being ruled out by the
// art style alone; the rest are what a bought hint can tell apart.
function choicesFor(card, everyone, rng, { hintsOn = false } = {}) {
  const others = everyone.filter((c) => c.key !== card.key);
  const sameShow = shuffle(others.filter((c) => c.series === card.series), rng).slice(0, hintsOn ? 1 : Infinity);
  const sameGender = shuffle(others.filter((c) => c.series !== card.series && card.gender && c.gender === card.gender), rng);
  const rest = shuffle(others.filter((c) => c.series !== card.series && !(card.gender && c.gender === card.gender)), rng);
  const wrong = [];
  const seen = new Set([card.key]);
  for (const c of [...sameShow, ...sameGender, ...rest]) {
    if (wrong.length >= CHOICES - 1) break;
    if (seen.has(c.key)) continue;
    seen.add(c.key);
    wrong.push(c.name);
  }
  return shuffle([card.name, ...wrong], rng);
}

// Most-known first, shuffled within each band: a character three players know
// is a fairer round than one only its importer has seen, but a table that
// always drew from the top band would see the same faces every game.
function draw(pool, count, rng) {
  const bands = new Map();
  for (const row of shuffle(pool, rng)) {
    const n = row.owners.size;
    if (!bands.has(n)) bands.set(n, []);
    bands.get(n).push(row);
  }
  const ordered = [...bands.keys()].sort((a, b) => b - a).flatMap((n) => bands.get(n));
  // Take from a window twice the size needed, then shuffle that, so the lean
  // toward shared characters is a lean and not a wall.
  return shuffle(ordered.slice(0, count * 2), rng).slice(0, count);
}

/**
 * Deals a game. Returns `{ deal }` or `{ error }`.
 *
 * `settings`: `{ rounds, answerStyle, hints, sharedOnly }` (prefs.js). The deal
 * holds `rounds` cards plus up to SPARES more, for portraits that fail to load.
 *
 * `recent` is the faces this device dealt lately (shared/utils/recentDeals.js):
 * the deal draws from the others when enough are left, so a table playing
 * again does not get the same best-known faces. Never a filter.
 */
export function dealGame(players, settings, pack = null, rng = Math.random, { recent = null } = {}) {
  const rounds = settings?.rounds ?? 8;
  const pool = portraitPool(players, { sharedOnly: Boolean(settings?.sharedOnly), showsOff: settings?.showsOff });
  if (pool.length < rounds) {
    return { error: `Not enough portraits for ${rounds} rounds. Found ${pool.length}.` };
  }
  const everyone = everyCharacter(players);
  const genderOf = new Map(everyone.map((c) => [c.key, c.gender]));
  const answerStyle = settings?.answerStyle === TYPED ? TYPED : CHOICE;
  const hintsOn = settings?.hints !== false;

  const need = Math.min(pool.length, rounds + SPARES);
  const picked = draw(preferFresh(pool, (row) => row.entry.id, recent, need), need, rng);
  const cards = picked.map(({ entry }) => {
    const card = {
      key: entry.id,
      name: entry.name,
      series: entry.series,
      imageUrl: entry.imageUrl,
      gender: genderOf.get(entry.id) ?? '',
    };
    return {
      key: card.key,
      name: card.name,
      series: card.series,
      imageUrl: card.imageUrl,
      // The tiles that start off (rules.FREE_TILES). Anywhere on the board, so
      // some portraits open on a face and some on wallpaper: how readable the
      // three are is what a bid is a judgement about.
      open: shuffle(Array.from({ length: TILES }, (_, i) => i), rng).slice(0, FREE_TILES),
      choices: answerStyle === CHOICE ? choicesFor(card, everyone, rng, { hintsOn }) : [],
      hints: hintsOn ? hintsFor(card.series, players, pack) : {},
    };
  });
  return { deal: { answerStyle, hintsOn, rounds, cards } };
}

/** The faces a deal shows, for recentDeals: the rounds' cards, not the spares. */
export const dealtKeys = (deal) => (deal?.cards ?? []).slice(0, deal?.rounds ?? 0).map((c) => c.key);

/** The typed box's suggestions: every character on the table's lists. */
export function suggestionsFor(players) {
  return everyCharacter(players).map(({ name, series }) => ({ name, series }));
}
