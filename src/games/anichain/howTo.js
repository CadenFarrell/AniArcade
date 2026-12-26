import { DEFAULT_PREFS } from './prefs';
import { MIN_PLAYERS, valueAt } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'Two clue-givers build one sentence, a word each, until someone names the secret character.',
  players: `${MIN_PLAYERS.pair}+ players (${MIN_PLAYERS.rivals}+ for rival givers, ${MIN_PLAYERS.teams}+ for team pairs)`,
  sections: [
    {
      title: 'A turn',
      items: [
        'Only the two clue-givers see the character. They can’t plan together.',
        'They add one word each in turn.',
        'Names from the show, and its title, are banned.',
        'After each word, everyone else gets one guess.',
        `The turn ends after ${DEFAULT_PREFS.cap} words.`,
      ],
    },
    {
      title: 'Scoring',
      items: [
        `A right guess scores ${valueAt(DEFAULT_PREFS.cap, 1)} after the first word, and one less for each word after.`,
        'Each giver scores half of that, rounded up.',
        'In team games, the team scores it instead.',
      ],
    },
    {
      title: 'Ways to play',
      items: [
        'One pair: everyone else guesses.',
        'Rival givers: one giver from each team. After your word, only your team guesses.',
        'Team pairs: the teams take turns, each with its own two givers.',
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
