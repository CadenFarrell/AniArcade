import { lazyGame } from '../../shared/utils/lazyGame';

export default {
  id: 'aniquiz',
  title: 'AniQuiz',
  kana: 'アニクイズ', // decorative only — see shared/ui/kanaText.js
  // Describes the default — a board, clues from the shows you share. The whole-
  // pack pool means a table can play with no lists at all, but that is a
  // setting, and a hub card has one line.
  blurb: 'Trivia about the shows you’ve watched, with a board, bets and a Daily Double.',
  shortBlurb: 'Anime trivia from your shows',
  accent: 'red', // drives the hub card's colour — see src/shared/ui/Badge.jsx tones
  players: { min: 1 },
  available: true,
  // Loaded on demand — see shared/utils/lazyGame.js.
  Component: lazyGame(() => import('./AniQuizGame')),
  // The rules sheet, loaded on demand like the game (shared/utils/lazyGame.js).
  howTo: () => import('./howTo'),
  // The final card's award titles, for the trophy page's collection. They
  // live in rules.js's award() calls; hub/awards.test.js keeps the two equal.
  awards: {
    good: ['All in', 'Comeback kid', 'Jackpot', 'Hot hand', 'Big game hunter'],
    roasts: ['Bold strategy', 'Brain freeze', 'Missed the gimme', 'Rock bottom', 'Cat got your tongue'],
  },
};
