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
        'A prompt comes up, like “Action anime from the 2010s”.',
        `Everyone types one answer in secret, in ${DEFAULT_PREFS.seconds} seconds. Then they are all shown.`,
        'The next prompt is narrower, so it gets harder.',
      ],
    },
    {
      title: 'Losing a life',
      items: [
        `You start with ${DEFAULT_PREFS.lives} lives. You lose one if your answer matches the judge’s.`,
        'You also lose one if it doesn’t fit, is blank, or repeats.',
        'If a round would knock everyone out, it doesn’t count.',
        'The last dodger with a life wins.',
      ],
    },
    {
      title: 'Checking',
      items: [
        'The game checks each answer. The table decides on any it doesn’t know.',
        'Marked wrong by mistake? Press Challenge.',
      ],
    },
    {
      title: 'Settings',
      items: [
        'Choose shows: turn off shows you don’t want.',
        'Prompts: the judge can also pick or write them.',
      ],
    },
  ],
};
