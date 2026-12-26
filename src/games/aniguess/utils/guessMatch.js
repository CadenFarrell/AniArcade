import { matchesName } from '../../../shared/utils/nameMatch';

// Pure guess-matching logic, extracted out of GameScreen.jsx so it can also
// be used by online mode's non-guesser-device resolution path (the guesser's
// own device must never hold the character data needed to run this itself).
//
// Any whole part of the name counts, since players say the first name out loud,
// and so does one wrong letter. It used to take any three letters in a row,
// which made "ack" Levi Ackerman (Caden's playtest, 2026-12-26).
//
// `others` are the names the guess could be confused with (castmates): "Ackerman"
// is Levi and Mikasa both, so it is neither.
export function isCorrectGuess(character, raw, others = []) {
  if (matchesName(character.name, raw, others)) return true;
  return character.nicknames?.some((n) => matchesName(n, raw, others)) ?? false;
}

/**
 * The rest of the character's show, as names, off the guesser's own list. Empty
 * in the "Any popular show" pool, where the show is on nobody's list.
 */
export function castmates(character, animeList) {
  const show = (animeList ?? []).find((a) => a.title === character?.series);
  return (show?.characters ?? []).map((c) => c.name);
}
