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
//   judging: 'one'    — one judge all game, and lives. 'turns' passes the job
//                       round, so everyone competes, for points (rules.js;
//                       Caden, 2026-12-29: an option, the original stays default).
//   judgeTurns: 2     — times each player judges then: 6 rounds for three,
//                       10 for five.
//   seconds: 30       — to type one answer. One name is quick; the clock is
//                       there so nobody waits to see what the room does.
//
// The judge is NOT a pref: who referees is a choice about tonight's table, and
// a saved pick would sit a player in the chair who is not even here.
export const DEFAULT_PREFS = {
  prompts: MODES.LADDER,
  lives: 3,
  judging: 'one',
  judgeTurns: 2,
  seconds: 30,
  // Only shows on every player's list (ShowPicker's switch). Off, or a table
  // whose lists barely meet would have nothing to play.
  sharedOnly: false,
  // The shows the table left out (ShowPicker, shared/utils/showFilter.js);
  // empty is every show. Only the dealing device reads it.
  showsOff: [],
};

export const LIVES_OPTIONS = [1, 2, 3, 4, 5];
export const JUDGING_OPTIONS = [
  { value: 'one', label: 'One judge', blurb: 'One player judges the whole game. The last dodger with a life wins.' },
  { value: 'turns', label: 'Take turns', blurb: 'Everyone gets to judge. Score a point for each safe answer, and one for each player you catch.' },
];
export const JUDGE_TURNS_OPTIONS = [1, 2, 3];
export const SECONDS_OPTIONS = [15, 20, 30, 45, 60];

export const PROMPT_OPTIONS = [
  { id: MODES.LADDER, label: 'The game narrows it', blurb: 'Each prompt narrows the last, like “Action anime”, then “Action anime that began in the 2010s”.' },
  { id: MODES.PICK, label: 'Judge picks', blurb: 'The judge picks each prompt from three.' },
  { id: MODES.WRITE, label: 'Judge writes', blurb: 'The judge types each prompt, and the others check every answer.' },
];

/** Whether the judging goes round the table. */
export const takesTurns = (settings) => settings?.judging === 'turns';
/** Times each player judges, or the default for anything the card does not offer. */
export const judgeTurns = (settings) => (JUDGE_TURNS_OPTIONS.includes(settings?.judgeTurns) ? settings.judgeTurns : DEFAULT_PREFS.judgeTurns);

/** A setting's prompt source, or the default for anything unknown. */
export const promptMode = (settings) => (PROMPT_OPTIONS.some((o) => o.id === settings?.prompts) ? settings.prompts : DEFAULT_PREFS.prompts);
