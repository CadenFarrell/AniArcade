import { DEFAULT_MATCH_ROUNDS } from './rules';
import { DEFAULT_POPULARITY_ID } from '../../shared/showGuess/popularity';
import { YEAR_MIN, YEAR_MAX } from '../../shared/showGuess/showPool';

// Every option AniGuess remembers between sessions, at its literal default.
//
// One module rather than a literal in each screen: PlayerSetup and OnlineLobby
// both declared these independently, so the two could drift without anything
// catching it. It doubles as the schema useGamePrefs validates a saved blob
// against — see shared/utils/gamePrefs.js.
//
// The lobby offers only a subset (no timer, no talk mode), which is fine and is
// exactly why savePrefs merges: it saves the three it renders and leaves the
// rest of the slice alone.
export const DEFAULT_PREFS = {
  // A match of this many rounds, then the final leaderboard; 0 is endless. On
  // by default so a session ends on a winner (rules.DEFAULT_MATCH_ROUNDS).
  rounds: DEFAULT_MATCH_ROUNDS,
  // Whose characters are dealt: 'lists' — each player's from their own list —
  // or 'popular', the MAIN cast of the stills pack's well-known shows (shared/
  // showGuess/popularPool.js; main cast settled with Caden, 2026-12-10, since
  // the table has to know who a character is to answer about them). So a
  // table with no lists can play. The three dials below apply to it alone;
  // the shared switch and the show pick only to 'lists'.
  pool: 'lists',
  popularity: DEFAULT_POPULARITY_ID,
  yearFrom: YEAR_MIN,
  yearTo: YEAR_MAX,
  sharedShowsOnly: true,
  talkMode: false,
  timerEnabled: false,
  timerSeconds: 60,
  // The shows the table left out (ShowPicker, shared/utils/showFilter.js);
  // empty is every show. In the session's settings, because online the
  // character is picked on the other players' devices.
  showsOff: [],
};

// Two settings nobody changed, fixed since 2026-12-29 (Caden). They still travel
// in a game's settings, so a room or a saved game from a build that had them
// scores and deals by the same rules.
// - twoStepRandom: a show is drawn first, then someone from it, so the show with
//   the biggest cast is not dealt most.
// - pointsPerPosition: 1st, 2nd, 3rd, then everybody who did not place.
export const FIXED_SETTINGS = { twoStepRandom: true, pointsPerPosition: [3, 2, 1, 0] };

export const TIMER_SECONDS = [30, 60, 90, 120, 180, 300];

// shared/showGuess/popularPool.js's two pools, said about characters.
export const CHARACTER_POOLS = [
  { id: 'lists', label: 'Our lists', blurb: 'You get a character from your own list.' },
  { id: 'popular', label: 'Any popular show', blurb: 'Main characters from well-known shows. No list needed.' },
];
