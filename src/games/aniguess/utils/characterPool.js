import { normalizeTitle } from '../../../shared/utils/ranking';
import { characterNameKey, nameFinds } from '../../../shared/utils/character';
import { isDealable } from '../../../shared/utils/characterPool';
import { HIDDEN_FRESH_MIN, preferFresh } from '../../../shared/utils/recentDeals';
import { cleanShowsOff, showKey } from '../../../shared/utils/showFilter';

// Pure helpers for building the pool of characters that can be assigned to a
// player. Shared by the local pass-and-play CharacterAssignment and the online
// OnlineCharacterAssignment so both filter/randomize identically.

// The assignee's own shows, optionally narrowed to those at least one OTHER
// player also has (so the character is guessable by the table), with empty
// shows removed, and narrators and characters with no picture (isDealable).
//
// `showsOff` is the table's pick of shows to leave out (shared/utils/
// showFilter.js). It rides in the session's settings, because online the
// character is picked on every OTHER player's device, not the host's.
export function getAssignableAnimeList(guesser, allPlayers, sharedShowsOnly = true, showsOff = []) {
  const off = new Set(cleanShowsOff(showsOff));
  const own = off.size ? guesser.animeList.filter((anime) => !off.has(showKey(anime.title))) : guesser.animeList;
  return (sharedShowsOnly && allPlayers?.length
    ? own.filter((anime) =>
        allPlayers.some((p) => p.id !== guesser.id && p.animeList.some((a) => normalizeTitle(a.title) === normalizeTitle(anime.title))))
    : own
  )
    .map((a) => (a.characters.every(isDealable) ? a : { ...a, characters: a.characters.filter(isDealable) }))
    .filter((a) => a.characters.length > 0);
}

// Identity for a picked character: characterNameKey, i.e. the name alone. See
// its comment in shared/utils/character.js for why neither `id` nor
// `series::name` works here.
const characterKey = (c) => characterNameKey(c.name);

// Search filter for the hand-picking browser. Matches on show title OR
// character name, because a player either has a show in mind or a person.
//
// characterNameKey, not ranking.js's normalizeTitle: that one only lowercases,
// so it would miss the ō / ū / ā spellings romanized titles and names are full
// of. guessSuggest.js already folds its query the same way, so typing "jujutsu"
// reaches "Jūjutsu" here exactly as it does in the guess box.
//
// A TITLE match keeps the show's whole cast — someone who typed a show name
// wants to browse it, not a subset. Only a name-only match narrows the cast.
// Deliberately does NOT dedupe a character across shows the way dedupeByName
// does for random picks: there the duplicate is an extra roll of the dice, here
// it is just the same person correctly listed under both shows you own.
//
// A popular show not opened yet has `characters: null` (hooks/usePopularCast),
// so only its titles can match; `alt` is its other title, romaji or English.
export function filterAnimeList(animeList, query) {
  const q = characterNameKey(query);
  if (!q) return animeList;

  return (animeList || []).flatMap((anime) => {
    if (characterNameKey(anime.title).includes(q)) return [anime];
    if (anime.alt && characterNameKey(anime.alt).includes(q)) return [anime];
    const characters = (anime.characters ?? []).filter((c) => nameFinds(characterNameKey(c.name), q));
    return characters.length > 0 ? [{ ...anime, characters }] : [];
  });
}

// Collapses characters who appear under more than one title into one entry,
// keeping the first (so the reveal still shows a series). Franchise grouping
// handles the season case at import time, but shows it deliberately keeps
// apart — spin-offs, recap movies, genuine crossovers — still repeat a cast,
// and without this those characters get one extra roll of the dice each.
function dedupeByName(pool) {
  const seen = new Set();
  return pool.filter((c) => {
    const key = characterKey(c);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The characters `playerId` has already been this match, from the round
 * history's locks (each lock carries the character once the round is over, so
 * this is public by the time it is read). A Random pick deals around them:
 * being Levi again in round two is a round already solved.
 */
export function earlierCharacters(roundHistory, playerId) {
  return (roundHistory ?? []).flat().filter((l) => l?.playerId === playerId && l.character).map((l) => l.character);
}

// Picks a random character from the given anime list, tagging it with its
// series. twoStepRandom picks a show first (every show equally likely) then a
// character within it; otherwise every distinct character across all shows is
// equally likely. `excluding` (a character, or a list of them) is left out so a
// re-roll never hands back what's already on screen, and a player is not dealt
// a character they already were earlier in the match — unless that leaves
// nothing. `recent` (name keys, shared/utils/recentDeals.js) is what this device
// saw revealed in its last few games: dealt around too, but only while enough
// others are left. Returns null if there's nothing to pick from.
export function pickRandomCharacter(animeList, twoStepRandom = false, excluding = null, recent = null) {
  if (!animeList || animeList.length === 0) return null;
  const avoid = new Set([].concat(excluding ?? []).filter(Boolean).map(characterKey));
  let pool;
  if (twoStepRandom) {
    // From the shows with somebody left to deal: a show whose one character has
    // already been out would otherwise deal them again.
    const open = animeList.filter((a) => a.characters.some((c) => !avoid.has(characterKey(c))));
    const shows = open.length ? open : animeList;
    const anime = shows[Math.floor(Math.random() * shows.length)];
    pool = dedupeByName(anime.characters.map((c) => ({ ...c, series: anime.title })));
  } else {
    pool = dedupeByName(animeList.flatMap((a) => a.characters.map((c) => ({ ...c, series: a.title }))));
  }
  if (avoid.size) {
    const remaining = pool.filter((c) => !avoid.has(characterKey(c)));
    if (remaining.length > 0) pool = remaining;
  }
  pool = preferFresh(pool, characterKey, recent, HIDDEN_FRESH_MIN);
  return pool[Math.floor(Math.random() * pool.length)];
}
