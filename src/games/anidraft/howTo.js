import { DEFAULT_PREFS } from './prefs';
import { MAX_PLAYERS, MIN_PLAYERS, ROLES_PER_ROUND } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'Draft a character for each role, then win the table’s votes.',
  players: `${MIN_PLAYERS}–${MAX_PLAYERS} players`,
  sections: [
    {
      title: 'The draft',
      items: [
        `Each round has ${ROLES_PER_ROUND} roles, like Captain or Final Boss.`,
        'Take turns picking from one board. The order reverses each time round.',
        'Put each pick in one of your empty roles.',
      ],
    },
    {
      title: 'The vote',
      items: [
        'Everyone votes for the best pick in each role. You can’t vote for yourself.',
        'The top pick scores 1 point. If it’s a tie, they all score.',
        `Most points after ${DEFAULT_PREFS.rounds} rounds wins. Total votes break a tie.`,
      ],
    },
    {
      title: 'Settings',
      items: [
        'Best build: take one thing from each character, then vote once on the whole build.',
        'Random characters: you’re dealt one at a time and choose where they go.',
        'Choose shows: turn off shows you don’t want.',
        'Your own roles: write some to use.',
        'Pick clock (online): the game picks if you’re too slow.',
      ],
    },
  ],
};
