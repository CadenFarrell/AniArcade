import { describe, expect, it } from 'vitest';
import { TRAY, cardAt, entryIndex, rowAt } from './tierDrop';

const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });
const at = (x, y) => ({ x, y });

const rows = [{ id: 'r0', rect: box(0, 200, 800, 100) }, { id: 'r1', rect: box(0, 310, 800, 210) }];
// Seven to a line, and two on the second.
const cards = Array.from({ length: 9 }, (_, i) => ({ id: `c${i}`, rect: box((i % 7) * 100, 310 + Math.floor(i / 7) * 110, 94, 104) }));

describe('rowAt', () => {
  it('finds the row, and the nearer one from a gap or a label', () => {
    expect(rowAt(at(50, 250), null, rows)).toBe('r0');
    expect(rowAt(at(-60, 309), null, rows)).toBe('r1');
    expect(rowAt(at(50, 900), null, rows)).toBe('r1');
  });

  it('gives the strip whatever it covers', () => {
    expect(rowAt(at(50, 450), box(0, 400, 800, 200), rows)).toBe(TRAY);
  });

  it('is nowhere up in the header', () => {
    expect(rowAt(at(50, 100), null, rows)).toBe(null);
    expect(rowAt(at(50, 180), null, rows)).toBe('r0');
  });
});

describe('cardAt', () => {
  it('stays on the pointer’s line, however far along it is', () => {
    expect(cardAt(at(310, 350), cards)).toBe('c3');
    expect(cardAt(at(700, 470), cards)).toBe('c8');
    expect(cardAt(at(10, 10), [])).toBe(null);
  });
});

describe('entryIndex', () => {
  it('takes the place of the card it is over', () => {
    expect(entryIndex(at(310, 350), cards, 'c3', false)).toBe(3);
    expect(entryIndex(at(120, 470), cards, 'c8', false)).toBe(8);
  });

  it('goes after the last card only when past it', () => {
    expect(entryIndex(at(400, 470), cards, 'c8', false)).toBe(9);
    const column = [{ id: 'a', rect: box(0, 0, 800, 50) }];
    expect(entryIndex(at(900, 40), column, 'a', true)).toBe(0);
    expect(entryIndex(at(10, 70), column, 'a', true)).toBe(1);
    expect(entryIndex(at(0, 0), [], null, false)).toBe(0);
  });
});
