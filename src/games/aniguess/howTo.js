import { DEFAULT_PREFS } from './prefs';
import { DEFAULT_MATCH_ROUNDS, LAST_STANDING_TURNS, MIN_PLAYERS } from './rules';

// The game's rules sheet, opened from the top bar's "How to play" (see
// shared/components/HowToSheet.jsx). Loaded on demand like the game itself, and
// built from the same constants the rules use, so a retuned number cannot leave
// the sheet describing the old game.
const [first, second, third] = DEFAULT_PREFS.pointsPerPosition;

export const HOW_TO = {
  goal: 'You are an anime character, but you don’t know which one. Work it out in the fewest turns.',
  players: `${MIN_PLAYERS}+ players`,
  sections: [
    {
      title: 'Your turn',
      items: [
        'Look away while the others pick your character.',
        'Each turn, ask one yes/no question or make one guess.',
        'A wrong guess only ends your turn. You can guess again.',
        'If nobody knows the answer, ask something else for free.',
        `When you are the last one guessing, you get the slowest solver’s turns plus ${LAST_STANDING_TURNS}. The last one must be a guess.`,
      ],
    },
    {
      title: 'Scoring',
      items: [
        `Fewest turns wins the round: ${first}, ${second} and ${third} points for the top three.`,
        `Most points after ${DEFAULT_MATCH_ROUNDS} rounds wins.`,
      ],
    },
    {
      title: 'Settings',
      items: [
        'Characters from: your own lists, or any popular show if someone has no list.',
        'Choose shows: turn off shows you don’t want.',
        'Talk it out: ask out loud, no typing.',
      ],
    },
  ],
};
