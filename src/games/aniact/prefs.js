import { cleanShowsOff } from '../../shared/utils/showFilter';

// Every option AniAct remembers between sessions, at its literal default — and
// the schema useGamePrefs validates a saved blob against. Setup and the lobby
// offer the same set through one AniActSettings card.
//
//   laps: 1           — how many times the bigger team goes round. The smaller
//                       team gets the same number of turns, so somebody on it
//                       may act twice (rules.js turnsFor).
//   actSeconds: 90    — the clock. Acting is slower to read than a drawing:
//                       the first twenty seconds go on "is it a show?".
//   sounds: false     — silent, as charades is. On, noises count and words
//                       still don't. The app cannot hear, so the table polices
//                       it and every acting screen says which it is.
//   characters, shows, moves — what may come up. Three booleans rather than a
//                       list, so mergePrefs can check each one's type.
//   choices: 3        — cards the actor picks from. One would be a lottery.
export const DEFAULT_PREFS = {
  laps: 1,
  actSeconds: 90,
  sounds: false,
  characters: true,
  shows: true,
  moves: true,
  choices: 3,
  // The shows the table left out (ShowPicker, shared/utils/showFilter.js);
  // empty is every show. Copied onto the game, since the actor's phone deals.
  showsOff: [],
};

export const ACT_SECONDS = [60, 90, 120];
export const CHOICES_RANGE = { min: 2, max: 4 };

/** The kinds of card, in the order the settings card lists them. */
export const KINDS = ['characters', 'shows', 'moves'];
/** The kinds this table left on. */
export const kindsOf = (settings) => KINDS.filter((k) => settings?.[k] !== false);

/** A saved blob's values back into range: a stray number never reaches the rules. */
export function cleanPrefs(prefs) {
  const p = { ...DEFAULT_PREFS, ...prefs };
  // Nothing to act is a game that cannot start: a blob saved like that starts over.
  const none = kindsOf(p).length === 0;
  return {
    ...p,
    ...(none ? { characters: true, shows: true, moves: true } : {}),
    actSeconds: ACT_SECONDS.includes(p.actSeconds) ? p.actSeconds : DEFAULT_PREFS.actSeconds,
    choices: Math.min(CHOICES_RANGE.max, Math.max(CHOICES_RANGE.min, Math.round(Number(p.choices) || DEFAULT_PREFS.choices))),
    showsOff: cleanShowsOff(p.showsOff),
  };
}
