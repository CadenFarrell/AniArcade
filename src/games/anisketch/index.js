import { lazyGame } from '../../shared/utils/lazyGame';

export default {
  id: 'anisketch',
  title: 'AniSketch',
  kana: 'アニスケッチ', // decorative only — see shared/ui/kanaText.js
  blurb: 'Draw a character while everyone races to name them.',
  shortBlurb: 'Draw a character, beat the clock',
  // The decorative cyan: every other accent is spoken for (index.css).
  accent: 'cyan',
  players: { min: 2 },
  available: true,
  // Loaded on demand — see shared/utils/lazyGame.js.
  Component: lazyGame(() => import('./AniSketchGame')),
  // The rules sheet, loaded on demand like the game (shared/utils/lazyGame.js).
  howTo: () => import('./howTo'),
  // The final card's award titles, for the trophy page's collection. They
  // live in rules.js's award() calls; hub/awards.test.js keeps the two equal.
  awards: {
    good: ['Snap judgement', 'Speed painter', 'Masterpiece', 'Art critic', 'Eye for detail'],
    roasts: ['Abstract art', 'Blank canvas', 'Squint harder', 'Photo finish', 'Spray and pray'],
  },
};
