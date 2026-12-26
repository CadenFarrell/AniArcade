import { lazyGame } from '../../shared/utils/lazyGame';

export default {
  id: 'aniwave',
  title: 'AniWave',
  kana: 'アニウェーブ', // decorative only — see shared/ui/kanaText.js
  // Still says "no list needed", and it is still true of the mode this opens in:
  // two of the three clue modes deal cards now, but `clueMode` defaults to the
  // typed clue, so anybody can play this before importing anything — and a player
  // arriving from the other four will assume the opposite. The setup screen is
  // where the two card modes announce what they need; a hub card has one line,
  // and it should describe what happens if you press it.
  blurb: 'Give one clue to help your friends find a hidden target on a dial. No list needed.',
  shortBlurb: 'Read the clue, find the target',
  accent: 'purple', // drives the hub card's colour — see src/shared/ui/Badge.jsx tones
  players: { min: 2 },
  available: true,
  // Loaded on demand — see shared/utils/lazyGame.js.
  Component: lazyGame(() => import('./WavelengthGame')),
  // The rules sheet, loaded on demand like the game (shared/utils/lazyGame.js).
  howTo: () => import('./howTo'),
  // The final card's award titles, for the trophy page's collection. They
  // live in rules.js's award() calls; hub/awards.test.js keeps the two equal.
  awards: {
    good: ['Bullseye', 'Mind meld', 'Steady hand', 'Lone ranger', 'Crowd pleaser'],
    roasts: ['Wrong end of the dial', 'Radio static', 'Back of the pack', 'Mixed signals', 'Fence sitter'],
  },
};
