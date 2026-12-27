import { describe, expect, it } from 'vitest';
import { everyoneSeated } from './table.js';

describe('everyoneSeated', () => {
  it('waits for the last player, whatever words the lobby holds', () => {
    // "strength" holds "ren": the lobby text that started a game without Ren.
    const lobby = (n) => `Room codeABCDE Players (${n}) Caden Gavin Mika Take one thing, like their strength`;
    expect(everyoneSeated(lobby(3), 4)).toBe(false);
    expect(everyoneSeated(lobby(4), 4)).toBe(true);
  });

  it('reads the heading in capitals, as Chrome does, and waits when there is none', () => {
    expect(everyoneSeated('PLAYERS (2)', 2)).toBe(true);
    expect(everyoneSeated('Loading room…', 2)).toBe(false);
  });
});
