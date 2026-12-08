import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PINS_KEY, pinnedFirst, readPinnedGames, togglePinned, writePinnedGames } from './pinnedGames';
import { games } from './registry';

// Node has no localStorage; a Map behind the same methods is all the module
// touches (howToSeen.test.js's stand-in).
function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

const ids = (list) => list.map((g) => g.id);

describe('pinnedFirst', () => {
  it('keeps the menu order with nothing pinned', () => {
    expect(ids(pinnedFirst(games, []))).toEqual(ids(games));
  });

  it('puts pinned games first in MENU order, whatever order they were pinned in', () => {
    const [a, b, c] = [games[1].id, games[4].id, games[games.length - 1].id];
    const board = ids(pinnedFirst(games, [c, a, b]));
    expect(board.slice(0, 3)).toEqual([a, b, c]);
    expect(board.slice(3)).toEqual(ids(games).filter((id) => ![a, b, c].includes(id)));
  });

  it('never adds or drops a tile — the board layout counts on the same roster', () => {
    const board = pinnedFirst(games, [games[2].id, 'a-game-this-build-lacks']);
    expect(board).toHaveLength(games.length);
    expect(new Set(ids(board))).toEqual(new Set(ids(games)));
  });
});

describe('togglePinned', () => {
  it('adds an unpinned game and removes a pinned one', () => {
    expect(togglePinned(['anirank'], 'anitune')).toEqual(['anirank', 'anitune']);
    expect(togglePinned(['anirank', 'anitune'], 'anirank')).toEqual(['anitune']);
  });
});

describe('storage', () => {
  it('round-trips the list', () => {
    writePinnedGames(['anipeek', 'aniturf']);
    expect(readPinnedGames()).toEqual(['anipeek', 'aniturf']);
  });

  it('reads nothing, a corrupt value or a wrong shape as no pins', () => {
    expect(readPinnedGames()).toEqual([]);
    localStorage.setItem(PINS_KEY, '{not json');
    expect(readPinnedGames()).toEqual([]);
    localStorage.setItem(PINS_KEY, '{"anipeek":true}');
    expect(readPinnedGames()).toEqual([]);
  });

  it('drops non-string and repeated ids', () => {
    localStorage.setItem(PINS_KEY, JSON.stringify(['anipeek', 3, null, '', 'anipeek']));
    expect(readPinnedGames()).toEqual(['anipeek']);
  });

  it('survives a storage that throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
    });
    expect(readPinnedGames()).toEqual([]);
    expect(() => writePinnedGames(['anipeek'])).not.toThrow();
  });
});
