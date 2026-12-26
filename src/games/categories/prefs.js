import { CATEGORY_SOURCES } from './rules';

// Every option AniTag remembers between sessions, at its literal default. One
// module rather than a literal in each screen — AniTagSetup and OnlineLobby
// offer overlapping sets and both import this — and it doubles as the schema
// useGamePrefs validates a saved blob against (see shared/utils/gamePrefs.js).
//
// THIS GAME NEEDS NO ANILIST IMPORT, AND NOTHING HERE MAY QUIETLY CHANGE THAT.
// A proposal is free text judged by a person, so no pool is ever drawn from
// anybody's list — which makes AniTag the second game in the arcade (after
// AniWave's default clue mode) that a brand-new player can open and play. There
// is deliberately no `sharedOnly`, no card pool and no minimum list size in this
// file, and adding one would be adding the requirement itself. AniWave's prefs.js
// carries the same warning about `clueMode`; decide it out loud rather than
// discover it.
//
// `categoryPool` is NOT that requirement sneaking back in. It picks which
// built-in clauses get dealt — ones about shows, or ones about characters — and
// both lists ship in categories.js. It reaches nobody's profile.
export const DEFAULT_PREFS = {
  rounds: 3,
  // 'table' | 'random' — where each player's hidden category comes from.
  // Copied onto the round node, because rules.js ACTS on it (startRound opens a
  // `picking` phase for one and not the other), which is CLAUDE.md's stated
  // test for which prefs reach round state.
  //
  // A NEW KEY RATHER THAN A RETYPED `categoryMode`, on purpose. The old key
  // chose between this game and "pick your own", which is gone; a saved
  // `categoryMode` is now an unknown key that mergePrefs drops on the next
  // read, so everyone lands on the table pick without a stale value meaning
  // something it no longer does. rules.js's own fallback is the opposite
  // ('random'), which is not a contradiction — see toSource there.
  categorySource: 'table',
  // Names per player, per ROUND — spent one at a time, because the seat moves
  // after every single name. Copied onto the round node, unlike everything else
  // here, because rules.js ACTS on it (see settlePending and proposalsUsed),
  // which is CLAUDE.md's stated test for which prefs reach round state. A
  // mid-session change would otherwise re-cap a round already half-spent.
  //
  // It is not simply "how long your turn is" any more: a missed declaration is
  // charged against it at WRONG_DECLARATION_COST, so the cap is also the price
  // list for guessing early.
  proposalCap: 10,
  // 'shows' | 'characters'. One pool per session, not one per player: the hot
  // seat cannot see their clause, so the prompt telling them what to name is the
  // only thing that says which pool it is about, and a per-player pool would
  // turn that prompt into a clue. See the note on CATEGORIES.
  categoryPool: 'characters',
  // Whether the player's own written categories are in play. When the table
  // picks, they head the list of suggestions on this device and can come up
  // from "Deal one at random"; in a random deal they join the built-ins. On by
  // default: somebody who has written one wrote it to play it, and a table with
  // none is unaffected either way.
  useCustom: true,
  // Whether the built-ins that are a matter of taste ("Never shuts up") or
  // about the people playing ("Somebody here dropped it") are dealt and
  // offered. OFF BY DEFAULT, on purpose and reaching every existing player:
  // those were the clauses a table found near-impossible to work out, because
  // two judges answer the same name differently and the hot seat reasons from
  // the verdicts. A written category is never filtered by it. Not copied onto
  // the round — it only decides how the deal and the picker draw, which is
  // CLAUDE.md's test for what stays out of round state.
  opinionCategories: false,
  // Whether a player may ask for a hint: somebody names one that fits, for
  // HINT_COST names. Copied onto the round, because rules.js acts on it.
  hints: true,
};

// Where a session's clauses come from, in the order the screens render them.
// Defined in rules.js, which acts on it, and re-exported here beside the other
// option lists so a screen cannot invent a third.
export { CATEGORY_SOURCES };

// What each source is called on screen, and the one line that says how it
// differs. Only how it differs: the two boxes sit side by side, half a phone
// card wide (Caden, 2026-12-06, after AniTag's card ran twice as tall as any
// other game's). Each blurb used to repeat "One judge answers, and you work out
// your own" — true, and the thing a player coming from the removed "pick your
// own" needs, but said twice at full width it cost the card a hundred pixels.
// It now lives once, in SETTING_HELP.categorySource's Detail note.
export const SOURCE_LABELS = {
  table: {
    label: 'The table picks',
    blurb: 'The others choose it while you look away.',
    // Online nobody has to look away: your own phone never shows it.
    onlineBlurb: 'The others choose it. You can’t see it.',
  },
  random: {
    label: 'Dealt at random',
    blurb: 'The game deals it. Nobody chooses.',
  },
};

// Bounds for the round-count field. A session of one is a legitimate warm-up;
// the upper bound only exists to stop a typo producing a game the leaderboard
// cannot show.
export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 20;

// The pools a session can draw from, in the order the setup screen renders
// them. Exported so a screen cannot invent a third that categories.js has never
// heard of.
export const CATEGORY_POOLS = ['characters', 'shows'];

// What each pool is called on screen, and what a turn in it asks you to name.
// `noun` is singular because it lands in "Name a character" — the prompt the
// hot seat spends the whole turn looking at.
export const POOL_LABELS = {
  characters: { label: 'Characters', noun: 'character', plural: 'characters' },
  shows: { label: 'Shows', noun: 'show', plural: 'shows' },
};
