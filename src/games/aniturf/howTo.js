import { DEFAULT_PREFS } from './prefs';
import { CELLS, EXTRA_GUESSES, HEAD_START, MIN_PLAYERS } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'Be the first team to find enough characters.',
  players: `${MIN_PLAYERS}+ players, in two teams`,
  sections: [
    {
      title: 'Setting up',
      items: [
        `The board has ${CELLS} characters. Some are Red’s, some are Blue’s, and the rest are nobody’s.`,
        'Each team has a clue-giver. Only the two clue-givers see whose is whose.',
        `The team that goes first needs ${DEFAULT_PREFS.toFind}. The other team needs ${DEFAULT_PREFS.toFind - HEAD_START}.`,
        `${DEFAULT_PREFS.rivals} characters are rivals. They count for whichever team finds them first.`,
      ],
    },
    {
      title: 'A turn',
      items: [
        'The clue-giver says one word, and how many characters it points to.',
        `The team can guess that many characters, plus ${EXTRA_GUESSES} more.`,
        'If it’s yours or a rival, you can keep guessing or stop.',
        'If it’s nobody’s, your turn ends.',
        'If it’s the other team’s, they get it and your turn ends.',
      ],
    },
    {
      title: 'Settings',
      items: [
        'Characters to find: fewer makes a shorter game.',
        'Rivals: set to 0 to play without them.',
        'Choose shows: turn off shows you don’t want.',
      ],
    },
  ],
};
