// What a character LOOKS like, as the fact pack carries it (pack-v7's `looks`):
// hair colours, eye colours and glasses. The vocabulary is shared by the
// generator (outsideFacts.js reads DeepGHS's tags into it), the pack's validator
// (facts.js), AniQuiz's Looks topic and AniOut's hair check, so a colour means
// the same thing everywhere it is read.
//
// Pure, no imports, and imported with explicit .js extensions elsewhere, for
// facts.js's reason: generateFacts.js loads it under plain Node.
//
// A trait holds ONE or TWO colours. Danbooru's taggers draw from art, not the
// show, so a character can carry two (Eren: brown and black hair; Megumi
// Fushiguro: green and blue eyes). Either counts as right (Caden's call,
// 2026-12-02), and a wrong option or a "known to differ" never uses one.

export const HAIR_COLOURS = ['black', 'brown', 'blonde', 'red', 'orange', 'pink', 'purple', 'blue', 'aqua', 'green', 'white', 'grey'];
// Yellow eyes are common and yellow hair is called blonde; white eyes are a
// rendering (blank, blind, possessed), not a colour anyone would name.
export const EYE_COLOURS = ['black', 'brown', 'red', 'orange', 'yellow', 'pink', 'purple', 'blue', 'aqua', 'green', 'grey'];
export const LOOK_TRAITS = { hair: HAIR_COLOURS, eyes: EYE_COLOURS };
export const MAX_COLOURS = 2;

export const COLOUR_LABELS = {
  black: 'Black', brown: 'Brown', blonde: 'Blonde', red: 'Red', orange: 'Orange', pink: 'Pink',
  purple: 'Purple', blue: 'Blue', aqua: 'Aqua', green: 'Green', white: 'White', grey: 'Grey', yellow: 'Yellow',
};

// Colours a viewer could honestly mistake for each other on screen. Neither a
// wrong option nor "clearly not this colour" may be one of these: Frieren's
// hair is tagged white, and offering "Grey" as the wrong answer is an argument,
// not a question. Symmetric (nearColours checks both directions).
const NEAR_PAIRS = [
  ['white', 'grey'], ['blue', 'aqua'], ['aqua', 'green'], ['blue', 'purple'], ['purple', 'pink'],
  ['pink', 'red'], ['red', 'orange'], ['orange', 'blonde'], ['orange', 'brown'], ['orange', 'yellow'],
  ['brown', 'red'], ['yellow', 'blonde'],
];
const NEAR = new Map();
for (const [a, b] of NEAR_PAIRS) {
  if (!NEAR.has(a)) NEAR.set(a, new Set());
  if (!NEAR.has(b)) NEAR.set(b, new Set());
  NEAR.get(a).add(b);
  NEAR.get(b).add(a);
}

/** The colours listed plus every colour near one of them. */
export function nearColours(colours) {
  const out = new Set(colours ?? []);
  for (const c of colours ?? []) for (const n of NEAR.get(c) ?? []) out.add(n);
  return out;
}

/** True when `colours` (a character's trait) clearly is not `colour`. */
export const clearlyNot = (colours, colour) => Array.isArray(colours) && colours.length > 0
  && !nearColours(colours).has(colour);

// What a player might type for each colour. Per trait, because "gold" hair is
// blonde and gold eyes are yellow. "Silver" is its own answer: it is how people
// describe both white and grey hair, so it is accepted for either (acceptedFor).
const SYNONYMS = {
  hair: {
    blond: 'blonde', yellow: 'blonde', gold: 'blonde', golden: 'blonde', gray: 'grey', silver: 'silver',
    teal: 'aqua', cyan: 'aqua', turquoise: 'aqua', violet: 'purple', lavender: 'purple', lilac: 'purple',
    ginger: 'orange', crimson: 'red', scarlet: 'red', auburn: 'brown', chestnut: 'brown', rose: 'pink',
  },
  eyes: {
    gold: 'yellow', golden: 'yellow', amber: 'yellow', gray: 'grey', silver: 'grey', teal: 'aqua',
    cyan: 'aqua', turquoise: 'aqua', violet: 'purple', lavender: 'purple', crimson: 'red', scarlet: 'red',
    hazel: 'brown', rose: 'pink',
  },
};

/**
 * A typed (or tapped) colour answer, folded to its colour id for `trait`.
 * "Blond hair", "GOLDEN" and "blonde-haired" are all `blonde`; anything
 * unrecognised folds to its own words, which no clue accepts.
 */
export function colourKey(trait, text) {
  const words = String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^\p{L}]+/gu, ' ').trim().split(' ')
    .filter((w) => w && !/^(hair|haired|eye|eyes|eyed|colou?r|light|dark|bright|pale|deep)$/.test(w));
  const word = words.join(' ');
  return SYNONYMS[trait]?.[word] ?? word;
}

/** Every colour key that answers "what colour is their <trait>?" for `colours`. */
export function acceptedFor(trait, colours) {
  const out = [...new Set(colours ?? [])];
  if (trait === 'hair' && out.some((c) => c === 'white' || c === 'grey')) out.push('silver');
  return out;
}

const isColourList = (v, allowed) => Array.isArray(v) && v.length >= 1 && v.length <= MAX_COLOURS
  && v.every((c) => allowed.includes(c)) && new Set(v).size === v.length;

/** The pack validator's test for a `looks` value. */
export function isLooks(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  if (typeof v.glasses !== 'boolean') return false;
  if (v.hair !== undefined && !isColourList(v.hair, HAIR_COLOURS)) return false;
  if (v.eyes !== undefined && !isColourList(v.eyes, EYE_COLOURS)) return false;
  return Object.keys(v).every((k) => k === 'hair' || k === 'eyes' || k === 'glasses')
    && (v.hair !== undefined || v.eyes !== undefined);
}
