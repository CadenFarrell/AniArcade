import { lazyGame } from '../../shared/utils/lazyGame';

export default {
  id: 'anirank',
  title: 'AniRank',
  kana: 'アニランク', // decorative only — see shared/ui/kanaText.js
  // Deliberately does not promise "one at a time": that is true of the fact
  // modes and of any round the host sets to blind, but the opinion modes now
  // deal all ten at once by default.
  blurb: 'Put ten cards in order, by facts or by how a friend would rank them.',
  shortBlurb: 'Rank ten cards on one board',
  accent: 'amber', // drives the hub card's colour — see src/shared/ui/Badge.jsx tones
  players: { min: 1 },
  available: true,
  // Loaded on demand — see shared/utils/lazyGame.js.
  Component: lazyGame(() => import('./AniRankGame')),
  // The rules sheet, loaded on demand like the game (shared/utils/lazyGame.js).
  howTo: () => import('./howTo'),
  // The final card's award titles, for the trophy page's collection. They
  // live in rules.js's award() calls; hub/awards.test.js keeps the two equal.
  awards: {
    good: ['Perfect board', 'Telepath', 'Open book', 'Pinpoint', 'Glow-up'],
    roasts: ['Enigma', 'Upside down', 'Way off', 'Total stranger', 'Freefall'],
  },
};
