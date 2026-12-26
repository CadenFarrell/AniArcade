import { describe, expect, it } from 'vitest';
import { createCounter, dataUseRows, dataUseTable, fileMessage } from './dataUse.js';

const push = (p, d, a = 'd') => JSON.stringify({ t: 'd', d: { a, b: { p, d } } });
const filed = (text, bytes = 1000) => {
  const out = {};
  fileMessage(text, bytes, (k, n) => { out[k] = (out[k] ?? 0) + n; });
  return out;
};

describe('fileMessage', () => {
  it.each([
    ['rooms/ABCDE/state/players', 'player lists'],
    ['rooms/ABCDE/state/players/2/animeList', 'player lists'],
    ['rooms/ABCDE/state/gameSession/players', 'player lists'],
    ['rooms/ABCDE/state/gameSession/turn', 'game'],
    ['rooms/ABCDE/state/game', 'game'],
    ['rooms/ABCDE/state/presence/ada', 'presence'],
    ['rooms/ABCDE/state/view', 'other state'],
    ['rooms/ABCDE/secrets/ada', 'hidden cards'],
    ['rooms/ABCDE/assignments/ada', 'hidden cards'],
    ['rooms/ABCDE/sketch/1-0/s3', 'drawing'],
    ['rooms/ABCDE/open', 'room door'],
    ['groups/XYZ', 'outside the room'],
  ])('files %s under %s', (path, bucket) => {
    expect(filed(push(path, { a: 1 }))).toEqual({ [bucket]: 1000 });
  });

  it('shares a whole-room read between its parts, and loses no byte', () => {
    const out = filed(push('rooms/ABCDE/state', {
      players: [{ list: 'x'.repeat(900) }], game: { turn: 1 }, view: 'lobby',
    }));
    expect(Object.keys(out).sort()).toEqual(['game', 'other state', 'player lists']);
    expect(out['player lists']).toBeGreaterThan(900);
    expect(Object.values(out).reduce((a, b) => a + b, 0)).toBeCloseTo(1000);
  });

  it('reads a merge whose keys are paths', () => {
    expect(filed(push('rooms/ABCDE/state', { 'gameSession/players': [1] }, 'm'))).toEqual({ 'player lists': 1000 });
  });

  it('calls acks, handshakes and anything unreadable protocol', () => {
    for (const text of ['{"t":"d","d":{"r":3,"b":{"s":"ok","d":{}}}}', '{"t":"c","d":{"t":"h"}}', 'nonsense']) {
      expect(filed(text)).toEqual({ protocol: 1000 });
    }
  });
});

describe('createCounter', () => {
  it('counts bytes, not characters, with the frame header', () => {
    const c = createCounter();
    const text = push('rooms/ABCDE/state/view', '進撃の巨人');
    c.frame({}, text);
    expect(c.read().lobby.bytes).toBe(Buffer.byteLength(text) + 2);
    expect(Buffer.byteLength(text)).toBeGreaterThan(text.length);
  });

  it('joins a split message per socket, even with another socket talking in between', () => {
    const c = createCounter();
    const [a, b] = [{}, {}];
    const text = push('rooms/ABCDE/state/players', ['x'.repeat(50)]);
    c.frame(a, '2');
    c.frame(a, text.slice(0, 30));
    c.frame(b, push('rooms/ABCDE/state/game', 1));
    c.frame(a, text.slice(30));
    const { byPath } = c.read().lobby;
    expect(Object.keys(byPath).sort()).toEqual(['game', 'player lists']);
    // Three frames: the count and the two halves, each with its header.
    expect(byPath['player lists']).toBe(text.length + 1 + 3 * 2);
  });

  it('splits the lobby from the game at the mark, and starts clean after a reset', () => {
    const c = createCounter();
    c.frame({}, push('rooms/ABCDE/state/players', [1]));
    c.mark('game');
    c.frame({}, push('rooms/ABCDE/state/game', 1));
    const { lobby, game } = c.read();
    expect([Object.keys(lobby.byPath), Object.keys(game.byPath)]).toEqual([['player lists'], ['game']]);
    expect(lobby.bytes + game.bytes).toBe(c.total());
    c.reset();
    expect(c.total()).toBe(0);
  });

  it('throws rather than report a free game', () => {
    expect(() => createCounter().read()).toThrow(/counted no bytes/);
  });
});

describe('dataUseRows', () => {
  const run = (seats, lobby, game, outcome = 'pass') => ({
    outcome, data: { seats, lobby: { bytes: lobby, byPath: {} }, game: { bytes: game, byPath: { game: game * 0.75, presence: game * 0.25 } } },
  });

  it('takes the median per device of the runs that finished, dearest first', () => {
    const rows = dataUseRows([
      { game: 'cheap', runs: [run(2, 200, 400)] },
      { game: 'dear', runs: [run(2, 2000, 4000), run(4, 4000, 40_000), run(2, 2000, 6000), run(2, 1, 1, 'fail')] },
      { game: 'unmeasured', runs: [{ outcome: 'pass' }] },
    ]);
    expect(rows.map((r) => r.game)).toEqual(['dear', 'cheap']);
    expect(rows[0]).toMatchObject({ runs: 3, lobby: 1000, inGame: 3000, most: 10_000, top: 'game', topShare: 0.75 });
  });

  it('prints nothing when nothing was measured', () => {
    expect(dataUseTable([{ game: 'x', runs: [{ outcome: 'pass' }] }])).toEqual([]);
  });
});
