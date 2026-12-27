import { HINT_COST, MIN_CAP, MAX_CAP, WRONG_DECLARATION_COST } from './rules';
import { POOL_LABELS } from './prefs';

// The note under each setting, in the two tiers SettingHelp renders: `short` is
// always on screen, `more` only when the player asks for it.
//
// One module rather than two copies of the copy, for the reason anifake/help.js
// and wavelength/help.js both give: the setup screen and the online lobby offer
// overlapping options, and two screens holding the same paragraph by convention
// is a promise nobody keeps.

export const SETTING_HELP = {
  rounds: {
    short: 'How many categories each player gets.',
    more: `A round ends when everyone has worked out their category or run out of names.`,
  },

  // No `short` here or on categoryPool: each box already says what it does in
  // its own hint (OptionRow), so a line under the pair only said it again
  // (Caden, 2026-12-06). The Detail note is the whole of their help.
  categorySource: {
    // The thing people ask first, said plainly: the round itself is identical
    // either way. Only where the clause comes from differs.
    more: `Either way, everyone can see your category except you.`,
  },

  proposalCap: {
    short: 'How many names each player gets in a round.',
    // The scoring is the reason this is a dial rather than a constant: the cap
    // IS the top score, so raising it makes an early solve worth more as well
    // as making a round longer. The miss cost is quoted from rules.js rather
    // than written out, so changing the number cannot leave this lying.
    more: `The fewer you use, the more you score. A wrong guess costs ${WRONG_DECLARATION_COST}. Below six is very hard.`,
  },

  categoryPool: {
    more: `Everyone’s category is about the same kind of thing.`,
  },

  useCustom: {
    short: 'Add categories you wrote. Each is used once.',
    guest: 'Categories the host wrote. Each is used once.',
    // Why "used once": everybody watched it be written, so a clause that has
    // already been played is one the whole table can guess.
    more: `To use one again, put it back from the list below.`,
  },

  hints: {
    short: `On your turn, ask for one that fits. It costs ${HINT_COST} names.`,
  },

  opinionCategories: {
    short: 'Adds ones like “Never shuts up”. They are harder.',
    more: `The answers depend on who is judging. With this off, every category is a fact, like “Wears glasses”.`,
  },
};

// The written-categories line on the settings card: how many are still unspent.
export const customCount = (categories = []) => {
  const played = categories.filter((c) => c.played).length;
  const ready = categories.length - played;
  if (!categories.length) return 'You have not written any yet.';
  return played ? `${ready} ready, ${played} played.` : `${ready} ready.`;
};

// Said under the pool control. Not a warning — every pool ships enough clauses
// for an ordinary table — but the count is worth showing.
//
// THE WARNING ONLY APPLIES TO A RANDOM DEAL, because only a deal can hand two
// people the same clause without anybody choosing to. When the table picks, a
// small list is merely a shorter menu and a duplicate is the table's own
// decision, so nagging about it would be nagging about nothing.
export const poolCount = ({ size, players, pool, picked = false }) => {
  const noun = POOL_LABELS[pool]?.plural ?? 'cards';
  const base = `${size} categories about ${noun}.`;
  if (picked) return `${base} When you pick one, you can also write your own.`;
  return players > size
    ? `${base} With ${players} playing, some of you will share one.`
    : base;
};

// The one line the setup screen leads with, and the reason it is worth saying
// out loud: a player arriving from AniGuess or AniTune assumes every game here
// needs an import, and will go and run one before pressing start.
export const NO_LIST_NEEDED = 'No anime list needed.';

export const capHelp = `Between ${MIN_CAP} and ${MAX_CAP}.`;
