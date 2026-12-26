import { DEFAULT_PREFS } from './prefs';
import { HINT_COST, MIN_PLAYERS, MISS_COST, TILES, WRONG_BONUS } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: `A character hides under ${TILES} tiles. Name them by uncovering as few as you can.`,
  players: `${MIN_PLAYERS}+ players`,
  sections: [
    {
      title: 'A round',
      items: [
        'Take turns bidding how few tiles you need. Bid lower, or pass.',
        `The lowest bidder spends their bid. A tile costs 1 and a hint costs ${HINT_COST}.`,
        'Name the character whenever you’re ready.',
      ],
    },
    {
      title: 'Scoring',
      items: [
        `Right: you score ${TILES} minus your bid.`,
        `Wrong: every other player scores ${WRONG_BONUS}.`,
        `With multiple choice, a wrong name also costs you ${MISS_COST}.`,
        `Most points after ${DEFAULT_PREFS.rounds} rounds wins.`,
      ],
    },
    {
      title: 'Settings',
      items: [
        'Choose shows: turn off shows you don’t want.',
      ],
    },
  ],
};
