import { describe, expect, it } from 'vitest';
import { games } from './registry';
import { GROUP_SIZES } from './surprise';
import { HOPS_MS, gamesFor, hopPath, pickSurprise } from './surpriseRun';

const g = (id, min, max, available = true) => ({ id, available, players: { min, max } });

describe('surprise me', () => {
  it('only offers open games the group fits', () => {
    const list = [g('solo', 1), g('duo', 2, 2), g('crowd', 4), g('soon', 1, undefined, false)];
    expect(gamesFor(list, 1).map((x) => x.id)).toEqual(['solo']);
    expect(gamesFor(list, 2).map((x) => x.id)).toEqual(['solo', 'duo']);
    expect(gamesFor(list, 4).map((x) => x.id)).toEqual(['solo', 'crowd']);
  });

  it('never picks the last one again, unless it is all there is', () => {
    const list = [g('a', 1), g('b', 1)];
    for (const r of [0, 0.5, 0.999]) expect(pickSurprise(list, { players: 1, last: 'a' }, () => r).id).toBe('b');
    expect(pickSurprise([g('a', 1)], { players: 1, last: 'a' }).id).toBe('a');
    expect(pickSurprise([], { players: 1 })).toBeNull();
  });

  // "4+" is one answer, so a game needing five would be picked for a table of four.
  it('has a choice for every size, and every game is reachable', () => {
    for (const n of GROUP_SIZES) expect(gamesFor(games, n).length).toBeGreaterThan(1);
    const reached = new Set(GROUP_SIZES.flatMap((n) => gamesFor(games, n)));
    expect(games.filter((x) => x.available && !reached.has(x))).toEqual([]);
  });

  it('hops to the pick without resting on a tile twice running', () => {
    const path = hopPath(['a', 'b', 'c'], 'z');
    expect(path).toHaveLength(HOPS_MS.length + 1);
    expect(path[path.length - 1]).toBe('z');
    path.slice(1).forEach((id, i) => expect(id).not.toBe(path[i]));
    expect(hopPath(['a'], 'a')).toEqual(['a']);
  });
});
