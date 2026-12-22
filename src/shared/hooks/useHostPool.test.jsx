// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { useHostPool } from './useHostPool';

afterEach(cleanup);
const room = (isHost, value) => ({ isHost, lobbyPool: { value, share: vi.fn() } });

describe('useHostPool', () => {
  it('gives a guest the host’s pool, never their own, and writes nothing', () => {
    const r = room(false, 'popular');
    expect(renderHook(() => useHostPool(r, 'lists')).result.current).toBe('popular');
    expect(r.lobbyPool.share).not.toHaveBeenCalled();
  });

  it('shares the host’s pool as it changes, and not when the room already has it', () => {
    const r = room(true, 'lists');
    const { rerender, result } = renderHook(({ pool }) => useHostPool(r, pool), { initialProps: { pool: 'lists' } });
    expect(r.lobbyPool.share).not.toHaveBeenCalled();
    rerender({ pool: 'popular' });
    expect(result.current).toBe('popular');
    expect(r.lobbyPool.share).toHaveBeenCalledExactlyOnceWith('popular');
  });

  it('a guest promoted to host shares their own', () => {
    const share = vi.fn();
    const { rerender } = renderHook((p) => useHostPool({ isHost: p.isHost, lobbyPool: { value: 'popular', share } }, 'lists'), { initialProps: { isHost: false } });
    rerender({ isHost: true });
    expect(share).toHaveBeenCalledWith('lists');
  });
});
