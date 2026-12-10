import { MODES } from './modes';
import { DEFAULT_PREFS, LOCAL_RACE_STYLES, POOLS } from './prefs';
import { FINAL_MULTIPLIER, ZOOM_STEPS } from './rules';
import { QUESTION_POINTS } from '../../shared/utils/deadline';
import { SKIP_LAST_EPISODES } from '../../shared/utils/stillsFormat';

// The game's rules sheet (shared/components/HowToSheet.jsx), built from the
// game's own constants so a retuned number reaches it by itself.
const pools = POOLS.map((p) => `${p.label}: ${p.blurb}`);
const shout = LOCAL_RACE_STYLES.find((s) => s.id === 'shout');

export const HOW_TO = {
  goal: 'Name the anime from a single frame of one of its episodes.',
  players: '1+ players',
  sections: [
    {
      title: 'A round',
      items: [
        `A frame from a random episode appears: ${DEFAULT_PREFS.roundSize} frames a game by default.`,
        `It starts as a tight crop and zooms out in ${ZOOM_STEPS.length} steps until the whole shot shows, over the guess time (${DEFAULT_PREFS.guessSeconds} seconds by default).`,
        'Name the show: typed, or said out loud in the one-device styles below.',
        'Any season of the right show counts, in English or romaji. Part of a title counts too, if it names only that show.',
      ],
    },
    {
      title: 'Modes',
      items: MODES.map((m) => `${m.label}: ${m.blurb}`),
    },
    {
      title: 'Scoring',
      items: [
        `A right answer is worth ${QUESTION_POINTS} point, plus up to one more for speed — so naming it from the tight crop pays most. Said-out-loud answers score the flat point.`,
        `The last frame of a game is worth ${FINAL_MULTIPLIER === 2 ? 'double' : `×${FINAL_MULTIPLIER}`}.`,
        `In Last one standing everyone starts with ${DEFAULT_PREFS.startingLives} lives, and saying nothing costs a life too. The last player in wins; players who go out on the same frame are split by points.`,
        'Otherwise the highest total wins.',
      ],
    },
    {
      title: 'Settings worth knowing',
      items: [
        ...pools,
        `Spoilers: frames come from a show's first season and never its last ${SKIP_LAST_EPISODES} episodes, unless you turn on Later seasons too.`,
        'Choose shows: with Our lists, untick a show and none of its frames come up. Every show starts ticked, and the game remembers your picks.',
        'Shared shows only, popularity and years narrow which shows the frames come from.',
        'Pass the device: each player gets the frame from its tightest crop, in private.',
        `${shout?.label}: ${shout?.blurb}`,
        'Online, the host can reveal a frame early and starts the next game.',
      ],
    },
  ],
};
