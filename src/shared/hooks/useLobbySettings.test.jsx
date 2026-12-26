// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { SHARE_DELAY_MS, useLobbySettings } from './useLobbySettings';

const DEFAULTS = { pool: 'lists', rounds: 2, showsOff: [] };
const room = (isHost, value, over = {}) => ({
  isHost, lobbySettings: { value: value && JSON.stringify(value), share: vi.fn() }, ...over,
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('useLobbySettings', () => {
  it('gives a guest the host’s settings, never their own, and writes nothing', () => {
    const r = room(false, { pool: 'popular', rounds: 5, showsOff: [] });
    const { result } = renderHook(() => useLobbySettings(r, { ...DEFAULTS, rounds: 9 }, DEFAULTS));
    expect(result.current).toEqual({ pool: 'popular', rounds: 5, showsOff: [] });
    vi.advanceTimersByTime(SHARE_DELAY_MS * 2);
    expect(r.lobbySettings.share).not.toHaveBeenCalled();
  });

  it('repairs a shared copy against the game’s options', () => {
    const r = room(false, { pool: 7, extra: true });
    expect(renderHook(() => useLobbySettings(r, DEFAULTS, DEFAULTS)).result.current).toEqual(DEFAULTS);
    const none = room(false, null);
    expect(renderHook(() => useLobbySettings(none, DEFAULTS, DEFAULTS)).result.current).toEqual(DEFAULTS);
  });

  it('shares the host’s once they stop changing, and not when the room has them', () => {
    const r = room(true, DEFAULTS);
    const { rerender, result } = renderHook(({ own }) => useLobbySettings(r, own, DEFAULTS), { initialProps: { own: DEFAULTS } });
    vi.advanceTimersByTime(SHARE_DELAY_MS);
    expect(r.lobbySettings.share).not.toHaveBeenCalled();
    rerender({ own: { ...DEFAULTS, rounds: 3 } });
    rerender({ own: { ...DEFAULTS, rounds: 4 } });
    expect(result.current.rounds).toBe(4);
    vi.advanceTimersByTime(SHARE_DELAY_MS);
    expect(r.lobbySettings.share).toHaveBeenCalledExactlyOnceWith(JSON.stringify({ ...DEFAULTS, rounds: 4 }));
  });

  it('a guest promoted to host shares their own', () => {
    const r = room(false, { ...DEFAULTS, pool: 'popular' });
    const { rerender } = renderHook((p) => useLobbySettings({ ...r, isHost: p.isHost }, DEFAULTS, DEFAULTS), { initialProps: { isHost: false } });
    rerender({ isHost: true });
    vi.advanceTimersByTime(SHARE_DELAY_MS);
    expect(r.lobbySettings.share).toHaveBeenCalledWith(JSON.stringify(DEFAULTS));
  });

  it('only the host clears the last game’s suggestions', () => {
    const clearWishes = vi.fn();
    const handoff = { wishes: { ben: 'anitune' }, clearWishes };
    renderHook(() => useLobbySettings(room(false, DEFAULTS, { handoff }), DEFAULTS, DEFAULTS));
    expect(clearWishes).not.toHaveBeenCalled();
    renderHook(() => useLobbySettings(room(true, DEFAULTS, { handoff }), DEFAULTS, DEFAULTS));
    expect(clearWishes).toHaveBeenCalledTimes(1);
  });

  it('keeps a suggestion made in the lobby itself', () => {
    const clearWishes = vi.fn();
    const at = (wishes) => room(true, DEFAULTS, { handoff: { wishes, clearWishes } });
    const { rerender } = renderHook((p) => useLobbySettings(p.r, DEFAULTS, DEFAULTS), { initialProps: { r: at({}) } });
    rerender({ r: at({ ben: 'anitune' }) });
    expect(clearWishes).not.toHaveBeenCalled();
  });
});
