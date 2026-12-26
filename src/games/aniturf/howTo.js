import { DEFAULT_PREFS } from './prefs';
import { MIN_PLAYERS, OPENING_CLUE } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'Be the first team to connect a route across the board. Red goes left to right, Blue top to bottom.',
  players: `${MIN_PLAYERS}+ players, in two teams`,
  sections: [
    {
      title: 'Setting up',
      items: [
        'Each team has a clue-giver. Only they see their team’s safe squares, called footing.',
        `Each clue-giver hides traps for the other team (${DEFAULT_PREFS.traps} to start with).`,
      ],
    },
    {
      title: 'A turn',
      items: [
        'The clue-giver says one word and a number.',
        'The team claims up to that many squares. Each must touch their route or their own edge.',
        'Footing is yours to keep. Any other square is blocked for everyone, and your turn ends.',
        'A trap blocks that square and takes back your newest claim.',
        `The first clue of the game allows only ${OPENING_CLUE} claim.`,
      ],
    },
    {
      title: 'Winning',
      items: [
        'Link your two edges first and you win.',
        'A team with no way across loses.',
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
