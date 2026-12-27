import { lazyGame } from '../../shared/utils/lazyGame';

export default {
  id: 'aniturf',
  title: 'AniTurf',
  kana: 'アニターフ', // decorative only — see shared/ui/kanaText.js
  blurb: 'Two teams race to find their own characters on one board, using one-word clues.',
  shortBlurb: 'Two teams, one-word clues',
  accent: 'plum', // drives the hub card's colour — see src/shared/ui/Badge.jsx tones
  players: { min: 4 },
  available: true,
  // Loaded on demand — see shared/utils/lazyGame.js.
  Component: lazyGame(() => import('./AniTurfGame')),
  // The rules sheet, loaded on demand like the game (shared/utils/lazyGame.js).
  howTo: () => import('./howTo'),
  // The final card's award titles, for the trophy page's collection. They
  // live in rules.js's award() calls; hub/awards.test.js keeps the two equal.
  awards: {
    good: ['Finishing move', 'Best clue', 'Bonus round', 'Unstoppable', 'Speedrun'],
    roasts: ['Overpromised', 'Double agent', 'Wild goose chase', 'Played it safe', 'So close'],
  },
};
