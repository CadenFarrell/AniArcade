// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

// The online half of this hook is the smoke suite's job (real SDK, real rules).
// These are the two races that suite only ever hit by luck, so they are pinned
// here with a scripted database: `listeners` holds each onValue by path.
const fake = vi.hoisted(() => ({
  listeners: new Map(), touched: [], signIn: null, refreshes: 0, get: null,
}));

vi.mock('../services/firebase', () => ({
  firebaseEnabled: true,
  getFirebaseDb: () => { fake.touched.push('db'); return {}; },
  getFirebaseAuth: () => ({ currentUser: { getIdToken: async () => { fake.refreshes += 1; } } }),
  ensureSignedIn: () => fake.signIn.promise,
}));
vi.mock('../services/storage', () => ({
  storage: { getItem: () => ({ roomCode: 'ABCDE', playerId: 'ann' }), setItem: () => true, removeItem: () => {} },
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
  runTransaction: async () => ({ committed: true }),
  query: () => '', orderByKey: () => '', endAt: () => '', limitToFirst: () => '',
}));

const { useRoomCore } = await import('./useRoomCore');

const VIEW = 'rooms/ABCDE/state/view';
const snap = (value) => ({ val: () => value, exists: () => value != null });
const OPTIONS = { storageKey: 'test_online_room', initialState: () => ({}), normalizeState: (v) => v };
const mount = () => renderHook(() => useRoomCore(OPTIONS));

beforeEach(() => {
  vi.useFakeTimers();
  fake.listeners.clear();
  fake.touched = [];
  fake.refreshes = 0;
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

  it('never applies in a lobby, whose Start needs the real count', async () => {
    for (const view of ['lobby', 'setup']) {
      const { result, unmount } = await show({ view });
      expect(result.current.alone).toBe(false);
      expect(result.current.activeIds).toEqual(['ann']);
      unmount();
    }
  });
});
