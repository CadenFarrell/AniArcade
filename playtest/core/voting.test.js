import { describe, expect, it } from 'vitest';
import anitag from '../strategies/anitag.js';
import aniguess from '../strategies/aniguess.js';
import { makeRng } from './rng.js';

// Three bots once swapped votes for seven minutes: having voted, each fell back
// to pressing whatever looked like a way forward, and a category called "Has a
// story the anime never finished" did.
const button = (name) => ({ role: 'button', name, disabled: false });
const board = (heading) => ({
  screen: heading,
  signature: heading,
  text: `${heading} Your pick You approved. Tap to undo. spirit`,
  controls: [
    button('You approved. Tap to undo. spirit'),
    button('Approve this pick Has a story the anime never finished'),
  ],
});

describe('a bot that has voted', () => {
  it.each([
    ['AniTag', anitag, 'Pick a category for Ren'],
    ['AniGuess', aniguess, 'Pick a character for Ren'],
  ])('waits for the others in %s', (_, strategy, heading) => {
    const ctx = { rng: makeRng(1), memory: {}, table: { known: {} }, scenario: { names: ['Caden', 'Ren'], prefs: {} }, seat: { name: 'Caden' } };
    const action = strategy.act(board(heading), ctx);
    expect(action?.wait).toBeGreaterThan(0);
  });
});
