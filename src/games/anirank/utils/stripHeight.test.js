import { expect, it } from 'vitest';
import { STRIP_MIN, clampStrip } from './stripHeight';

it('keeps a whole card in the strip and some board above it', () => {
  expect(clampStrip(10, 800)).toBe(STRIP_MIN);
  expect(clampStrip(300, 800)).toBe(300);
  expect(clampStrip(5000, 800)).toBe(470);
  // A window too short for both still shows the card.
  expect(clampStrip(300, 380)).toBe(STRIP_MIN);
});
