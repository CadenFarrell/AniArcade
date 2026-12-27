import { describe, expect, it } from 'vitest';
import { notReady } from './ready';

describe('notReady', () => {
  const key = 'reveal:1:0';
  it('holds until everyone reading is ready on this very screen', () => {
    expect(notReady(['a', 'b'], { a: key }, key)).toEqual(['b']);
    // Last screen's Ready does not count for this one.
    expect(notReady(['a', 'b'], { a: key, b: 'reveal:1:1' }, key)).toEqual(['b']);
    expect(notReady(['a', 'b'], { a: key, b: key }, key)).toEqual([]);
  });
  it('waits for nobody who has left', () => {
    expect(notReady(['a'], { a: key }, key)).toEqual([]);
    expect(notReady(['a', 'b'], undefined, key)).toEqual(['a', 'b']);
  });
});
