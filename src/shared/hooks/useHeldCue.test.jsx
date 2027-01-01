// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/sound', () => ({ playCue: vi.fn() }));
const { playCue } = await import('../services/sound');
const { useHeldCue } = await import('./useStepCues');

beforeEach(() => playCue.mockClear());

describe('useHeldCue', () => {
  it('waits as long as it is told, and is dropped with its screen', () => {
    vi.useFakeTimers();
    const run = () => renderHook(({ k }) => useHeldCue('turn', k, () => 900), { initialProps: { k: 'a' } });
    run();
    vi.advanceTimersByTime(899);
    expect(playCue).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(playCue.mock.calls).toEqual([['turn']]);
    run().unmount();
    vi.advanceTimersByTime(2000);
    expect(playCue).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('plays at once when there is nothing to wait for', () => {
    renderHook(() => useHeldCue('turn', 'a', () => 0));
    expect(playCue).toHaveBeenCalledTimes(1);
  });

  it('plays each new key once, and nothing for null', () => {
    const { rerender } = renderHook(({ k }) => useHeldCue('turn', k, () => 0), { initialProps: { k: null } });
    expect(playCue).not.toHaveBeenCalled();
    for (const k of ['a', 'a', null, 'a', 'b']) rerender({ k });
    expect(playCue).toHaveBeenCalledTimes(2);
  });
});
