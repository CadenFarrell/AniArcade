import { lazyGame } from '../../shared/utils/lazyGame';

export default {
  id: 'aniact',
  title: 'AniAct',
  kana: 'アニアクト', // decorative only — see shared/ui/kanaText.js
  blurb: 'Two teams play charades. Act out a character, show or move before time runs out.',
  shortBlurb: 'Team charades, anime style',
  // The decorative pine: every other accent is spoken for (index.css).
  accent: 'pine',
  players: { min: 4 },
  available: true,
  // Loaded on demand — see shared/utils/lazyGame.js.
  Component: lazyGame(() => import('./AniActGame')),
  // The rules sheet, loaded on demand like the game (shared/utils/lazyGame.js).
  howTo: () => import('./howTo'),
  // The final card's award titles, for the trophy page's collection. They
  // live in rules.js's award() calls; hub/awards.test.js keeps the two equal.
  awards: {
    good: ['Oscar bait', 'Say no more', 'Front row', 'Stunt double', 'Curtain call'],
    roasts: ['Wooden', 'Stage fright', 'Wrong theatre', 'Lost in translation', 'Heckler'],
  },
};
