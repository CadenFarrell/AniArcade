// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

// The online half of this hook is the smoke suite's job (real SDK, real rules).
// These are the two races that suite only ever hit by luck, so they are pinned
// here with a scripted database: `listeners` holds each onValue by path.
const fake = vi.hoisted(() => ({
  listeners: new Map(), touched: [], signIn: null, refreshes: 0, get: null, transact: null, saved: null,
}));

vi.mock('../services/firebase', () => ({
  firebaseEnabled: true,
  getFirebaseDb: () => { fake.touched.push('db'); return {}; },
  getFirebaseAuth: () => ({ currentUser: { getIdToken: async () => { fake.refreshes += 1; } } }),
  ensureSignedIn: () => fake.signIn.promise,
}));
vi.mock('../services/storage', () => ({
  storage: { getItem: () => fake.saved, setItem: () => true, removeItem: () => {} },
}));
vi.mock('firebase/database', () => ({
  ref: (_, path) => path ?? '',
  onValue: (path, cb) => {
    fake.listeners.set(path, cb);
    return () => fake.listeners.delete(path);
  },
  onDisconnect: () => ({ set: async () => {}, cancel: async () => {} }),
  serverTimestamp: () => 0,
  get: (...args) => fake.get(...args),
  update: async () => {},
  set: async () => {},
  remove: async () => {},
  runTransaction: (...args) => fake.transact(...args),
  query: () => '', orderByKey: () => '', endAt: () => '', limitToFirst: () => '',
}));

const { useRoomCore } = await import('./useRoomCore');

const VIEW = 'rooms/ABCDE/state/view';
const snap = (value, key = null) => ({
  key,
  val: () => value,
  exists: () => value != null,
  child: (path) => snap(path.split('/').reduce((o, k) => o?.[k], value) ?? null),
  forEach: (fn) => { for (const k of Object.keys(value ?? {})) fn(snap(value[k], k)); },
});
const OPTIONS = { storageKey: 'test_online_room', initialState: () => ({}), normalizeState: (v) => v };
const mount = () => renderHook(() => useRoomCore(OPTIONS));

beforeEach(() => {
  vi.useFakeTimers();
  fake.listeners.clear();
  fake.touched = [];
  fake.refreshes = 0;
  fake.transact = async () => ({ committed: true });
  fake.saved = { roomCode: 'ABCDE', playerId: 'ann' };
  fake.signIn = Promise.withResolvers();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const signIn = () => act(async () => { fake.signIn.resolve('uid-1'); });

describe('a fresh sign-in', () => {
  it('leaves the database alone until there is a uid', async () => {
    mount();
    expect(fake.touched).toEqual([]);
    await signIn();
    expect(fake.listeners.has('.info/serverTimeOffset')).toBe(true);
  });

  it('refreshes the token before every retry of the first read, not only the first', async () => {
    const { result } = mount();
    await signIn();
    // Refused until the third refresh, as when the first ones hand back the
    // sign-in's own token.
    fake.get = async () => {
      if (fake.refreshes < 3) throw new Error('Permission denied');
      return snap(null);
    };
    const joined = result.current.joinRoom('ABCDE', { id: 'ann', name: 'Ann' });
    const refused = expect(joined).rejects.toThrow('not found');
    await vi.advanceTimersByTimeAsync(6000);
    await refused;
    expect(fake.refreshes).toBe(3);
  });
});

describe('viewLeft', () => {
  it('waits for the room to leave the view, then stops listening', async () => {
    const { result } = mount();
    await signIn();
    const done = vi.fn();
    result.current.viewLeft('reveal').then(done);
    fake.listeners.get(VIEW)(snap('reveal'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(done).not.toHaveBeenCalled();
    fake.listeners.get(VIEW)(snap('results'));
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toHaveBeenCalledWith(true);
    expect(fake.listeners.has(VIEW)).toBe(false);
  });

  it('gives up when nobody moves the room, so the caller can', async () => {
    const { result } = mount();
    await signIn();
    const done = vi.fn();
    result.current.viewLeft('reveal').then(done);
    fake.listeners.get(VIEW)(snap('reveal'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(done).toHaveBeenCalledWith(false);
  });
});

describe('the last one left', () => {
  const people = ['ann', 'ben', 'cy'].map((id) => ({ id, name: id }));
  const on = { online: true };
  const left = (at) => ({ online: false, left: true, at });
  const show = async (over = {}) => {
    const hook = mount();
    await signIn();
    const room = { view: 'round', hostId: 'ann', players: people, presence: { ann: on, ben: left(5), cy: left(9) }, ...over };
    const land = (value) => act(async () => { fake.listeners.get('rooms/ABCDE/state')(snap(value)); });
    await land(room);
    return { ...hook, room, land };
  };

  it('hands the games the last to leave as still here, and says the truth beside it', async () => {
    const { result } = await show();
    expect(result.current.alone).toBe(true);
    expect(result.current.activeIds).toEqual(['ann', 'cy']);
    expect(result.current.departedIds).toEqual(['ben']);
    expect(result.current.rosterRef.current.activeIds).toEqual(['ann', 'cy']);
    expect(result.current.playerStatuses).toEqual({ ann: 'active', ben: 'left', cy: 'left' });
  });

  it('is over the moment somebody returns', async () => {
    const { result, room, land } = await show();
    await land({ ...room, presence: { ...room.presence, ben: on } });
    expect(result.current.alone).toBe(false);
    expect(result.current.departedIds).toEqual(['cy']);
  });

  // Back from a closed tab, a device reads the room before its own "online" has
  // landed in it. Believing that, it skipped its own turn.
  it('never counts this device as gone on the word of a record from before it came back', async () => {
    const { result } = await show({ presence: { ann: { online: false, at: 1 }, ben: on, cy: on } });
    expect(result.current.departedIds).toEqual([]);
    expect(result.current.activeIds).toEqual(['ann', 'ben', 'cy']);
    expect(result.current.playerStatuses.ann).toBe('active');
  });

  it('never applies in a lobby, whose Start needs the real count', async () => {
    for (const view of ['lobby', 'setup']) {
      const { result, unmount } = await show({ view });
      expect(result.current.alone).toBe(false);
      expect(result.current.activeIds).toEqual(['ann']);
      unmount();
    }
  });
});

describe('taking a seat', () => {
  const STATE = 'rooms/ABCDE/state';
  const LIST = `${STATE}/players`;
  const [ann, ben, cy] = ['ann', 'ben', 'cy'].map((id) => ({ id, name: id, animeList: [] }));

  // `seats` is the list on the server. `before` runs ahead of each transaction,
  // to slip somebody else in between the slot being chosen and written.
  const join = async (seats, { before = () => {} } = {}) => {
    fake.saved = null;
    const writes = [];
    fake.get = async (path) => {
      if (path.endsWith('/createdAt')) return snap(1);
      return snap(path === LIST ? [...seats] : null);
    };
    fake.transact = async (path, fn) => {
      before(seats, writes.length);
      const slot = Number(path.slice(LIST.length + 1));
      const next = fn(seats[slot] ?? null);
      writes.push(path);
      if (next === undefined) return { committed: false };
      seats[slot] = next;
      return { committed: true };
    };
    const hook = mount();
    await signIn();
    const joined = hook.result.current.joinRoom('ABCDE', cy);
    joined.catch(() => {}); // each test reads the outcome itself
    await act(() => vi.advanceTimersByTimeAsync(0));
    return { ...hook, joined, writes, seats };
  };
  const arrive = (value) => act(async () => { fake.listeners.get(STATE)(snap(value)); });

  it('writes only the joiner’s own slot', async () => {
    const { joined, writes, seats } = await join([ann, ben]);
    await arrive({ players: [ann, ben] });
    await act(() => joined);
    expect(writes).toEqual([`${LIST}/2`]);
    expect(seats).toEqual([ann, ben, cy]);
  });

  it('moves along when somebody else takes the slot first', async () => {
    const before = (seats, n) => { if (n === 0) seats[1] = ben; };
    const { joined, writes, seats } = await join([ann], { before });
    await arrive({ players: [ann] });
    await act(() => joined);
    expect(writes).toEqual([`${LIST}/1`, `${LIST}/2`]);
    expect(seats).toEqual([ann, ben, cy]);
  });

  it('never seats somebody twice when the list moves under a rejoin', async () => {
    // Cy was in slot 2; the list is replaced by one with cy in slot 1.
    const before = (seats, n) => { if (n === 0) seats.splice(0, 3, ann, cy); };
    const { joined, seats } = await join([ann, ben, cy], { before });
    await arrive({ players: [ann, ben, cy] });
    await act(() => joined);
    expect(seats).toEqual([ann, cy]);
  });

  it('stops listening when the join fails', async () => {
    const { joined } = await join([ann], { before: () => { throw new Error('offline'); } });
    expect(fake.listeners.has(STATE)).toBe(true);
    await arrive({ players: [ann] });
    await expect(joined).rejects.toThrow('offline');
    expect(fake.listeners.has(STATE)).toBe(false);
  });

  it('stops listening when the screen goes away mid-join', async () => {
    const { unmount } = await join([ann]);
    expect(fake.listeners.has(STATE)).toBe(true);
    unmount();
    expect(fake.listeners.has(STATE)).toBe(false);
  });

  it('closes a gap in the list before the game sees it', async () => {
    const { result } = mount();
    await signIn();
    await arrive({ view: 'lobby', players: [ann, null, cy], presence: {} });
    expect(result.current.state.players).toEqual([ann, cy]);
  });
});

describe('the players list between changes', () => {
  const STATE = 'rooms/ABCDE/state';
  const LIST = `${STATE}/players`;
  const [ann, ben] = ['ann', 'ben'].map((id) => ({ id, name: id }));
  const room = (players, ready) => snap({ view: 'lobby', players, ready });
  const open = async () => {
    const hook = mount();
    await signIn();
    // As the SDK does for a listener already covered: its own first call.
    await act(async () => {
      fake.listeners.get(STATE)(room([ann], {}));
      fake.listeners.get(LIST)(snap([ann]));
    });
    return hook;
  };

  it('is the same list after somebody taps Ready, and a new one after somebody joins', async () => {
    const { result } = await open();
    const before = result.current.state.players;
    const here = result.current.activePlayers;
    await act(async () => { fake.listeners.get(STATE)(room([{ ...ann }], { ann: 'x' })); });
    expect(result.current.handoff.ready).toEqual({ ann: 'x' });
    expect(result.current.state.players).toBe(before);
    expect(result.current.activePlayers).toBe(here);
    await act(async () => {
      fake.listeners.get(LIST)(snap([ann, ben]));
      fake.listeners.get(STATE)(room([ann, ben], {}));
    });
    expect(result.current.state.players).toEqual([ann, ben]);
  });

  it('is never left stale, even if the room’s own listener were told first', async () => {
    const { result } = await open();
    await act(async () => {
      fake.listeners.get(STATE)(room([ann, ben], {}));
      fake.listeners.get(LIST)(snap([ann, ben]));
    });
    expect(result.current.state.players).toEqual([ann, ben]);
  });
});
