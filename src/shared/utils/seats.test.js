import { describe, expect, it } from 'vitest';
import { seatFor, tidySeats } from './seats';

const [ann, ben, cy] = ['ann', 'ben', 'cy'].map((id) => ({ id }));
// eslint-disable-next-line no-sparse-arrays
const holed = [ann, , cy];

describe('seatFor', () => {
  it('gives the first player the first slot', () => {
    for (const none of [null, undefined, []]) expect(seatFor(none, 'ann')).toEqual({ slot: 0, seated: false });
  });
  it('adds a newcomer at the end, past any gap', () => {
    expect(seatFor([ann, ben], 'cy')).toEqual({ slot: 2, seated: false });
    expect(seatFor(holed, 'ben')).toEqual({ slot: 3, seated: false });
    expect(seatFor([ann, null, cy], 'ben')).toEqual({ slot: 3, seated: false });
    expect(seatFor({ 0: ann, 7: cy }, 'ben')).toEqual({ slot: 8, seated: false });
  });
  it('finds somebody already seated in their own slot, not their place in line', () => {
    expect(seatFor(holed, 'cy')).toEqual({ slot: 2, seated: true });
    expect(seatFor({ 0: ann, 7: cy }, 'cy')).toEqual({ slot: 7, seated: true });
  });
});

describe('tidySeats', () => {
  it('hands a whole list back untouched', () => {
    const list = [ann, ben];
    expect(tidySeats(list)).toBe(list);
  });
  it('closes gaps in every shape the database returns', () => {
    for (const raw of [holed, [ann, null, cy], { 0: ann, 7: cy }, { 10: cy, 9: ann }]) {
      expect(tidySeats(raw)).toEqual([ann, cy]);
    }
    expect(tidySeats(null)).toEqual([]);
  });
});
