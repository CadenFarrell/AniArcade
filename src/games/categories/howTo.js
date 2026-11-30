import { DEFAULT_PREFS, SOURCE_LABELS } from './prefs';
import { MIN_PLAYERS, WRONG_DECLARATION_COST } from './rules';
import { CATEGORIES } from './categories';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' own constants. The scoring line mirrors scoreTurn: fewer names spent
// is worth more, up to the per-round cap.
const { label: table } = SOURCE_LABELS.table;
const { label: random } = SOURCE_LABELS.random;

export const HOW_TO = {
  goal: 'Work out your own hidden category, like “Wears glasses”, from the names that fit it.',
  players: `${MIN_PLAYERS}+ players`,
  sections: [
    {
      title: 'Your category',
      items: [
        'Everyone has a secret category that everyone can see except them.',
        `${table} (the usual game): before the round, each of you looks away in turn while everyone else agrees on a category for you.`,
        `${random}: the game deals them instead.`,
      ],
    },
    {
      title: 'The categories',
      items: [
        `About ${CATEGORIES.filter((c) => c.tone === 'fact').length} built-in categories, all facts anybody who knows the character or show would answer the same way.`,
        'Turn on “Opinion categories too” for ones like “Never shuts up” or “Somebody here dropped it”. They are funnier and much harder.',
        'You can write your own. Each is used once: after it has been played, everyone knows it, so it is set aside until you put it back.',
      ],
    },
    {
      title: 'Your go',
      items: [
        'Name one character or show. Your judge, the next player round, says whether it fits your category.',
        'The seat moves on after every name, so it comes back round quickly.',
        'When you think you know your category, declare it. Everyone else votes on it against the real one, and it counts if more than half say yes: the same rule in other words counts, close does not.',
        `A wrong declaration costs you ${WRONG_DECLARATION_COST} names.`,
        'When your names run out, you hear the answer to your last one and then get one final guess.',
      ],
    },
    {
      title: 'Scoring',
      items: [
        `You get ${DEFAULT_PREFS.proposalCap} names a round by default. A right declaration scores more the fewer names you used: a point less for every two names, never under half.`,
        'Running out of names, or giving up, scores nothing that round. Picking somebody’s category scores nothing either.',
        `${DEFAULT_PREFS.rounds} rounds by default. Highest total wins.`,
      ],
    },
  ],
};
