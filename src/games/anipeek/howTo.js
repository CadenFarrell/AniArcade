import { DEFAULT_PREFS } from './prefs';
import { BUYABLE, FREE_TILES, HINT_COST, MIN_PLAYERS, MISS_COST, STEAL_POINTS, TILES } from './rules';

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
        `${FREE_TILES} tiles start open. Take turns bidding how few more you need. Bid lower, or pass.`,
        `The lowest bidder spends their bid. A tile costs 1 and a hint costs ${HINT_COST}.`,
        'Name the character whenever you’re ready.',
        'If the bidder is wrong, the last other player to bid or pass gets one guess.',
      ],
    },
    {
      title: 'Scoring',
      items: [
        `Right: you score ${BUYABLE} minus your bid.`,
        `With multiple choice, a wrong bidder loses ${MISS_COST}.`,
        `Guessing right after someone else misses scores ${STEAL_POINTS}.`,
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
