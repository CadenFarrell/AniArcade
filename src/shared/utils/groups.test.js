import { describe, expect, it } from 'vitest';
import {
  cleanGroupName, defaultGroupName, groupCounts, groupSignature, groupStandings, isGroupOf, newGroupId, nextMaker,
  normalizeGroup, normalizeSavedGroups, worthSaving,
} from './groups';

const group = (over = {}) => normalizeGroup('g', {
  name: 'Us', maker: 'ana',
  members: { ana: { name: 'Ana', from: 0, at: 1 }, bo: { name: 'Bo', from: 0, at: 2 }, cy: { name: 'Cy', from: 0, at: 3 } },
  ...over,
});
const game = (at, ...uids) => ({ id: `${at}`, at, game: 'aniname', players: Object.fromEntries(uids.map((u, i) => [u, i + 1])) });
const board = (g, games, range) => groupStandings(g, games, range).map((r) => [r.name, r.total, r.played, r.wins, r.position]);

describe('which games are a group’s', () => {
  it('is every game all of them played, from before the group too, and with somebody extra', () => {
    expect(groupCounts(group(), game(5, 'ana', 'bo', 'cy'))).toBe(true);
    expect(groupCounts(group(), game(5, 'ana', 'dee', 'bo', 'cy'))).toBe(true);
    expect(groupCounts(group(), game(5, 'ana', 'bo', 'dee'))).toBe(false);
  });

  it('needs somebody ticked at the start until they say no', () => {
    const { ana, bo } = { ana: { name: 'Ana', from: 0, at: 1 }, bo: { name: 'Bo', from: 0, at: 2 } };
    const asked = group({ members: { ana, bo }, invited: { cy: { name: 'Cy', from: 0 } } });
    expect(groupCounts(asked, game(5, 'ana', 'bo'))).toBe(false);
    expect(groupCounts(asked, game(5, 'ana', 'bo', 'cy'))).toBe(true);
    expect(groupCounts(group({ members: { ana, bo } }), game(5, 'ana', 'bo'))).toBe(true);
    // Somebody asked later is not needed until they are in.
    expect(groupCounts(group({ members: { ana, bo }, invited: { cy: { name: 'Cy', from: 90 } } }), game(95, 'ana', 'bo'))).toBe(true);
  });

  it('needs somebody added later only from then on', () => {
    const members = { ana: { name: 'Ana', from: 0, at: 1 }, bo: { name: 'Bo', from: 0, at: 2 }, dee: { name: 'Dee', from: 50, at: 50 } };
    expect(groupCounts(group({ members }), game(40, 'ana', 'bo'))).toBe(true);
    expect(groupCounts(group({ members }), game(60, 'ana', 'bo'))).toBe(false);
    expect(groupCounts(group({ members }), game(60, 'ana', 'bo', 'dee'))).toBe(true);
  });

  it('recounts nothing when somebody leaves', () => {
    const left = group({
      members: { ana: { name: 'Ana', from: 0, at: 1 }, bo: { name: 'Bo', from: 0, at: 2 } },
      past: { cy: { from: 0, until: 50 } },
    });
    expect(groupCounts(left, game(40, 'ana', 'bo', 'cy'))).toBe(true);
    expect(groupCounts(left, game(40, 'ana', 'bo'))).toBe(false);
    expect(groupCounts(left, game(60, 'ana', 'bo'))).toBe(true);
  });

  it('is none with one person in it', () => {
    expect(groupCounts(group({ members: { ana: { name: 'Ana', from: 0, at: 1 } } }), game(5, 'ana', 'bo'))).toBe(false);
  });
});

describe('the board', () => {
  it('gives members a point for each player they finish above, extras included, and lists nobody else', () => {
    const games = [game(10, 'ana', 'dee', 'bo', 'cy'), game(20, 'bo', 'ana', 'cy'), game(30, 'ana', 'bo')];
    expect(board(group(), games)).toEqual([['Ana', 4, 2, 1, 1], ['Bo', 3, 2, 1, 2], ['Cy', 0, 2, 0, 3]]);
    expect(board(group(), games, { from: 15, to: 25 })).toEqual([['Bo', 2, 1, 1, 1], ['Ana', 1, 1, 0, 2], ['Cy', 0, 1, 0, 3]]);
    expect(board(group(), games, { from: 25 })).toEqual([]);
  });

  it('takes a leaver’s row off, and nobody’s points with it', () => {
    const left = group({
      members: { ana: { name: 'Ana', from: 0, at: 1 }, bo: { name: 'Bo', from: 0, at: 2 } }, past: { cy: { from: 0, until: 50 } },
    });
    expect(board(left, [game(10, 'ana', 'cy', 'bo')])).toEqual([['Ana', 2, 1, 1, 1], ['Bo', 0, 1, 0, 2]]);
  });

  it('counts somebody added later only from when they joined', () => {
    const members = { ana: { name: 'Ana', from: 0, at: 1 }, bo: { name: 'Bo', from: 0, at: 2 }, dee: { name: 'Dee', from: 50, at: 50 } };
    expect(board(group({ members }), [game(10, 'dee', 'ana', 'bo')])).toEqual([['Ana', 1, 1, 0, 1], ['Bo', 0, 1, 0, 2]]);
  });
});

describe('the rest', () => {
  it('offers to save exactly the same three or more after three games', () => {
    const three = [game(1, 'a', 'b', 'c'), game(2, 'c', 'b', 'a'), game(3, 'b', 'a', 'c')];
    expect(worthSaving(three, ['c', 'a', 'b'])).toBe(true);
    expect(worthSaving(three.slice(1), ['a', 'b', 'c'])).toBe(false);
    expect(worthSaving([...three.slice(1), game(4, 'a', 'b', 'c', 'd')], ['a', 'b', 'c'])).toBe(false);
    expect(worthSaving([game(1, 'a', 'b'), game(2, 'a', 'b'), game(3, 'a', 'b')], ['a', 'b'])).toBe(false);
    expect(isGroupOf(group(), ['cy', 'ana', 'bo'])).toBe(true);
    expect(isGroupOf(group({ invited: { dee: { name: 'Dee', from: 0 } } }), ['cy', 'ana', 'bo'])).toBe(false);
  });

  it('hands a maker’s group to whoever has been in it longest', () => {
    expect(nextMaker(group(), 'ana')).toBe('bo');
    expect(nextMaker(group({ members: { ana: { name: 'Ana', at: 1 } } }), 'ana')).toBeNull();
  });

  it('has a signature that moves with who counts, and not with a name', () => {
    expect(groupSignature(group({ name: 'Them' }))).toBe(groupSignature(group()));
    expect(groupSignature(group({ past: { dee: { from: 0, until: 9 } } }))).not.toBe(groupSignature(group()));
    expect(groupSignature(group({ invited: { dee: { name: 'Dee', from: 9 } } }))).toBe(groupSignature(group()));
  });

  it('reads what is broken as nothing', () => {
    expect(normalizeGroup('g', null)).toBeNull();
    expect(normalizeGroup('g', { createdAt: 1, maker: 'ana' })).toBeNull();
    expect(normalizeSavedGroups('x')).toEqual({ synced: {}, declined: [] });
    expect(cleanGroupName('  The   Crew ')).toBe('The Crew');
    expect(defaultGroupName(['Ana', 'Bo', 'Cy'])).toBe('Ana, Bo and Cy');
    expect(defaultGroupName(['A'.repeat(20), 'B'.repeat(20)])).toHaveLength(30);
    expect(newGroupId()).toMatch(/^[a-z0-9]{20}$/);
  });
});
