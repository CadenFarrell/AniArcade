import { lazyGame } from '../../shared/utils/lazyGame';

export default {
  id: 'aniname',
  title: 'AniName',
  kana: 'アニネーム', // decorative only — see shared/ui/kanaText.js
  blurb: 'Bid how many you can name, then name them before time runs out.',
  shortBlurb: 'Bid how many you can name',
  // The decorative umber ink: every other accent is spoken for (index.css).
  accent: 'umber',
  players: { min: 1 },
  available: true,
  // Loaded on demand — see shared/utils/lazyGame.js.
  Component: lazyGame(() => import('./AniNameGame')),
  // The rules sheet, loaded on demand like the game (shared/utils/lazyGame.js).
  howTo: () => import('./howTo'),
  // The final card's award titles, for the trophy page's collection. They
  // live in rules.js's award() calls; hub/awards.test.js keeps the two equal.
  awards: {
    good: ['Big talker', 'Flawless', 'Objection!', 'True to their word', 'Freeloader'],
    roasts: ['Overreach', 'Not even close', 'Broken record', 'Chicken', 'Wallflower'],
  },
};
