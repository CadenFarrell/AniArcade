import { DEFAULT_PREFS, OFFERS } from './prefs';
import { MAX_BID, MIN_PLAYERS } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'Bid how many answers you can name, then name them before time runs out.',
  players: `${MIN_PLAYERS}+ players (2+ online)`,
  sections: [
    {
      title: 'A round',
      items: [
        `The first bidder picks one of ${OFFERS} categories, like “characters from Naruto”.`,
        `Take turns bidding higher, up to ${MAX_BID}, or drop out.`,
        `The top bidder has ${DEFAULT_PREFS.seconds} seconds to type that many answers.`,
      ],
    },
    {
      title: 'Checking',
      items: [
        'The game checks each answer. The table decides on any it doesn’t know.',
        'Marked wrong by mistake? Press Challenge and the table decides.',
      ],
    },
    {
      title: 'Scoring',
      items: [
        'Name them all: you score your bid.',
        'Fall short: everyone else scores half your bid, rounded up.',
        `Everyone opens the bidding ${DEFAULT_PREFS.laps === 1 ? 'once' : `${DEFAULT_PREFS.laps} times`}. Then the highest total wins.`,
      ],
    },
    {
      title: 'Settings',
      items: [
        'Categories: pick any, or let the game choose.',
        'Choose shows: turn off shows you don’t want.',
      ],
    },
  ],
};
