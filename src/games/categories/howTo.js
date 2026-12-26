import { DEFAULT_PREFS, SOURCE_LABELS } from './prefs';
import { HINT_COST, MIN_PLAYERS, WRONG_DECLARATION_COST } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'You have a secret category, like “Wears glasses”. Everyone can see it but you. Work it out.',
  players: `${MIN_PLAYERS}+ players`,
  sections: [
    {
      title: 'A round',
      items: [
        'The others pick your category. Sharing one device? Look away.',
        'On your turn, name one character or show. The next player says if it fits.',
        'Think you know your category? Declare it. It counts if more than half the others agree.',
        `A wrong declaration costs ${WRONG_DECLARATION_COST} names.`,
        `Stuck? Ask for a hint: someone names one that fits. It costs ${HINT_COST} names.`,
        'Out of names? You get one last guess.',
      ],
    },
    {
      title: 'Scoring',
      items: [
        `You get ${DEFAULT_PREFS.proposalCap} names a round. The fewer you use, the more you score.`,
        'If you don’t work it out, you score nothing.',
        `Most points after ${DEFAULT_PREFS.rounds} rounds wins.`,
      ],
    },
    {
      title: 'Settings',
      items: [
        `${SOURCE_LABELS.random.label}: the game picks the categories.`,
        'Opinion categories too: adds ones like “Never shuts up”. They are harder.',
        'Your own categories: write some. Each is used once.',
      ],
    },
  ],
};
