import { lazyGame } from '../../shared/utils/lazyGame';

export default {
  id: 'aniframe',
  title: 'AniFrame',
  kana: 'アニフレーム', // decorative only — see shared/ui/kanaText.js
  blurb: 'One frame from a random episode, zooming out. Name the anime before the whole shot shows.',
  // The decorative rust ink: every other accent is spoken for (index.css).
  accent: 'rust',
  available: true,
  // Loaded on demand — see shared/utils/lazyGame.js.
  Component: lazyGame(() => import('./AniFrameGame')),
  // The rules sheet, loaded on demand like the game.
  howTo: () => import('./howTo'),
  // The final card's award titles, for the trophy page's collection. They
  // live in rules.js's award() calls; hub/awards.test.js keeps the two equal.
  awards: {
    good: ['Pixel peeper', 'Freeze frame', 'Lone witness', 'Binge watcher', 'Final cut'],
    roasts: ['Needed the full picture', 'Wrong channel', 'Watched it, apparently', 'Cut from the show', 'Blank screen'],
  },
};
