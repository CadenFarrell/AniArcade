import { CARDS_RANGE } from './deal';

// Every option AniOut remembers between sessions, at its literal default — and
// the schema useGamePrefs validates a saved blob against. Setup and the lobby
// offer the same set through one AniOutSettings card.
//
//   rounds: 8          — long enough that every kind of connection tends to
//                        come up once.
//   cards: 6           — five who belong and one who does not: few enough to
//                        hold in your head, enough that a lucky tap is 1 in 6.
//   reasons: true      — saying WHY is what separates knowing from guessing,
//                        and it is worth a point only beside a right pick.
//   mode: 'odd'        — "Odd one out" (rounds of `cards`) or "Groups of
//                        four" (boards of 16 to sort, groups.js). A whole
//                        match is one or the other.
//   boards: 3          — a groups match's length: a board takes a few
//                        minutes to sort, so three is a match the length of
//                        eight odd-one-out rounds.
//   reasonStyle: 'choose' — with reasons on, how a player gives one: 'choose'
//                        a sentence among decoys, or 'type' it and the app
//                        checks the key word (connections.reasonMatches),
//                        the table accepting a near miss at the reveal. Choose
//                        stays the default so a saved table keeps its game;
//                        typing is the harder one, since choices can be
//                        eliminated.
//   customBoards: 'off' — boards players build by hand (boards.js): 'off',
//                        'mix' (into a normal match) or 'only' (a match of
//                        nothing but them). Off by default: a table with no
//                        boards would otherwise see a setting about nothing.
//   sharedOnly: false  — "Shared characters first": a pool of characters on
//                        EVERY list rarely holds eight clean rounds, so on it
//                        deals from everyone's lists when it falls short
//                        (deal.js's sharedFallback). The deal leans toward
//                        characters more of the table knows either way.
export const DEFAULT_PREFS = {
  rounds: 8,
  cards: 6,
  reasons: true,
  mode: 'odd',
  boards: 3,
  sharedOnly: false,
  reasonStyle: 'choose',
  customBoards: 'off',
  // The shows the table left out (ShowPicker, shared/utils/showFilter.js);
  // empty is every show. Only the host's deal reads it.
  showsOff: [],
};

export const REASON_STYLES = ['choose', 'type'];
export const CUSTOM_BOARDS = ['off', 'mix', 'only'];

export const MODES = ['odd', 'groups'];
export const BOARDS_RANGE = { min: 1, max: 6 };

export const ROUNDS_RANGE = { min: 4, max: 15 };
export { CARDS_RANGE };
