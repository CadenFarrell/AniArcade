import { MIN_CAP, MAX_CAP, WRONG_DECLARATION_COST } from './rules';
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
    short: 'You each name one thing in turn, until everybody is out.',
    more: `A go is a single name: you say one, the table answers, and it passes on. Your
           round ends when you declare a category correctly, run out of names, or give
           up — everyone else keeps playing until they do the same. Every round starts
           on fresh categories, picked again or dealt again, so a longer session is more
           clauses rather than longer goes. Who opens moves round the table each time.`,
  },

  // No `short` here or on categoryPool: each box already says what it does in
  // its own hint (OptionRow), so a line under the pair only said it again
  // (Caden, 2026-12-06). The Detail note is the whole of their help.
  categorySource: {
    // The thing people ask first, said plainly: the round itself is identical
    // either way. Only where the clause comes from differs.
    more: `The table picks: before the round, each of you looks away in turn while
           everyone else agrees on a category for you — one of the built-ins, one of
           their own, or one they make up. Dealt at random: the game deals them. Either
           way you cannot see yours, everyone else can, one judge answers your names, and
           the rule you are working out is your own.`,
  },

  proposalCap: {
    short: 'How many names each of you gets for the whole round.',
    // The scoring is the reason this is a dial rather than a constant: the cap
    // IS the top score, so raising it makes an early solve worth more as well
    // as making a round longer. The miss cost is quoted from rules.js rather
    // than written out, so changing the number cannot leave this lying.
    more: `Spent one at a time as the go passes round, not in one sitting. Solving early
           scores more — a solve is worth the cap minus the names you spent — so this
           sets the size of the prize as well as the length of a round. A wrong
           declaration costs ${WRONG_DECLARATION_COST} of them rather than ending your
           round, and when they run out you still get one final guess. Below about six, an unlucky
           opening leaves nothing to reason from.`,
  },

  categoryPool: {
    more: `One pool for the whole table, not one per player. You cannot see your own
           category, so the prompt telling you what to name is the only clue you get about
           it — and when the table picks, it tells them what kind of category to pick.`,
  },

  useCustom: {
    short: 'Put your own written categories in play alongside the built-in ones. Each is used once.',
    // Why "used once": everybody watched it be written, so a clause that has
    // already been played is one the whole table can guess.
    more: `They stay on this device, mixed in with the built-ins when you are picking for
           somebody and in the deal when it is random. Once one has been played it is
           retired, because everyone has seen it — put it back from the list below when
           you want it again. Online, only the category actually in play reaches the
           room, so the rest of your list is never published.`,
  },

  opinionCategories: {
    short: 'Also offer categories that are a matter of taste, or about the people playing.',
    more: `Off, every built-in is a fact anybody who knows the character or show would rule
           on the same way — “Wears glasses”, “Is set in space”. On, the list also holds
           ones like “Never shuts up” and “Somebody here dropped it”, which are fun but much
           harder to work out, because the answers depend on who is judging. Your own
           written categories are always in play either way.`,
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
  if (picked) return `${base} The table can pick one of them or write their own for each player.`;
  return players > size
    ? `${base} With ${players} playing, some of you will share one — write a few of your own to spread it out.`
    : base;
};

// The one line the setup screen leads with, and the reason it is worth saying
// out loud: a player arriving from AniGuess or AniTune assumes every game here
// needs an import, and will go and run one before pressing start.
export const NO_LIST_NEEDED = 'No anime list needed — every answer is judged by the table.';

export const capHelp = `Between ${MIN_CAP} and ${MAX_CAP}.`;
