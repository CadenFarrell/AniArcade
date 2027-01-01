// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, renderHook } from '@testing-library/react';
import { useIdleTitle } from './useIdleTitle';
import { AWAY_MS, readTitleSeen } from './titleSeen';

beforeEach(() => { sessionStorage.clear(); vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const mount = (props) => {
  const onAway = vi.fn();
  renderHook(() => useIdleTitle({ seen: true, allowed: true, onAway, ...props }));
  return onAway;
};

describe('bringing the start screen back', () => {
  it('notices a tab left showing on a desk, once', () => {
    const onAway = mount();
    vi.advanceTimersByTime(AWAY_MS - 1000);
    expect(onAway).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(onAway).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5 * 60_000);
    expect(onAway).toHaveBeenCalledTimes(1);
  });

  it('counts from the last touch', () => {
    const onAway = mount();
    vi.advanceTimersByTime(AWAY_MS - 60_000);
    fireEvent.pointerDown(document.body);
    vi.advanceTimersByTime(AWAY_MS - 60_000);
    expect(onAway).not.toHaveBeenCalled();
  });

  // A laptop waking up: the clock has jumped and no timer has run yet.
  it('notices on the first touch when that comes before anything else', () => {
    const onAway = mount();
    vi.setSystemTime(Date.now() + AWAY_MS);
    fireEvent.pointerDown(document.body);
    expect(onAway).toHaveBeenCalledTimes(1);
  });

  it('leaves a game alone, and a start screen already up', () => {
    const inGame = mount({ allowed: false });
    const onTitle = mount({ seen: false });
    vi.advanceTimersByTime(AWAY_MS * 2);
    expect(inGame).not.toHaveBeenCalled();
    expect(onTitle).not.toHaveBeenCalled();
  });

  it('keeps the last touch for a refresh, but not from the start screen', () => {
    mount({ seen: false });
    fireEvent(window, new Event('pagehide'));
    expect(readTitleSeen()).toBe(false);
    cleanup();
    mount();
    fireEvent(window, new Event('pagehide'));
    expect(readTitleSeen()).toBe(true);
    vi.setSystemTime(Date.now() + AWAY_MS);
    expect(readTitleSeen()).toBe(false);
  });
});
