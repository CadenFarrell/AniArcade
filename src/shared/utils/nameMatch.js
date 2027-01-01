// Matching a typed name to one on record. Lifted out of AniName's answers.js
// when AniChain needed the same "Kakashi is Kakashi Hatake, Uchiha is nobody"
// rule for its guesses — two copies of a name matcher would grade the same
// guess two ways.
//
// Pure.
import { characterNameKey, foldVowels } from './character.js';
import { otherName } from './dubNames.js';
import './dubNameTable.js';

/** A name folded the way every identity in the arcade is (characterNameKey). */
export const fold = (s) => characterNameKey(String(s ?? ''));

// Punctuation splits words rather than joining them: "Frieren:" is "frieren",
// "Journey's" is "journey s", so a typed word meets a title's word as itself.
export const words = (s) => fold(s).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(' ').filter(Boolean);

/**
 * The one entry in `entries` (key → label) whose words include every typed
 * word, or null when none or several do: "Kakashi" is Kakashi Hatake in
 * Naruto's cast, but "Uchiha" is three people and nothing guesses which.
 * Words of one letter are ignored, so an initial never narrows anything.
 * `typed` is already split (`words(text)`).
 *
 * A name that belongs to nobody here is tried again by its sound ("Gojou" for
 * Gojo), after the exact words so a title's "Your" is not Yor. Then as its dub or Japanese
 * twin (dubNames.js), so "Satoshi" finds Ash whichever name the table reads.
 */
export function uniqueByWords(typed, entries) {
  const list = [...entries];
  const { hit, several } = byWords(typed, list);
  if (hit || several) return several ? null : hit;
  const sound = byWords(typed, list, foldVowels);
  if (sound.hit || sound.several) return sound.several ? null : sound.hit;
  const other = otherName(typed.join(' '));
  return other ? byWords(words(other), list).hit : null;
}

function byWords(typed, entries, as = (w) => w) {
  const want = typed.filter((w) => w.length > 1).map(as);
  if (!want.length) return { hit: null, several: false };
  let hit = null;
  for (const [key, label] of entries) {
    const have = new Set(words(label).map(as));
    if (want.every((w) => have.has(w))) {
      if (hit) return { hit: null, several: true };
      hit = { key, label };
    }
  }
  return { hit, several: false };
}

// Said inside a name but never the name: "the" does not answer for "The Colossal
// Titan", nor "no" for "Kyouryuu no Hime".
const FILLER = new Set(['the', 'an', 'of', 'and', 'to', 'no', 'na', 'san', 'kun', 'chan', 'sama']);

// Whether two words are one edit apart: a letter wrong, missing, extra, or two
// swapped.
function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  const restA = a.slice(i);
  const restB = b.slice(i);
  if (restA.length === restB.length) {
    return restA.slice(1) === restB.slice(1)
      || (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2));
  }
  return restA.length > restB.length ? restA.slice(1) === restB : restB.slice(1) === restA;
}

/**
 * A slip of the thumb: one wrong letter in a word of six or more, never the
 * first. Shorter words are too close to each other ("Hinata", "Hinami" are the
 * edge of it) and a different first letter is usually a different name.
 */
export const isTypo = (typed, word) => typed.length >= 5 && word.length >= 6 && typed[0] === word[0] && oneEdit(typed, word);

// How well a typed name fits: 3 the whole name, 2 whole words of it, 1 the same
// with a typo, 0 not at all.
function fit(name, typed) {
  const have = words(name);
  const want = words(typed);
  if (!have.length || !want.length) return 0;
  if (fold(name) === fold(typed) || have.join('') === want.join('')) return 3;
  const sorted = (list) => list.map(foldVowels).sort().join(' ');
  if (sorted(have) === sorted(want)) return 3;
  // One letter is an initial, and never narrows anything.
  const said = want.filter((w) => w.length > 1);
  if (!said.some((w) => !FILLER.has(w))) return 0;
  const exact = (w) => have.some((h) => foldVowels(h) === foldVowels(w));
  if (said.every(exact)) return 2;
  return said.every((w) => exact(w) || have.some((h) => isTypo(w, h))) ? 1 : 0;
}

/**
 * Whether `typed` names `name`: all of it or whole words of it, in any order,
 * give or take one letter. Never a chunk of a word ("ack" for Ackerman).
 * `others` are the names it could be confused with: a guess that fits one of
 * those as well ("Ackerman", with Levi and Mikasa) names nobody. A renamed
 * character answers to both names (dubNames.js).
 */
export function matchesName(name, typed, others = []) {
  const best = fit(name, typed);
  if (!best) {
    const other = otherName(typed);
    return Boolean(other) && fit(name, other) === 3;
  }
  if (best === 3) return true;
  return !others.some((o) => fold(o) !== fold(name) && fit(o, typed) >= best);
}
