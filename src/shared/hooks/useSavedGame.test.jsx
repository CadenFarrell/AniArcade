// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { ProfileContext } from '../context/profileContext';
import { LOST_LINE, SAVED_LINE, useSavedGame, useSavedRound, withTimeLeft } from './useSavedGame';

const ann = { id: 'ann', name: 'Ann', animeList: [{ title: 'A long list' }] };
const ben = { id: 'ben', name: 'Ben', animeList: [] };
const KEY = 'demo_session';
const mount = (profiles = { ann, ben }, options) => renderHook(() => useSavedGame('demo', options), {
  wrapper: ({ children }) => <ProfileContext.Provider value={{ profiles }}>{children}</ProfileContext.Provider>,
});

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('useSavedGame', () => {
  it('gives a saved game back, with the players read from their profiles', () => {
    const first = mount();
    act(() => first.result.current.save([ben, ann], { round: { index: 3 } }));
    expect(localStorage.getItem(KEY)).not.toContain('A long list');
    expect(first.result.current.leave).toBe(SAVED_LINE);
    // The game on screen never offers itself.
    expect(first.result.current.offer).toBeNull();

    const { result } = mount();
    expect(result.current.offer.players).toEqual([ben, ann]);
    let taken;
    act(() => { taken = result.current.take(); });
    expect(taken.players).toEqual([ben, ann]);
    expect(taken.data.round).toEqual({ index: 3 });
    expect(result.current.offer).toBeNull();
  });

  it('drops a save it cannot use', () => {
    const ok = { v: 1, playerIds: ['ann'], round: {} };
    for (const bad of [{ ...ok, playerIds: ['ann', 'gone'] }, { ...ok, v: 2 }, { v: 1 }, 'nonsense', 7, []]) {
      localStorage.setItem(KEY, JSON.stringify(bad));
      expect(mount().result.current.offer).toBeNull();
      expect(localStorage.getItem(KEY)).toBeNull();
    }
    localStorage.setItem(KEY, '{broken');
    expect(mount().result.current.offer).toBeNull();
  });

  it('reads a save from before versions as version 1', () => {
    localStorage.setItem(KEY, JSON.stringify({ playerIds: ['ann'], round: [1] }));
    expect(mount().result.current.offer.data.round).toEqual([1]);
  });

  it('clears', () => {
    const { result } = mount();
    act(() => result.current.save([ann], {}));
    act(() => result.current.clear());
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(result.current.leave).toBeNull();
  });

  it('says so when the device would not keep it', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    const { result } = mount();
    act(() => result.current.save([ann], {}));
    expect(result.current.leave).toBe(LOST_LINE);
  });
});

describe('withTimeLeft', () => {
  it('moves a deadline by the time away, and leaves a round with none alone', () => {
    expect(withTimeLeft({ deadlineAt: 5000 }, 60000).deadlineAt).toBe(65000);
    expect(withTimeLeft({ deadlineAt: null }, 60000)).toEqual({ deadlineAt: null });
  });
});

describe('useSavedRound', () => {
  const mountRound = () => renderHook(() => {
    const [game, setGame] = useState(null);
    return { game, setGame, ...useSavedRound('demo', game, setGame) };
  }, { wrapper: ({ children }) => <ProfileContext.Provider value={{ profiles: { ann, ben } }}>{children}</ProfileContext.Provider> });
  const begin = (result) => act(() => result.current.setGame({ players: [ann, ben], settings: { rounds: 3 }, n: 1 }));

  it('puts the game back with its round, the clock as it was at the last save', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    const first = mountRound();
    begin(first.result);
    act(() => first.result.current.onProgress({ game: { phase: 'naming', deadlineAt: 21000 }, offer: ['x'] }));

    // An hour later: 20 seconds were left, and 20 seconds are.
    Date.now.mockReturnValue(3_601_000);
    const { result } = mountRound();
    act(() => { result.current.resume(); });
    expect(result.current.game).toMatchObject({ players: [ann, ben], settings: { rounds: 3 } });
    expect(result.current.game.resumed).toEqual({ game: { phase: 'naming', deadlineAt: 3_621_000 }, offer: ['x'] });
  });

  it('keeps nothing once the game is finished, or left for setup', () => {
    const { result } = mountRound();
    begin(result);
    act(() => result.current.onProgress({ game: { phase: 'play' } }));
    expect(result.current.leave).toBe(SAVED_LINE);
    act(() => result.current.onProgress({ game: { phase: 'finished' } }));
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(result.current.leave).toBeNull();

    act(() => result.current.onProgress({ game: { phase: 'play' } }));
    act(() => result.current.quit());
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(result.current.game).toBeNull();
  });

  it('drops a save with no round in it', () => {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, playerIds: ['ann'] }));
    const { result } = mountRound();
    let resumed;
    act(() => { resumed = result.current.resume(); });
    expect(resumed).toBe(false);
    expect(result.current.game).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
