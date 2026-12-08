import { RACE } from './rules';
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
  // The spoiler guard. Off, frames come only from a show's first season (and
  // never its last two episodes; stillsFormat.js). On, every season — which
  // can show who is still standing in season four.
  laterSeasons: false,
  // The shows the table left out (ShowPicker, shared/utils/showFilter.js).
  showsOff: [],

  // --- one device ---
  // As AniTune's: buzz pads or shout it for a race; pass the device or say it
  // out loud for everyone-guesses.
  localRace: 'buzz',
  localEntry: 'private',
};

export const POOLS = [
  { id: 'lists', label: 'Our lists', blurb: 'Shows from the table’s own lists.' },
  { id: 'popular', label: 'Any popular show', blurb: 'Any of the best-known shows, watched or not. No list needed.' },
];

export const LOCAL_RACE_STYLES = [
  { id: 'buzz', label: 'Buzz pads', blurb: 'A button for each player on the screen. On a laptop, number keys 1–9 buzz too.' },
  { id: 'shout', label: 'Shout it', blurb: 'Everyone shouts the answer; tap who said it first, then check it together. A wrong call ends the frame, since the answer is on screen.' },
];

export const LOCAL_ENTRY_STYLES = [
  { id: 'private', label: 'Pass the device', blurb: 'Each of you gets the frame from its tightest crop, in private, one at a time.' },
  { id: 'aloud', label: 'Say it out loud', blurb: 'The frame zooms out for the whole table; everyone says their answer, then the table ticks who got it. No speed bonus.' },
];
