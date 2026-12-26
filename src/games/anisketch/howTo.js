import { DEFAULT_PREFS } from './prefs';
import { DRAWER_PER_GUESSER, GUESS_MAX, MIN_PLAYERS } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'Draw a character from your list. Everyone else races to name them.',
  players: `${MIN_PLAYERS}+ players`,
  sections: [
    {
      title: 'A turn',
      items: [
        `Pick one of ${DEFAULT_PREFS.choices} characters in secret.`,
        `You have ${DEFAULT_PREFS.drawSeconds} seconds to draw them. No letters or words.`,
        'Online, everyone else types guesses. On one device they shout, and you tap who got it.',
        'A first name is usually enough.',
      ],
    },
    {
      title: 'Scoring',
      items: [
        `A right guess scores up to ${GUESS_MAX}. Faster is worth more.`,
        `You score ${DRAWER_PER_GUESSER} for each player who names your drawing.`,
        'Everyone draws the same number of times. Highest total wins.',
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
