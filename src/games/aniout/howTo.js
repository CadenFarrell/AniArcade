import { CLUES } from './connections';
import { DEFAULT_PREFS } from './prefs';
import { GROUP_SIZE } from './groups';
import { GROUP_POINTS, MIN_PLAYERS, PICK_POINTS, REASON_POINTS } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: `${DEFAULT_PREFS.cards} characters. All but one share something. Find the odd one out.`,
  players: `${MIN_PLAYERS}+ players (2+ online)`,
  sections: [
    {
      title: 'A round',
      items: [
        'Pick the one who doesn’t belong. Then pick what the others share.',
        `It could be the ${CLUES}. Short lists add genre and tag.`,
        'Looks don’t count, so ignore hair, clothes and gender.',
        'Picks stay secret until everyone is done.',
      ],
    },
    {
      title: 'Scoring',
      items: [
        `Right pick: ${PICK_POINTS} points. Right reason too: +${REASON_POINTS}.`,
        `Most points after ${DEFAULT_PREFS.rounds} rounds wins.`,
      ],
    },
    {
      title: 'Groups of four',
      items: [
        `Another way to play. Sort ${GROUP_SIZE * GROUP_SIZE} characters into groups that share something.`,
        `${GROUP_POINTS} points a group, and +${REASON_POINTS} for its reason.`,
      ],
    },
    {
      title: 'Settings',
      items: [
        'Type it: type the reason instead of picking it.',
        'Your boards: build your own. You sit out the ones you made.',
        'Choose shows: turn off shows you don’t want.',
      ],
    },
  ],
};
