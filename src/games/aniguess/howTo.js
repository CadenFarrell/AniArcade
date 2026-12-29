import { DEFAULT_PREFS, FIXED_SETTINGS } from './prefs';
import { DEFAULT_MATCH_ROUNDS, LAST_STANDING_TURNS, MIN_PLAYERS } from './rules';

// The game's rules sheet, opened from the top bar's "How to play" (see
// shared/components/HowToSheet.jsx). Loaded on demand like the game itself, and
// built from the same constants the rules use, so a retuned number cannot leave
// the sheet describing the old game.
const [first, second, third] = FIXED_SETTINGS.pointsPerPosition;

export const HOW_TO = {
  goal: 'You are an anime character, but you don’t know which one. Work it out in the fewest turns.',
  players: `${MIN_PLAYERS}+ players`,
  sections: [
    {
      title: 'Your turn',
      items: [
        'The others pick your character. Sharing one device? Look away.',
        'Each turn, ask one yes/no question or make one guess.',
        'A wrong guess only ends your turn. You can guess again.',
        'If nobody knows the answer, ask something else for free.',
        `Last one guessing? You get the slowest solver’s turns plus ${LAST_STANDING_TURNS}. The final one is a guess.`,
      ],
    },
    {
      title: 'Scoring',
      items: [
        `A round is one character each. Fewest turns wins it: ${first}, ${second} and ${third} points for the top three.`,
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
