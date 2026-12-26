// What a round can be built on: the kinds of connection five characters can
// share and a sixth can lack, and how each one reads on screen.
//
// Every kind reads a card's `vals[kind]` (built once by utils/pool.js): an
// array of `{ key, label }` — `key` folded for comparison, `label` for the
// screen — or `null` when nothing on record says. Null is "unknown", never
// "none": a show whose studio nobody's list or the pack carries is not a show
// with no studio, and deal.js treats every unknown conservatively (see its
// header).
//
// Two tiers:
//   - `rule` kinds can be what a round is ABOUT (genre and tag
//     last of all in "Odd one out": `backup`, below);
//   - every kind, rule or not, is CHECKED, so a round is never dealt where a
//     second card is also out on something — gender and hair colour most of
//     all, which every portrait gives away at a glance.

// Phrased as what the five have in common, because that is the question the
// reason picker asks ("why are the other five together?"). Every one starts
// "All", which is also how the playtest bot tells a reason from a character.
const SOURCE_SENTENCES = {
  MANGA: 'All adapted from manga',
  LIGHT_NOVEL: 'All adapted from light novels',
  ORIGINAL: 'All original anime, with no source material',
  VISUAL_NOVEL: 'All adapted from visual novels',
  VIDEO_GAME: 'All adapted from video games',
};

const GENDER_SENTENCES = {
  female: 'All female characters',
  male: 'All male characters',
  'non-binary': 'All non-binary characters',
};

/**
 * The kinds, in a fixed order (tests and the deal iterate it).
 *
 * - `multi`: a card can hold several values at once (a show has many genres),
 *   so "shared" means the intersection rather than equality.
 * - `show`: a fact about the SHOW, not the character, so it is the same on
 *   every card from one show — which is why a show-level rule draws its five
 *   from five different shows, and why a same-show round ignores the others.
 * - `weight`: how often the deal reaches for it. Source has five values and
 *   most anime are manga, so "all manga" would come up every game; the show
 *   round is the easy one and is capped separately.
 * - `backup`: a rule in "Groups of four", and in "Odd one out" only once the
 *   clear facts run out. What counts as an Action show, or carries a tag, is a
 *   matter of opinion, so a round about one felt like it had two answers
 *   (playtest, 2026-12-26). Dropped outright, a table with about 20 shows
 *   between them could hardly fill a game; from 40 up, none is needed.
 * - `clue`: the kind in the list every odd-one-out round prints (`CLUES`).
 * - `sentence(label)`: the reason as the picker and the reveal say it.
 */
export const KINDS = [
  { id: 'show', clue: 'show', rule: true, show: true, weight: 1, sentence: (l) => `All from ${l}` },
  { id: 'studio', clue: 'studio', rule: true, show: true, weight: 3, sentence: (l) => `All animated by ${l}` },
  { id: 'year', clue: 'year', rule: true, show: true, weight: 3, sentence: (l) => `All from shows that first aired in ${l}` },
  {
    id: 'source', clue: 'source material', rule: true, show: true, weight: 1,
    sentence: (l, key) => SOURCE_SENTENCES[key] ?? `All adapted from ${l.toLowerCase()}`,
  },
  { id: 'genre', clue: 'genre', rule: true, backup: true, show: true, multi: true, weight: 2, sentence: (l) => `All from ${l} shows` },
  { id: 'tag', clue: 'tag', rule: true, backup: true, show: true, multi: true, weight: 2, sentence: (l) => `All from shows tagged “${l}”` },
  { id: 'va', clue: 'voice actor', rule: true, weight: 3, sentence: (l) => `All voiced by ${l} in Japanese` },
  // Check-only. Gender is the one a table SEES, so a round where the odd one is
  // also the only man is a round with two answers — the deal refuses it.
  { id: 'gender', decoy: true, sentence: (l, key) => GENDER_SENTENCES[key] ?? `All ${l}` },
  { id: 'role', sentence: (l) => `All ${l.toLowerCase()} characters` },
  { id: 'format', show: true, sentence: (l) => `All ${l}` },
  // Check-only, and the other thing every portrait shows (pack-v7 `looks`, a
  // quarter of the pack's characters). One or two colours a card, so "shared"
  // is the intersection, the way genres are: five black-haired cards and Eren
  // (brown and black) are not a round where Eren stands out.
  //
  // `oddOnly`: checked in "Odd one out", never in "Groups of four". A board's
  // uniqueness search counts four cards unknown on a kind as possibly sharing
  // a value, and with three cards in four unknown here that would make nearly
  // every board look like it had a second sort.
  { id: 'hair', multi: true, oddOnly: true, sentence: (l) => `All with ${l.toLowerCase()} hair` },
];

export const KIND = Object.fromEntries(KINDS.map((k) => [k.id, k]));
export const RULE_KINDS = KINDS.filter((k) => k.rule);
/** The clear facts an "Odd one out" round is about, and the two it falls back on. */
export const ROUND_KINDS = RULE_KINDS.filter((k) => !k.backup);
export const BACKUP_KINDS = RULE_KINDS.filter((k) => k.backup);

const listOf = (kinds) => kinds.map((k) => k.clue).join(', ').replace(/, ([^,]*)$/, ' or $1');
/** The clear facts as words: "show, studio, year, source material or voice actor". */
export const CLUES = listOf(ROUND_KINDS);
/**
 * The kinds a match says it could be about. A match that needed a backup round
 * lists those kinds in EVERY round: named only where they apply, they would
 * give that round away.
 */
export const usesBackup = (sets = []) => sets.some((s) => KIND[s?.kind]?.backup);
export const cluesFor = (sets) => (usesBackup(sets) ? listOf([...ROUND_KINDS, ...BACKUP_KINDS]) : CLUES);
/** The kinds a "Groups of four" board is checked on (every kind but the `oddOnly` ones). */
export const BOARD_KINDS = KINDS.filter((k) => !k.oddOnly);

/** The reason sentence for one value of one kind. */
export const sentenceFor = (kindId, value) => KIND[kindId].sentence(value.label, value.key);

/** Folded for comparison: case, accents and stray whitespace never split a value. */
export const fold = (s) => String(s ?? '')
  .normalize('NFKD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .trim();

// ── Typed reasons ─────────────────────────────────────────────────────────
//
// With "Type it" on (prefs.reasonStyle), a player writes why the rest belong
// instead of choosing among four sentences, and the app checks it against the
// round's ANSWERS: the key words a right reason must contain. Four sentences
// let a player work the answer out by elimination; a box makes them know it.
//
// The check is deliberately generous about everything but the key word —
// "they're all MAPPA", "mappa!!" and "Animated by MAPPA" all pass — and
// deliberately strict about the key word itself, because "same studio" names
// the KIND of link without knowing it. Anything it misses, the table can
// accept at the reveal (rules.acceptReason), which is why it never has to be
// clever.

// Punctuation and case never split a word: "Kana Hanazawa's" is "kana hanazawa s".
export const words = (s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Short, common title words that would accept almost any typed sentence.
const STOP = new Set([
  'the', 'and', 'from', 'with', 'that', 'this', 'your', 'into', 'season', 'part', 'movie', 'film',
  'anime', 'show', 'series', 'final', 'last', 'first', 'second', 'third', 'new', 'world', 'story',
  'love', 'life', 'girl', 'girls', 'boy', 'boys', 'days', 'time', 'kun', 'chan', 'san', 'sama', 'no', 'wa',
]);

const SOURCE_ANSWERS = {
  MANGA: ['manga'],
  LIGHT_NOVEL: ['light novel', 'novel', 'ln'],
  ORIGINAL: ['original', 'anime original'],
  VISUAL_NOVEL: ['visual novel', 'vn'],
  VIDEO_GAME: ['video game', 'game'],
};

const distinctive = (label) => words(label).split(' ').filter((w) => w.length >= 4 && !STOP.has(w));

/**
 * The key words that make a typed reason right, for one value of one kind,
 * folded with `words`. Empty for a kind no round is built on.
 *
 *   - studio, genre, tag: the value as written ("mappa", "slice of life");
 *   - year: the four digits;
 *   - source: the source's own word ("manga", "light novel", "original");
 *   - show: the title, and each of its distinctive words, so "Naruto" passes
 *     for "Naruto Shippuden" and "titan" for "Attack on Titan";
 *   - voice actor: the full name and each part of it, so a surname will do.
 */
export function answersFor(kindId, value) {
  if (!value) return [];
  const label = value.label ?? '';
  let out;
  switch (kindId) {
    case 'studio': case 'genre': case 'tag': out = [words(label)]; break;
    case 'year': out = [String(value.key)]; break;
    case 'source': out = SOURCE_ANSWERS[value.key] ?? [words(label)]; break;
    case 'show': out = [words(label), ...distinctive(label)]; break;
    case 'va': out = [words(label), ...words(label).split(' ').filter((w) => w.length >= 3)]; break;
    default: out = [];
  }
  return [...new Set(out.filter(Boolean))];
}

/**
 * Whether a typed reason contains one of the answers, as whole words: "mappa"
 * passes in "all mappa shows" but "ln" does not pass in "kiln". Both sides go
 * through `words`, so an answer written by a person (a custom board's) matches
 * however either was typed.
 */
export function reasonMatches(text, answers = []) {
  const hay = ` ${words(text)} `;
  if (!hay.trim()) return false;
  return answers.some((a) => {
    const needle = words(a);
    // A plural on the last word still counts: "light novels" is "light novel".
    return needle && [' ', 's ', 'es '].some((end) => hay.includes(` ${needle}${end}`));
  });
}
