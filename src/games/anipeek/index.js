import { lazyGame } from '../../shared/utils/lazyGame';

export default {
  id: 'anipeek',
  title: 'AniPeek',
  kana: 'アニピーク', // decorative only — see shared/ui/kanaText.js
  blurb: 'Three tiles of a face are showing. Bid how few more you need to name them.',
  shortBlurb: 'Name the face under the tiles',
  // The decorative slate ink: every semantic accent is spoken for (index.css).
  accent: 'slate',
  players: { min: 2 },
  available: true,
  // Loaded on demand — see shared/utils/lazyGame.js.
  Component: lazyGame(() => import('./AniPeekGame')),
  // The rules sheet, loaded on demand like the game (shared/utils/lazyGame.js).
  howTo: () => import('./howTo'),
  // The final card's award titles, for the trophy page's collection. They
  // live in rules.js's award() calls; hub/awards.test.js keeps the two equal.
  awards: {
    good: ['Eagle eye', 'Big payday', 'Leftovers', 'Clue collector', 'Vulture'],
    roasts: ['Overconfident', 'Seeing things', 'Staring contest', 'Window shopper', 'Cold feet'],
  },
};
