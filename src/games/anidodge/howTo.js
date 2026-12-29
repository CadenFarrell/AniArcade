import { DEFAULT_PREFS } from './prefs';
import { MIN_PLAYERS } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'Give an answer that fits the prompt, but not the same one as the judge.',
  players: `${MIN_PLAYERS}+ players: one judge, everyone else dodges`,
  sections: [
    {
      title: 'A round',
      items: [
        'One player is the judge for the whole game.',
        'A prompt comes up, like “Comedy anime set at a school”.',
        `Everyone types one answer in secret, in ${DEFAULT_PREFS.seconds} seconds. Then all are shown.`,
        'Each prompt is narrower than the last.',
      ],
    },
    {
      title: 'Losing a life',
      items: [
        `You start with ${DEFAULT_PREFS.lives} lives. You lose one if your answer matches the judge’s.`,
        'Also for one that doesn’t fit, is blank, or repeats.',
        'If a round would knock everyone out, it doesn’t count.',
        'The last dodger with a life wins.',
      ],
    },
    {
      title: 'Checking',
      items: [
        'The game checks answers. The table decides the rest.',
        'Marked wrong by mistake? Press Challenge.',
      ],
    },
    {
      title: 'Settings',
      items: [
        'Choose shows: turn off shows you don’t want.',
        'Prompts: the judge can also pick or write them.',
        'Take turns judging: play for points, not lives.',
      ],
    },
  ],
};
