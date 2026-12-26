import { describe, expect, it } from 'vitest';
import { cleanFriendName, friendRows, normalizeInvites, normalizePeople, normalizeSaved, normalizeStatus } from './friends';

const games = [{ id: 'aniname', title: 'AniName' }];

describe('friends', () => {
  it('repairs what the device and the database hold', () => {
    expect(normalizeSaved(null)).toEqual({ code: null, uid: null, on: false });
    expect(normalizeSaved({ code: 'ABC0E', uid: 'u', on: true })).toEqual({ code: null, uid: null, on: true });
    expect(normalizeSaved({ code: 'ABCDE', uid: 'u' })).toEqual({ code: 'ABCDE', uid: 'u', on: false });
    expect(normalizePeople({ b: { name: 'Bo', at: 2 }, a: { name: ' Ada ', at: 1 }, c: {}, d: null }))
      .toEqual([{ uid: 'a', name: 'Ada', at: 1 }, { uid: 'b', name: 'Bo', at: 2 }]);
    expect(cleanFriendName('x'.repeat(60))).toHaveLength(40);
  });

  it('reads a status, and takes a room only whole', () => {
    expect(normalizeStatus(null)).toBe(null);
    expect(normalizeStatus({ at: 1 })).toEqual({ game: null, room: null, joinable: false });
    expect(normalizeStatus({ at: 1, game: 'aniname', joinable: true })).toEqual({ game: null, room: null, joinable: false });
    expect(normalizeStatus({ at: 1, game: 'aniname', room: 'ABCDE', joinable: true }))
      .toEqual({ game: 'aniname', room: 'ABCDE', joinable: true });
  });

  it('reads invites newest first, and only whole ones', () => {
    const ok = { name: 'Bo', game: 'aniname', room: 'ABCDE', at: 5 };
    expect(normalizeInvites(null)).toEqual([]);
    expect(normalizeInvites({ b: ok, a: { ...ok, at: 9 }, c: { ...ok, room: 'nope' }, d: { ...ok, name: '' }, e: { name: 'E' } })
      .map((i) => i.from)).toEqual(['a', 'b']);
  });

  it('puts the friend you can join first and says where everyone is', () => {
    const friends = ['Wait', 'Off', 'Zed', 'Amy', 'Play', 'Lobby', 'New', 'Load'].map((name) => ({ uid: name, name, at: 0 }));
    const status = (over) => ({ waiting: false, status: { game: null, room: null, joinable: false, ...over } });
    const rows = friendRows(friends, {
      Wait: { waiting: true, status: null },
      Off: { waiting: false, status: null },
      Zed: status(), Amy: status(),
      Play: status({ game: 'aniname', room: 'ABCDE' }),
      Lobby: status({ game: 'aniname', room: 'ABCDF', joinable: true }),
      New: status({ game: 'future', room: 'ABCDG', joinable: true }),
    }, games);
    expect(rows.map((r) => [r.name, r.line])).toEqual([
      ['Lobby', 'In a lobby: AniName'], ['New', 'In a lobby: a game'], ['Play', 'Playing AniName'],
      ['Amy', 'Online'], ['Zed', 'Online'], ['Load', 'Checking…'], ['Off', 'Offline'], ['Wait', 'Hasn’t accepted yet'],
    ]);
    expect(rows.filter((r) => r.room).map((r) => r.room)).toEqual([{ gameId: 'aniname', code: 'ABCDF' }]);
  });
});
