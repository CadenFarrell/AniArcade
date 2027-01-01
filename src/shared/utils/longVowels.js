// The English spelling of a name AniList writes with its long vowels out: "Satoru
// Gojou" is Satoru Gojo. The rule, who it is for, and applying it; why is in
// dubNames.js. Apart from that file because the hub's startup bundle has no room
// for it (.size-limit.js): dubNameTable.js brings it along. Pure, and Node-safe
// with explicit extensions, for generateNames.js.
import { setSpelling } from './dubNames.js';
import { unpackFamilyFirst } from './nameOrder.js';

// A word that could be romanized Japanese, syllable by syllable. "Lelouch", "Young"
// and "Brook" are not, so an English word inside a Japanese name is left alone.
const ROMAJI = /^(?:(?:(?:kk?|g|n|h|b|pp?|m|r)y|s?sh|[tc]?ch|t?ts|kk?|ss?|tt?|pp?|gg?|dd?|jj?|z|n|h|b|m|y|r|w|f)?[aiueo]|n'?|m(?=[bp]))+$/i;
// Two vowels are not always one long one: the second may start the next part of the
// name (Ino-ue, Makuno-uchi; later in a word, Mitsu-ura, Fuyu-umi, Hiro-oka, Kuro-o).
// Two long ones running stay as well (Hououji), or they would read "Hooji".
// No lookbehind: Safari only learned it in 16.4, and it breaks the whole file there.
const LONG = /ouou|noue(?!i)|nouchi|uu(?=ra|mi)|oo|ou|uu/gi;
const shortWord = (w) => w.replace(LONG, (found, at) => {
  const later = /[aiueo]/i.test(w.slice(0, at));
  if (found.length > 2 || (later && (/^oo$/i.test(found) || /^uu(ra|mi)/i.test(w.slice(at))))) return found;
  return found[0];
});

/**
 * A name without the long vowels AniList writes out, as English releases spell
 * it: "Satoru Gojou" → "Satoru Gojo". "aa" and "ii" stay, as they do there
 * (Akaashi, Shiina). Only for a name `shortens` says yes to: this cannot tell a
 * Korean "Yoo" from a Japanese "Yuu".
 */
export const shortName = (name) => name.replace(/[a-z']+/gi, (w) => (
  ROMAJI.test(w) ? shortWord(w) : w
));

const anyOrder = (s) => s.toLowerCase().split(/\s+/).filter(Boolean).sort().join(' ');

/**
 * Whether an AniList name object is one to shorten. Kanji or hiragana in the
 * native spelling says it is Japanese. All katakana is as often a foreign or an
 * invented name (ルルーシュ), so that one needs AniList to list the short form
 * itself (ガロウ: "Garo"). Chinese names are the caller's to leave out.
 */
export function shortens(name) {
  const full = (name?.full ?? '').trim();
  const short = shortName(full);
  if (short === full) return false;
  if (/[\p{Script=Han}\p{Script=Hiragana}]/u.test(name?.native ?? '')) return true;
  return /\p{Script=Katakana}/u.test(name?.native ?? '')
    && (name.alternative ?? []).some((a) => anyOrder(a ?? '') === anyOrder(short));
}

/**
 * Names whose English spelling the rule would get wrong: `<id> <name>`, given name
 * first. Unlike addFixedNames these still turn round in the Japanese way.
 */
const BY_HAND = new Map();
export function addSpellings(rows) {
  for (const row of rows.join(';').split(';')) {
    const [, id, name] = /^(\d+) (.+)$/.exec(row);
    BY_HAND.set(`anilist_${id}`, name);
  }
}

/** Whether a spelling is written by hand, so the generated list leaves it out. */
export const spelledByHand = (id) => BY_HAND.has(`anilist_${id}`);

// Filled by shortNames.js.
let SHORT = new Map();
export function addShortNames(packed) {
  SHORT = unpackFamilyFirst(packed);
}

setSpelling((id, name) => BY_HAND.get(id)
  ?? (SHORT.has(Number(String(id ?? '').replace('anilist_', ''))) ? shortName(name) : name));
