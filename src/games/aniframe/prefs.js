import { RACE, SEASON_POINTS } from './rules';
import { DEFAULT_POPULARITY_ID } from '../../shared/showGuess/popularity';
import { YEAR_MIN, YEAR_MAX } from '../../shared/showGuess/showPool';

// Every option AniFrame remembers between sessions, at its literal default.
// It IS the schema useGamePrefs validates a saved blob against, and the one
// settings card (components/AniFrameSettings.jsx) renders it for both the
// setup screen and the lobby.
//
// AniTune's options, less the ones about sound (playback speed, clip start,
// openings and endings) and less `timed`: the zoom runs on the answer window,
// so an untimed frame would never widen.
export const DEFAULT_PREFS = {
  mode: RACE,

  // --- the round ---
  roundSize: 10,
  // The answer window, and so how long the frame takes to zoom all the way out
  // (rules.ZOOM_STEPS).
  guessSeconds: 20,
  // Race only: how long the buzzer gets to type once they have the frame.
  answerSeconds: 10,
  // Lives mode only.
  startingLives: 3,
  // Whether naming the season counts (rules.gradeGuess): 'off', 'bonus' or
  // 'required'. Frames come from every season either way (Caden, 2026-12-26).
  seasonMode: 'off',

  // --- the frames ---
  // Whose shows the frames come from: 'lists' — the table's own (AniTune's
  // pool, owners and all) — or 'popular', any show in the stills pack, so the
  // game also plays with no list at all.
  pool: 'lists',
  // With 'lists': only shows every player has on their list.
  sharedOnly: true,
  popularity: DEFAULT_POPULARITY_ID,
  yearFrom: YEAR_MIN,
  yearTo: YEAR_MAX,
  // The shows the table left out (ShowPicker, shared/utils/showFilter.js).
  showsOff: [],

  // --- one device ---
  // As AniTune's: buzz pads or shout it for a race; pass the device or say it
  // out loud for everyone-guesses.
  localRace: 'buzz',
  localEntry: 'private',
};

// The pool select is shared with every game that offers it (popularPool.js).
export { POOLS } from '../../shared/showGuess/popularPool';

export const SEASON_MODES = [
  { id: 'off', label: 'Show only', blurb: 'Just name the show. The season doesn’t matter.' },
  { id: 'bonus', label: 'Bonus for the season', blurb: `Name the show, then pick its season for ${SEASON_POINTS} extra. A wrong season costs nothing.` },
  { id: 'required', label: 'Season required', blurb: 'You need the show and its season to score.' },
];

export const LOCAL_RACE_STYLES = [
  { id: 'buzz', label: 'Buzz pads', blurb: 'A button for each player on the screen. On a laptop, number keys 1–9 buzz too.' },
  { id: 'shout', label: 'Shout it', blurb: 'Shout the answer. Tap who said it first, then check it. A wrong answer ends the frame.' },
];

export const LOCAL_ENTRY_STYLES = [
  { id: 'private', label: 'Pass the device', blurb: 'Each player sees the frame zoom out in private, one at a time.' },
  { id: 'aloud', label: 'Say it out loud', blurb: 'Everyone says their answer, then you tick who got it. No speed bonus.' },
];
