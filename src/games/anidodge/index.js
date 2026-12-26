import { lazyGame } from '../../shared/utils/lazyGame';

export default {
  id: 'anidodge',
  title: 'AniDodge',
  kana: 'アニドッジ', // decorative only — see shared/ui/kanaText.js
  blurb: 'Give an answer that fits the prompt, but not the same one as the judge.',
  shortBlurb: 'Dodge the judge’s answer',
  // The decorative mauve ink: every other accent is spoken for (index.css).
  accent: 'mauve',
  players: { min: 3 },
  available: true,
  // Loaded on demand — see shared/utils/lazyGame.js.
  Component: lazyGame(() => import('./AniDodgeGame')),
  // The rules sheet, loaded on demand like the game (shared/utils/lazyGame.js).
  howTo: () => import('./howTo'),
  // The final card's award titles, for the trophy page's collection. They
  // live in rules.js's award() calls; hub/awards.test.js keeps the two equal.
  awards: {
    good: ['Untouchable', 'Close shave', 'Escape artist', 'Benefit of the doubt', 'Hanging by a thread'],
    roasts: ['Read like a book', 'Great minds', 'Blank stare', 'Déjà vu', 'First to fall'],
  },
};
