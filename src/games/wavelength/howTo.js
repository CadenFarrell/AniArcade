import { CLUE_MODE_HELP } from './help';
import { DEFAULT_PREFS } from './prefs';
import { BANDS, CLUE_MODES, MIN_PLAYERS, TEAM_GOAL } from './rules';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'Use the psychic’s clue to set your dial close to the hidden target.',
  players: `${MIN_PLAYERS}+ players`,
  sections: [
    {
      title: 'A round',
      items: [
        'One player is the psychic. Only they see where the target is.',
        'They give a clue that points to it.',
        'Everyone else sets a dial. Then the target is shown.',
        `Everyone is the psychic ${DEFAULT_PREFS.laps === 1 ? 'once' : `${DEFAULT_PREFS.laps} times`}.`,
      ],
    },
    {
      title: 'Clues',
      items: CLUE_MODES.map((m) => `${CLUE_MODE_HELP[m].label}: ${CLUE_MODE_HELP[m].short}`),
    },
    {
      title: 'Scoring',
      items: [
        ...BANDS.map((b) => `Within ${b.within} of the target: ${b.points} points.`),
        'The psychic scores the average of everyone else’s points.',
      ],
    },
    {
      title: 'Two players',
      items: [
        'You play as a team.',
        `Average ${BANDS[0].points * TEAM_GOAL} points a round to win together.`,
      ],
    },
    {
      title: 'Settings',
      items: [
        'Choose shows: turn off shows you don’t want as cards.',
      ],
    },
  ],
};
