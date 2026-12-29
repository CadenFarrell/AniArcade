import { MODES } from './modes';
import { DEFAULT_CLUE_ROUNDS, DEFAULT_MATCH_ROUNDS, MIN_PLAYERS } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'Everyone has the same secret character except the fake. Find the fake.',
  players: `${MIN_PLAYERS}+ players`,
  sections: [
    {
      title: 'A round',
      items: [
        'Look at your card in private. Don’t know them? Ask for a new deal.',
        `Take turns giving a one-word clue, until everyone has given ${DEFAULT_CLUE_ROUNDS}.`,
        'Vote for the fake. Two tied votes in a row, and the fake escapes.',
      ],
    },
    {
      title: 'Ways to play',
      items: [
        ...MODES.map((m) => `${m.label}: ${m.blurb}`),
        'In Blind, a caught fake gets one guess at the character.',
      ],
    },
    {
      title: 'Scoring',
      items: [
        'You voted for the fake: +1.',
        'The fake escapes: +2 for them.',
        'A caught fake names the character: +1 for them.',
        `Most points after ${DEFAULT_MATCH_ROUNDS} rounds wins.`,
      ],
    },
    {
      title: 'Settings',
      items: [
        'Characters from: your own lists, or any popular show if someone has no list.',
        'Choose shows: turn off shows you don’t want.',
      ],
    },
  ],
};
