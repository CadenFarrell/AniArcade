// Two character shapes coexist in stored data: AniList-sourced characters
// have `genres` as an array; characters hand-made in ListManager's old form
// (it no longer makes them, but saved profiles still carry them) have a
// singular `genre` string. Normalize to always have `genres` as an array so
// consumers never need to branch on which shape they got.
export function normalizeCharacter(char) {
  if (!char) return char;
  const genres = Array.isArray(char.genres) ? char.genres : (char.genre ? [char.genre] : []);
  // eslint-disable-next-line no-unused-vars
  const { genre, ...rest } = char;
  return { ...rest, genres };
}

// AniList lists some casts with a role rather than a person in it. Nobody can be
// asked to guess "Narrator", nor is it a fair wrong option.
const GENERIC_NAME = /^(the\s+)?(narrator|narration|announcer|unknown|\?+)(\s*[([].*)?$/i;
export const isGenericName = (name) => GENERIC_NAME.test((name ?? '').trim());

// Identity for a character ACROSS shows. Not `id`: AniList characters and the
// hand-made ones ListManager used to create (Date.now()) don't share an id space, so an id can
// collide across sources. Not `series::name` either — the whole point is that
// the same person listed under "Attack on Titan" and "Attack on Titan: Final
// Season" is one character.
//
// Romanized names are full of ō / ū / ā and the same character can arrive
// spelled either way from different seasons, so fold diacritics before
// comparing. Matches how guessMatch.isCorrectGuess already scores a guess:
// by name alone, series ignored.
export function characterNameKey(name) {
  return (name || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * A folded name as it sounds, for comparing spellings and never for showing one:
 * "gojou" and "gojo", "tooru", "tohru" and "toru" are the same name written three
 * ways, and which of them a screen shows is dubNames.js's business.
 */
export const foldVowels = (s) => s.replace(/ou|oo|oh(?![aeiou])/g, 'o').replace(/([aeiu])\1/g, '$1');

/**
 * Whether a typed name finds this one, both folded (characterNameKey): any part
 * of it, or its words in any order, because "Light Yagami" is "Yagami Light" on
 * a device reading names the Japanese way (dubNames.js). "gojou" finds Gojo too,
 * once there is enough of it: "you" would otherwise find every "yo".
 */
export function nameFinds(name, typed) {
  if (finds(name, typed)) return true;
  const short = foldVowels(typed);
  return short.length > 2 && finds(foldVowels(name), short);
}

function finds(name, typed) {
  if (name.includes(typed)) return true;
  const want = typed.split(' ').filter(Boolean);
  if (want.length < 2) return false;
  const have = name.split(' ');
  return want.every((w) => have.some((h) => h.startsWith(w)));
}
