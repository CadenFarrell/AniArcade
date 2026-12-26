import { BOARD_SIZE, DEFAULT_MATCH_ROUNDS } from './rules';
import { GUESSER_POINTS, SUBJECT_POINTS } from './copy';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' own constants. The pair count is derived the way scoreBoard counts
// it — every pair of cards, not the neighbouring ones — so it moves with
// BOARD_SIZE.
const PAIRS = (BOARD_SIZE * (BOARD_SIZE - 1)) / 2;

export const HOW_TO = {
  goal: `Put ${BOARD_SIZE} cards in order from top to bottom, as close to the answer key as you can.`,
  players: '1+ players',
  sections: [
    {
      title: 'A round',
      items: [
        `Everyone gets the same ${BOARD_SIZE} shows or characters, and a question to rank them on: release date, popularity, best to worst and more.`,
        'Slot 1 is the top: the most of whatever the question measures.',
        'Dealt blind, the cards arrive one at a time and a placed card cannot move. Dealt open, you see all of them, arrange them, then lock in.',
        'On one device, each player places their whole board and then passes it on, or set it to pass after every card.',
      ],
    },
    {
      title: 'The answer key',
      items: [
        'Real facts: checked against the real numbers.',
        'Guess a friend’s taste: one player, the subject, ranks honestly, and everyone else guesses their order. The subject changes every round.',
      ],
    },
    {
      title: 'Scoring',
      items: [
        `Every pair of cards counts: ${PAIRS} pairs on ${BOARD_SIZE} cards, a point for each pair in the right order. Cards with the same value are right either way round.`,
        'On the reveal, every line that crosses another is a pair you had the wrong way round.',
        `On a taste round, everyone guessing scores ${GUESSER_POINTS} A tie for closest pays everyone in it.`,
        `The subject scores ${SUBJECT_POINTS} So it pays to rank the way your friends expect.`,
        `A match is ${DEFAULT_MATCH_ROUNDS} rounds by default, then the final scores. Set the rounds to Endless to keep dealing new tens.`,
      ],
    },
    {
      title: 'Tier lists',
      items: [
        'Pick Tier list or Full ranking under “What are we doing?” to rank your whole list instead. There is no score; online, you compare lists with each other.',
      ],
    },
    {
      title: 'Settings worth knowing',
      items: [
        'Whose shows (real facts only): Our lists, or Any popular show, which is well-known shows and their main characters, watched or not, so nobody needs a list.',
        'Choose shows: untick a show and nothing from it is in the deck (tier lists still use the whole list). Every show starts ticked, and the game remembers your picks.',
      ],
    },
  ],
};
