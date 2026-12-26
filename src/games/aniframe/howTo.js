import { MODES } from './modes';
import { DEFAULT_PREFS } from './prefs';
import { FINAL_MULTIPLIER, SEASON_POINTS } from './rules';
import { QUESTION_POINTS } from '../../shared/utils/deadline';
import { SKIP_LAST_EPISODES } from '../../shared/utils/stillsFormat';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// rules' and prefs' own constants, so a retuned number reaches it by itself.
// Kept short on purpose: .claude/rules/copy.md, and the cap in hub/howTo.test.js.
export const HOW_TO = {
  goal: 'Name the anime from one frame of an episode.',
  players: '1+ players',
  sections: [
    {
      title: 'A game',
      items: [
        `${DEFAULT_PREFS.roundSize} frames. Each starts close up and zooms out over ${DEFAULT_PREFS.guessSeconds} seconds.`,
        'Name the show, in English or romaji.',
      ],
    },
    {
      title: 'Ways to play',
      items: MODES.map((m) => `${m.label}: ${m.blurb}`),
    },
    {
      title: 'Scoring',
      items: [
        `A right answer is worth ${QUESTION_POINTS} point, plus up to one more for speed.`,
        'Answers said out loud get no speed bonus.',
        `The last frame is worth ×${FINAL_MULTIPLIER}.`,
        `Last one standing: you start with ${DEFAULT_PREFS.startingLives} lives.`,
      ],
    },
    {
      title: 'Settings',
      items: [
        'Frames from: any popular show, or your own lists.',
        'Choose shows: turn off shows you don’t want (with Our lists).',
        `Season: worth ${SEASON_POINTS} extra, or required.`,
        `Spoilers: any season, without its last ${SKIP_LAST_EPISODES} episodes.`,
      ],
    },
  ],
};
