import { BOARD_SIZE, DEFAULT_MATCH_ROUNDS } from './rules';
import { GUESSER_POINTS, SUBJECT_POINTS } from './copy';

// Every pair of cards, the way scoreBoard counts them, not the neighbouring ones.
const PAIRS = (BOARD_SIZE * (BOARD_SIZE - 1)) / 2;

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: `Put ${BOARD_SIZE} cards in order, from top to bottom.`,
  players: '1+ players',
  sections: [
    {
      title: 'A round',
      items: [
        'Everyone ranks the same cards, like by release date or best to worst.',
        'Slot 1 is the most of whatever you are ranking.',
        'Blind: cards come one at a time and can’t be moved. Open: you see them all first.',
      ],
    },
    {
      title: 'The right order',
      items: [
        'Real facts: the real numbers decide.',
        'Guess a friend’s taste: one player ranks honestly, and the rest guess their order.',
      ],
    },
    {
      title: 'Scoring',
      items: [
        `A point for each pair in the right order, out of ${PAIRS}.`,
        `Taste rounds: guessers score ${GUESSER_POINTS}`,
        `The player being guessed scores ${SUBJECT_POINTS}`,
        `The highest total after ${DEFAULT_MATCH_ROUNDS} rounds wins.`,
      ],
    },
    {
      title: 'Settings',
      items: [
        'This or that, Tier list, Full ranking: rank your own list, without points.',
        'Choose shows: turn off shows you don’t want.',
      ],
    },
  ],
};
