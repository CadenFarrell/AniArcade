import { BOARD_VALUES } from './clues';
import { DEFAULT_PREFS, FORMATS } from './prefs';
import { BOARD, DD_FLOOR, QUIZ } from './rules';

const formatLabel = (id) => FORMATS.find((f) => f.id === id)?.label ?? id;

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'Answer trivia about anime you’ve watched. Most points wins.',
  players: '1+ players',
  sections: [
    {
      title: 'Your turn',
      items: [
        'One player answers each clue while the others watch.',
        'Right: you score its value. Wrong, passed or out of time: you lose it.',
      ],
    },
    {
      title: formatLabel(BOARD),
      items: [
        `Pick a clue worth ${BOARD_VALUES[0]} to ${BOARD_VALUES[BOARD_VALUES.length - 1]}. Harder clues are worth more.`,
        `Daily Double: a hidden clue. Bet up to your score, or ${DD_FLOOR.toLocaleString('en-US')} if you have less.`,
        'Final round: everyone bets on one last clue and answers in secret.',
      ],
    },
    {
      title: formatLabel(QUIZ),
      items: [
        `${DEFAULT_PREFS.quizLength} questions in a row, easiest first.`,
      ],
    },
    {
      title: 'Settings',
      items: [
        'Choose shows: turn off shows you don’t want.',
        'Clues can come from shared shows, anyone’s shows, or every popular show. The last needs no list.',
        'Answers: multiple choice, or type them.',
        'Categories: turn topics on or off.',
      ],
    },
  ],
};
