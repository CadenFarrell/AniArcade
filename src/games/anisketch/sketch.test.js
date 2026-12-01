import { describe, expect, it } from 'vitest';
import {
  CHUNK_POINTS, ERASER, INKS, MAX_STROKES, PAPER, VIEW, decodePoints, encodePoints, inkOf, keepPoint, parseStrokes,
  outlineFor, roomForStroke, strokeKey, toView, widthOf,
} from './sketch';

describe('the drawing space', () => {
  it('maps a pointer inside the box to VIEW, clamped to its edges', () => {
    const rect = { left: 10, top: 20, width: 200, height: 150 };
    expect(toView(110, 95, rect)).toEqual([500, 375]);
    expect(toView(-50, 999, rect)).toEqual([0, VIEW.h]);
  });

  it('drops a point too close to the last one', () => {
    expect(keepPoint([], [1, 1])).toBe(true);
    expect(keepPoint([100, 100], [102, 101])).toBe(false);
    expect(keepPoint([100, 100], [104, 100])).toBe(true);
  });

  it('paints the eraser in the paper colour, twice as wide', () => {
    expect(inkOf(0)).toBe(INKS[0].value);
    expect(inkOf(ERASER)).toBe(PAPER);
    expect(widthOf(ERASER, 1)).toBe(2 * widthOf(0, 1));
  });
});

describe('the stroke format', () => {
  it('round-trips points through a chunk string, dropping a torn tail', () => {
    expect(decodePoints(encodePoints([1, 2, 3, 4]))).toEqual([1, 2, 3, 4]);
    expect(decodePoints('1,2,3')).toEqual([1, 2]);
    expect(decodePoints('1,2,x,4')).toEqual([1, 2]);
    expect(decodePoints(null)).toEqual([]);
  });

  it('keeps a full chunk inside the rules’ 1200 characters', () => {
    const worst = Array.from({ length: CHUNK_POINTS * 2 }, () => 1000);
    expect(encodePoints(worst).length).toBeLessThanOrEqual(1200);
  });

  it('reads strokes in order from what RTDB returns, chunks as an array or an object', () => {
    const raw = {
      s10: { c: 2, w: 0, p: { 0: '5,5' } },
      s2: { c: 1, w: 2, p: ['1,2,3,4', '5,6'] },
      junk: { c: 1 },
      s3: { c: 0, w: 1 },
    };
    expect(parseStrokes(raw)).toEqual([
      { i: 2, c: 1, w: 2, pts: [1, 2, 3, 4, 5, 6] },
      { i: 3, c: 0, w: 1, pts: [] },
      { i: 10, c: 2, w: 0, pts: [5, 5] },
    ]);
    expect(strokeKey(7)).toBe('s7');
  });

  it('draws a single point as a closed dot, and nothing for no points', () => {
    expect(outlineFor([5, 6], 0, 1)).toMatch(/^M.*Z$/);
    expect(outlineFor([], 0, 1)).toBe('');
  });

  // Every device draws a guesser's view from the same numbers, so the brush
  // must be a pure function of them: no randomness, no clock.
  it('draws the same outline from the same points every time', () => {
    const pts = [10, 10, 40, 12, 90, 30, 160, 70, 240, 90];
    expect(outlineFor(pts, 3, 2)).toBe(outlineFor([...pts], 3, 2));
  });

  // Half the outline's height on a horizontal line is the brush's radius there.
  const halfWidths = (d) => {
    const nums = d.match(/-?\d+(\.\d+)?/g).map(Number);
    const ys = [];
    for (let i = 0; i + 1 < nums.length; i += 2) if (nums[i] > 150 && nums[i] < 250) ys.push(Math.abs(nums[i + 1] - 300));
    return ys;
  };
  const line = (step) => Array.from({ length: Math.floor(400 / step) + 1 }, (_, k) => [k * step, 300]).flat();

  it('swells a slow pen and thins a fast one, but never the eraser', () => {
    const slow = Math.max(...halfWidths(outlineFor(line(4), 0, 1)));
    const fast = Math.max(...halfWidths(outlineFor(line(30), 0, 1)));
    expect(slow).toBeGreaterThan(fast * 1.3);
    const rub = (step) => Math.max(...halfWidths(outlineFor(line(step), ERASER, 1)));
    expect(rub(4)).toBeCloseTo(rub(30), 0);
    expect(rub(4)).toBeCloseTo(widthOf(ERASER, 1) / 2, 0);
  });

  it('stops taking strokes at the cap', () => {
    const strokes = Array.from({ length: MAX_STROKES }, () => ({ pts: [1, 1] }));
    expect(roomForStroke(strokes)).toBe(false);
    expect(roomForStroke(strokes.slice(1))).toBe(true);
  });
});
