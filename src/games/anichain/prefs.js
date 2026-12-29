import { cleanShowsOff } from '../../shared/utils/showFilter';
// Every option AniChain remembers between sessions, at its literal default — and
// the schema useGamePrefs validates a saved blob against. Setup and the lobby
// offer the same set through one AniChainSettings card.
//
//   shape: 'pair'  — one pair of givers, everyone else guessing: it plays at
//                    three, and the rotation hands every seat the clues.
//   cap: 10        — a word cap of ten makes word one worth ten, and leaves
//                    room for a sentence to go wrong and come back.
//   rounds: 6      — the pair moves one seat a round, so six gives a table of
//                    three, or six, every seat twice.
//   pool: 'main'   — main characters: the ones a table can build a sentence
//                    towards from a few shared words.
//   wordClock: 0   — no clock on a spoken word. Local only (online the guess
//                    window already paces the chain); a table with a giver who
//                    stalls turns it on, and a word not said in time is lost.
//   words: 'spoken' — locally the words are said out loud and the device only
//                    counts them. 'typed' passes the phone between the two
//                    givers, who type each word: the sentence is on screen
//                    and banned words are refused as they are typed, as
//                    online. Local only (online every word is typed).
//
// Teams are deliberately not here: they are who is at the table tonight, not
// a preference (AniTurf's prefs.js says the same).
export const DEFAULT_PREFS = {
  shape: 'pair',
  cap: 10,
  rounds: 6,
  pool: 'main',
  wordClock: 0,
  words: 'spoken',
  // Only characters on every player's list (ShowPicker's switch). Off, or a
  // table whose lists barely meet would have nothing to deal.
  sharedOnly: false,
  // The shows the table left out (ShowPicker, shared/utils/showFilter.js);
  // empty is every show. Copied onto the game, since a giver's phone deals.
  showsOff: [],
};

export const SHAPE_OPTIONS = [
  { value: 'pair', label: 'One pair, everyone guesses', blurb: 'Two clue-givers, everyone else guesses. The pair changes each round.' },
  { value: 'rivals', label: 'Rival givers, two teams', blurb: 'One giver from each team, sharing one sentence. After your word, only your team may guess.' },
  { value: 'teams', label: 'Team pairs, taking turns', blurb: 'Teams take turns. Each team’s pair gives clues to their own team while the other team watches.' },
];
export const CAP_OPTIONS = [6, 8, 10, 12];
export const ROUNDS_OPTIONS = [4, 6, 8];
export const WORD_CLOCK_OPTIONS = [
  { value: 0, label: 'No clock' },
  { value: 10, label: '10 seconds a word' },
  { value: 20, label: '20 seconds a word' },
];
export const WORDS_OPTIONS = [
  { value: 'spoken', label: 'Said out loud' },
  { value: 'typed', label: 'Typed on the phone' },
];
export const POOL_OPTIONS = [
  { value: 'main', label: 'Main characters', blurb: 'Only the leads of each show.' },
  { value: 'all', label: 'Anyone on the lists', blurb: 'Side characters too. They are much harder to describe.' },
];

/** A saved blob's values back onto what the card offers (mergePrefs only checks types). */
export function cleanPrefs(prefs) {
  const pick = (v, options, fallback) => (options.includes(v) ? v : fallback);
  return {
    shape: pick(prefs?.shape, SHAPE_OPTIONS.map((o) => o.value), DEFAULT_PREFS.shape),
    cap: pick(prefs?.cap, CAP_OPTIONS, DEFAULT_PREFS.cap),
    rounds: pick(prefs?.rounds, ROUNDS_OPTIONS, DEFAULT_PREFS.rounds),
    pool: pick(prefs?.pool, POOL_OPTIONS.map((o) => o.value), DEFAULT_PREFS.pool),
    wordClock: pick(prefs?.wordClock, WORD_CLOCK_OPTIONS.map((o) => o.value), DEFAULT_PREFS.wordClock),
    words: pick(prefs?.words, WORDS_OPTIONS.map((o) => o.value), DEFAULT_PREFS.words),
    sharedOnly: prefs?.sharedOnly === true,
    showsOff: cleanShowsOff(prefs?.showsOff),
  };
}
