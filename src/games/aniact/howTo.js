import { DEFAULT_PREFS } from './prefs';
import { MIN_PLAYERS, POINT } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'Act out an anime card without talking. Your team has to name it in time.',
  players: `${MIN_PLAYERS}+ players, in two teams`,
  sections: [
    {
      title: 'A turn',
      items: [
        `Pick one of ${DEFAULT_PREFS.choices} cards in secret: a character, a show or a famous move.`,
        `You have ${DEFAULT_PREFS.actSeconds} seconds to act it out. No talking and no sounds.`,
        'Only your own team guesses. The other team keeps time and taps when they get it.',
        'Online, your team types guesses. Everyone needs to see you, so use a video call.',
      ],
    },
    {
      title: 'Scoring',
      items: [
        `Your team scores ${POINT} for each card they name in time.`,
        'Teams take turns and act equally often. Most points wins.',
      ],
    },
    {
      title: 'Settings',
      items: [
        'Sounds allowed: noises count, but words still don’t.',
        'Choose shows: turn off shows you don’t want.',
      ],
    },
  ],
};
