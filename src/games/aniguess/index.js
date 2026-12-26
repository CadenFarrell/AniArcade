import { lazyGame } from '../../shared/utils/lazyGame';

export default {
  id: 'aniguess',
  title: 'AniGuess',
  kana: 'アニゲス', // decorative only — see shared/ui/kanaText.js
  blurb: 'You’re a secret anime character. Ask yes/no questions to work out who.',
  shortBlurb: 'Ask yes/no to find who you are',
  accent: 'pink', // drives the hub card's colour — see src/shared/ui/Badge.jsx tones
  players: { min: 2 },
  available: true,
  // Loaded on demand — see shared/utils/lazyGame.js.
  Component: lazyGame(() => import('./AniGuessGame')),
  // The rules sheet, loaded on demand like the game (shared/utils/lazyGame.js).
  howTo: () => import('./howTo'),
  // The final card's award titles, for the trophy page's collection. They
  // live in rules.js's award() calls; hub/awards.test.js keeps the two equal.
  awards: {
    good: ['Sharpest', 'Lucky shot', 'Cold read', 'Sole survivor', 'Clean slate'],
    roasts: ['Slow burner', 'Mistaken identity', 'The interrogator', 'Identity crisis', 'Rage quit'],
  },
};
