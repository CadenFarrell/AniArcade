import { ROLE_DECKS } from './roles';
import { THEMES, isTheme } from './themes';
import { cleanShowsOff } from '../../shared/utils/showFilter';

// Every option AniDraft remembers between sessions, at its literal default — and
// the schema useGamePrefs validates a saved blob against. Setup and the lobby
// offer the same set through one AniDraftSettings card.
//
//   mode: 'roles'  — a team, voted on role by role. 'build' makes one fighter
//                    (or roommate, or thief) out of five characters and votes
//                    once on the whole thing (themes.js).
//   dealFrom: 'board' — one board everyone picks from. 'random' deals each
//                    picker one character, who goes in a slot blind to the next.
//   theme: 'shuffle' — a 'build' round's theme: a new one each round, or the
//                    one named here. The host can still change it at the table.
//   rounds: 'auto' — fewer drafts for a bigger table (rules.js's AUTO_ROUNDS),
//                    so every table is one sitting. Kept as TEXT on purpose:
//                    Start saves the whole card, so everyone who had played
//                    held the old default, the number 3, and mergePrefs drops
//                    it for being a number. roundsFor() makes it a count.
//   pool: 'main'   — main characters: the ones a table has opinions about.
//   pickClock: 0   — no pick clock. Online only (a table on one phone sets
//                    its own pace); a host with a slow drafter turns it on.
//   roleDeck: 'both' — the built-in roles plus any this device has written,
//                    which with none written is just the built-in deck
//                    (roles.js's ROLE_DECKS says why that is the default).
export const DEFAULT_PREFS = {
  mode: 'roles',
  dealFrom: 'board',
  theme: 'shuffle',
  rounds: 'auto',
  pool: 'main',
  pickClock: 0,
  roleDeck: 'both',
  // Only characters on every player's list (ShowPicker's switch). Off, or a
  // table whose lists barely meet would have nothing to deal.
  sharedOnly: false,
  // The shows the table left out (ShowPicker, shared/utils/showFilter.js);
  // empty is every show. Copied onto the game, since any phone deals "Next".
  showsOff: [],
};

export const MODE_OPTIONS = [
  { value: 'roles', label: 'Draft a team', blurb: 'Fill roles like Captain or Final Boss, then vote on each role.' },
  { value: 'build', label: 'Best build', blurb: 'Take one thing from each character, like their strength or their brains. Then vote once on the best build.' },
];
export const DEAL_OPTIONS = [
  { value: 'board', label: 'A shared board', blurb: 'Everyone takes turns picking from the same characters.' },
  { value: 'random', label: 'Random, one at a time', blurb: 'You’re dealt one character at a time and choose where they go.' },
];
export const THEME_OPTIONS = [
  { value: 'shuffle', label: 'Shuffle each round' },
  ...THEMES.map((t) => ({ value: t.id, label: t.name })),
];
export const ROUNDS_OPTIONS = ['auto', '1', '2', '3', '5'];
export const ROLE_DECK_OPTIONS = ROLE_DECKS;
export const POOL_OPTIONS = [
  { value: 'main', label: 'Main characters', blurb: 'Only the leads of each show.' },
  { value: 'all', label: 'Anyone on the lists', blurb: 'Side characters too, so some will be harder to know.' },
];
export const CLOCK_OPTIONS = [
  { value: 0, label: 'No clock' },
  { value: 30, label: '30 seconds a pick' },
  { value: 60, label: '60 seconds a pick' },
];

/** A saved blob's values back onto what the card offers (mergePrefs only checks types). */
export function cleanPrefs(prefs) {
  const pick = (v, options, fallback) => (options.includes(v) ? v : fallback);
  return {
    mode: pick(prefs?.mode, MODE_OPTIONS.map((o) => o.value), DEFAULT_PREFS.mode),
    dealFrom: pick(prefs?.dealFrom, DEAL_OPTIONS.map((o) => o.value), DEFAULT_PREFS.dealFrom),
    theme: isTheme(prefs?.theme) ? prefs.theme : DEFAULT_PREFS.theme,
    rounds: pick(prefs?.rounds, ROUNDS_OPTIONS, DEFAULT_PREFS.rounds),
    pool: pick(prefs?.pool, POOL_OPTIONS.map((o) => o.value), DEFAULT_PREFS.pool),
    pickClock: pick(prefs?.pickClock, CLOCK_OPTIONS.map((o) => o.value), DEFAULT_PREFS.pickClock),
    roleDeck: pick(prefs?.roleDeck, ROLE_DECK_OPTIONS.map((o) => o.value), DEFAULT_PREFS.roleDeck),
    sharedOnly: prefs?.sharedOnly === true,
    showsOff: cleanShowsOff(prefs?.showsOff),
  };
}
