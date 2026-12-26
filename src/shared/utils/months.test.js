import { describe, expect, it } from 'vitest';
import { monthLabel, monthRange, shiftMonth } from './months';

const AT = new Date(2026, 11, 10, 21, 30).getTime();

describe('months', () => {
  it('is the local calendar month, end exclusive', () => {
    const { from, to } = monthRange(AT);
    expect(new Date(from)).toEqual(new Date(2026, 11, 1));
    expect(new Date(to)).toEqual(new Date(2027, 0, 1));
    expect(monthLabel(from)).toMatch(/2026/);
  });

  it('steps across a year', () => {
    expect(new Date(shiftMonth(AT, 1))).toEqual(new Date(2027, 0, 1));
    expect(new Date(shiftMonth(new Date(2026, 0, 31).getTime(), -1))).toEqual(new Date(2025, 11, 1));
  });
});
