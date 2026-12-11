import { MODES } from './rules';

// Every option AniDodge remembers between sessions, at its literal default —
// and the schema useGamePrefs validates a saved blob against. Setup and the
// lobby offer the same set through one DodgeSettings card.
//
//   prompts: 'ladder' — where each round's prompt comes from (Caden,
//                       2026-12-10: all three are good, as a setting; the
//                       ladder by default, so nobody has to think one up):
//                       the game narrows one theme a rung at a time; the
//                       judge picks from three; or the judge writes it.
//   lives: 3          — a dodger's lives. Three survives one bad read and one
//                       bad answer, and a game of five still ends in ~10 rounds.
//   seconds: 30       — to type one answer. One name is quick; the clock is
//                       there so nobody waits to see what the room does.
//
// The judge is NOT a pref: who referees is a choice about tonight's table, and
// a saved pick would sit a player in the chair who is not even here.
export const DEFAULT_PREFS = {
  prompts: MODES.LADDER,
  lives: 3,
  seconds: 30,
  // The shows the table left out (ShowPicker, shared/utils/showFilter.js);
  // empty is every show. Only the dealing device reads it.
  showsOff: [],
};

export const LIVES_OPTIONS = [1, 2, 3, 4, 5];
export const SECONDS_OPTIONS = [15, 20, 30, 45, 60];

export const PROMPT_OPTIONS = [
  { id: MODES.LADDER, label: 'The game narrows it', blurb: 'One theme gets narrower every round — “Action anime”, then “…from the 2010s”, then “…animated by MAPPA”.' },
  { id: MODES.PICK, label: 'Judge picks', blurb: 'Each round the judge picks the next prompt from three narrower ones the game deals.' },
  { id: MODES.WRITE, label: 'Judge writes', blurb: 'The judge types each prompt. The arcade can’t check answers to it, so the table rules on every one.' },
];

/** A setting's prompt source, or the default for anything unknown. */
export const promptMode = (settings) => (PROMPT_OPTIONS.some((o) => o.id === settings?.prompts) ? settings.prompts : DEFAULT_PREFS.prompts);
