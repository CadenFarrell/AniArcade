import { describe, expect, it } from 'vitest';
import { nightPoints } from './night';
import { headToHead, makeResult, normalizeResults, resultId, resultPoints } from './results';

const AT = 1798300000000;
const id = resultId(AT, 'ABCDE');
const table = ['a', 'b', 'c'].map((p) => ({ id: p, name: p.toUpperCase() }));
const uids = { a: 'ua', b: 'ub', c: 'uc' };
const make = (over) => makeResult({ id, room: 'ABCDE', game: 'aniname', table, winnerIds: ['a'], places: { a: 1, b: 2, c: 3 }, uids, ...over });

describe('saved games', () => {
  it('keeps each device’s place, and no name', () => {
    expect(make()).toEqual({ at: AT, room: 'ABCDE', game: 'aniname', players: { ua: 1, ub: 2, uc: 3 } });
  });

  it('keeps nothing where nobody was ranked, a device is unknown, or the id is another room’s', () => {
    expect(make({ winnerIds: [], places: {} })).toBeNull();
    expect(make({ table: table.slice(0, 1) })).toBeNull();
    expect(make({ uids: { a: 'ua', b: 'ub' } })).toBeNull();
    expect(make({ uids: { a: 'ua', b: 'ub', c: 'ub' } })).toBeNull();
    expect(make({ room: 'FGHJK' })).toBeNull();
  });

  it.each([
    ['a ranked table', { winnerIds: ['a'], places: { a: 1, b: 2, c: 3 } }],
    ['a tie', { winnerIds: ['a', 'b'], places: { a: 1, b: 1, c: 3 } }],
    ['teams', { winnerIds: ['a', 'c'], places: { a: 1, b: 2, c: 1 } }],
    ['a winner and the unplaced', { winnerIds: ['b'], places: {} }],
  ])('is worth what tonight says: %s', (_what, outcome) => {
    const saved = resultPoints(make(outcome));
    const tonight = nightPoints({ table, ...outcome });
    expect(table.map((p) => saved[uids[p.id]])).toEqual(tonight.map((r) => r.pts));
  });

  it('reads a stored list oldest first and drops what is broken', () => {
    const ok = make();
    const later = resultId(AT + 5, 'ABCDE');
    expect(normalizeResults(null)).toEqual([]);
    expect(normalizeResults({ [later]: { ...ok, at: AT + 5 }, [id]: ok, nope: ok, [resultId(AT, 'FGHJK')]: { at: AT } })
      .map((r) => r.id)).toEqual([id, later]);
  });

  it('counts who finished ahead, over the games both were in', () => {
    const games = [{ me: 1, bo: 2 }, { me: 3, bo: 1, cy: 2 }, { me: 1, bo: 1 }, { me: 0, bo: 0 }, { me: 0, bo: 4 }, { me: 1, cy: 2 }];
    expect(headToHead(games.map((players) => ({ players })), 'me', 'bo')).toEqual({ together: 5, me: 1, them: 2, level: 2 });
  });
});
