// @vitest-environment jsdom
//
// The room's clock, on one device, with the database scripted: the smoke suite
// plays whole rooms, but only ever hits these moments by luck. useRoomCore is a
// plain object here, and `db.game` is state/game as the server holds it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import * as rules from './rules';

const db = vi.hoisted(() => ({ game: null, core: null, retry: null }));

vi.mock('../services/firebase', () => ({ firebaseEnabled: true, getFirebaseDb: () => ({}) }));
vi.mock('../hooks/useRoomCore', () => ({ useRoomCore: () => db.core }));
vi.mock('firebase/database', () => ({
  ref: (_, path) => path,
  set: async () => {},
  runTransaction: async (_, fn) => {
    // Somebody else's write got there first: the SDK runs the callback again.
    if (db.retry) { fn(db.game); await db.retry(); db.retry = null; }
    const next = fn(db.game);
    if (next !== undefined) db.game = next;
    return { committed: next !== undefined, snapshot: { val: () => db.game } };
  },
}));

const { useShowGuessRoom } = await import('./useShowGuessRoom');

const T0 = 1_800_000_000_000;
const QUESTION = { id: 'q', animeTitle: 'Bleach', displayTitle: 'Bleach', lookalikes: [] };
const PLAYERS = ['ann', 'ben', 'cat'].map((id) => ({ id, name: id }));
const IDS = PLAYERS.map((p) => p.id);
const roster = { active: PLAYERS, activeIds: IDS };

let fired;
const coreFor = (me) => ({
  roomCode: 'ABCDE', myPlayerId: me, isHost: me === 'ann', players: PLAYERS, serverOffset: 0,
  state: { view: 'round', hostId: 'ann', round: [QUESTION], game: db.game },
  roster, rosterRef: { current: roster }, serverOffsetRef: { current: 0 },
  patchState: async () => {}, guard: (p) => p, bestEffort: (p) => p, setSyncError: () => {},
  // useRoomCore's own rule: one key runs once while the view stays the same.
  once: (key, run) => { if (!fired.has(key)) { fired.add(key); run(); } },
});

let hook;
const mount = (mode, me = 'ann') => {
  db.game = {
    ...rules.startRound(PLAYERS, mode, { timed: true, guessSeconds: 20, answerSeconds: 10, roundLength: 1 }),
    clipStartAt: T0,
  };
  db.game = { ...db.game, ...rules.openWindow(db.game, T0).patch };
  db.core = coreFor(me);
  hook = renderHook(() => useShowGuessRoom({ storageKey: 'x', deal: async () => ({}), orphanMessage: '' }));
};
// The room's snapshot reaches this device.
const sync = () => act(async () => {
  db.core = { ...db.core, state: { ...db.core.state, game: db.game } };
  hook.rerender();
});
const pass = async (ms) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); await sync(); };
// Another device's write.
const theirs = (fn) => { db.game = { ...db.game, ...fn(db.game).patch }; };

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); fired = new Set(); db.retry = null; });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('the clock running out', () => {
  it('times out every buzzer on a question, not only the first', async () => {
    mount(rules.RACE);
    for (const [i, id] of ['ben', 'cat'].entries()) {
      theirs((g) => rules.buzz(g, id, Date.now()));
      await sync();
      expect(db.game.buzzedBy).toBe(id);
      await pass(10_000 + rules.EXPIRE_GRACE_MS + 200);
      expect(db.game.buzzedBy).toBeNull();
      expect(db.game.lockedOut).toHaveLength(i + 1);
    }
    expect(db.game.phase).toBe('listening');
  });

  it('leaves alone a clock that replaced the one it saw run out', async () => {
    mount(rules.RACE);
    theirs((g) => rules.buzz(g, 'ben', T0 + 1000));
    await sync();
    // Ben's wrong answer is in, but this device has not heard yet.
    theirs((g) => rules.resolveBuzz(g, QUESTION, 'Naruto', PLAYERS, T0 + 11_000));
    await act(async () => { await vi.advanceTimersByTimeAsync(13_000); });
    expect(fired.size).toBeGreaterThan(0);
    expect(db.game.phase).toBe('listening');
    expect(db.game.deadlineAt).toBe(T0 + 11_000 + 19_000);
  });

  it('waits a second for answers on their way', async () => {
    mount(rules.LIVES);
    await sync();
    await pass(20_000 + rules.EXPIRE_GRACE_MS - 300);
    expect(db.game.phase).toBe('listening');
    theirs((g) => rules.submitOnlineAnswer(g, QUESTION, 'ben', 'Bleach', IDS, T0 + 19_900));
    await pass(600);
    expect(db.game.phase).toBe('revealed');
    expect(db.game.answers.ben.correct).toBe(true);
    expect(db.game.lives.ben).toBeGreaterThan(db.game.lives.cat);
  });
});

describe('a write that has to be tried again', () => {
  it('keeps the time of the press', async () => {
    mount(rules.SIMULTANEOUS);
    await sync();
    await pass(5000);
    db.retry = async () => {
      vi.setSystemTime(T0 + 5700);
      theirs((g) => rules.submitOnlineAnswer(g, QUESTION, 'ben', 'Bleach', IDS, T0 + 5100));
    };
    await act(async () => { await hook.result.current.submitAnswer(QUESTION, 'Bleach'); });
    expect(db.game.answers.ann.ms).toBe(5000);
    expect(db.game.answers.ben.ms).toBe(5100);
  });
});

describe('promptPlayedMs', () => {
  const open = { phase: 'listening', clipStartAt: T0, windowStartAt: T0, windowMs: 20_000, deadlineAt: T0 + 20_000, lockedOut: [] };
  const untimed = { phase: 'listening', clipStartAt: T0, lockedOut: [] };

  it('does not count the time a buzz held the song', () => {
    const buzzed = { ...open, ...rules.buzz({ ...open, answerMs: 10_000 }, 'ben', T0 + 4000).patch };
    expect(rules.promptPlayedMs(buzzed, T0 + 9000)).toBe(4000);
    const back = { ...buzzed, ...rules.releaseBuzz(buzzed, 'ben', T0 + 9000).patch };
    expect(rules.promptPlayedMs(back, T0 + 10_000)).toBe(5000);
  });

  it('knows an untimed song only until the first buzz', () => {
    expect(rules.promptPlayedMs(untimed, T0 + 3000)).toBe(3000);
    expect(rules.promptPlayedMs({ ...untimed, phase: 'buzzed' }, T0 + 3000)).toBeNull();
    expect(rules.promptPlayedMs({ ...untimed, lockedOut: ['ben'] }, T0 + 3000)).toBeNull();
  });

  it('says nothing before the start or after the reveal', () => {
    expect(rules.promptPlayedMs({ ...untimed, clipStartAt: null }, T0)).toBeNull();
    expect(rules.promptPlayedMs({ ...open, phase: 'revealed' }, T0 + 3000)).toBeNull();
  });
});
