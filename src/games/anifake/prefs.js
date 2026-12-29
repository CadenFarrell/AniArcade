import { DEFAULT_FAME_ID } from './fame';
import { DEFAULT_MODE_ID } from './modes';
import { DEFAULT_CLUE_ROUNDS, DEFAULT_CLUE_SECONDS, DEFAULT_MATCH_ROUNDS } from './rules';
import { YEAR_MIN, YEAR_MAX } from '../../shared/showGuess/showPool';

// Every option AniFake remembers between sessions, at its literal default.
// One module rather than a literal in each screen, and it doubles as the schema
// useGamePrefs validates a saved blob against.
//
// `talkMode` is local-only today — the lobby does not render it, so it simply
// never appears in the partial the lobby saves.
// shared/showGuess/popularPool.js's two pools, said about the secret character.
export const CHARACTER_POOLS = [
  { id: 'lists', label: 'Our lists', blurb: 'The secret character comes from the table’s own lists.' },
  { id: 'popular', label: 'Any popular show', blurb: 'Main characters from well-known shows. No list needed.' },
];

export const DEFAULT_PREFS = {
  mode: DEFAULT_MODE_ID,
  laps: DEFAULT_CLUE_ROUNDS,
  // Whose characters are dealt: 'lists', the table's own, or 'popular', the
  // MAIN cast of well-known shows (shared/showGuess/popularPool.js), so a
  // table with no lists can play. The three dials below it apply to that pool
  // alone; the shared switch, the show pick and `fame` only to 'lists'.
  //
  // It starts on 'known' where AniGuess starts on 'any' (Caden, 2026-12-22):
  // here one player not knowing the character spoils the round for everybody.
  pool: 'lists',
  popularity: 'known',
  yearFrom: YEAR_MIN,
  yearTo: YEAR_MAX,
  sharedOnly: true,
  talkMode: false,
  // Both default ON, so the fix reaches tables that never open the settings
  // card. mergePrefs fills missing keys from here, which means an existing
  // player's saved blob picks both up on the next read — intended, since
  // changing the current behaviour is the point, but worth knowing that it
  // happens without them asking.
  fame: DEFAULT_FAME_ID,
  allowRedeal: true,
  // A match of this many rounds, then a final podium; 0 is endless. On by
  // default, so an existing player's next session ends on a winner — the
  // reason it was added.
  rounds: DEFAULT_MATCH_ROUNDS,
  clueSeconds: DEFAULT_CLUE_SECONDS,
  // The shows the table left out (ShowPicker, shared/utils/showFilter.js);
  // empty is every show.
  showsOff: [],
};
