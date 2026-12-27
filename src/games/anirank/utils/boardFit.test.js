import { describe, expect, it } from 'vitest';
import { CARD_GAP, CARD_MIN, STRIP, cardWidth, clampStrip, fitCard } from './boardFit';
import { CARD_HEIGHT } from './tierDrop';

const empty = [0, 0, 0, 0, 0];

describe('fitCard', () => {
  it('keeps cards full size while there is room', () => {
    expect(fitCard({ room: 600, width: 800, counts: empty })).toBe(CARD_HEIGHT);
  });

  it('shrinks them so five rows fit a laptop, exactly', () => {
    const height = fitCard({ room: 430, width: 800, counts: empty });
    expect(height).toBe(86);
    expect(height * 5).toBeLessThanOrEqual(430);
  });

  it('pays for a row that needs a second line', () => {
    const one = fitCard({ room: 520, width: 800, counts: [7, 0, 0, 0, 0] });
    const two = fitCard({ room: 520, width: 800, counts: [12, 0, 0, 0, 0] });
    expect(two).toBeLessThan(one);
    expect(two).toBeGreaterThan(CARD_MIN);
  });

  it('counts the line a phone shows in the strip', () => {
    expect(fitCard({ room: 480, width: 250, counts: empty, spare: 1 })).toBe(80);
  });

  it('stops where a name still reads, and lets the board scroll', () => {
    expect(fitCard({ room: 300, width: 800, counts: [90, 90, 90, 90, 90] })).toBe(CARD_MIN);
  });
});

it('starts the strip wide enough for three full-size cards and a scrollbar', () => {
  expect(STRIP.width.start - 41 - 17).toBeGreaterThanOrEqual(3 * cardWidth(CARD_HEIGHT) + 2 * CARD_GAP);
});

it('keeps the strip big enough to use, and some board beside it', () => {
  expect(clampStrip('height', 10, 800)).toBe(STRIP.height.min);
  expect(clampStrip('height', 5000, 800)).toBe(470);
  expect(clampStrip('width', 5000, 1280)).toBe(680);
  expect(clampStrip('width', 5000, 700)).toBe(STRIP.width.min);
});
