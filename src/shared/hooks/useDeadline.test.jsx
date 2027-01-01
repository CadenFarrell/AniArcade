// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDeadline } from './useDeadline';

const START = 1_000_000;
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(START); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const pass = (ms) => act(() => { vi.advanceTimersByTime(ms); });

// Every render is a redraw of the whole round, so they are what is counted.
function clock(deadlineAt, options) {
  let renders = 0;
  const hook = renderHook(({ at, opts }) => { renders += 1; return useDeadline(at, opts); }, {
    initialProps: { at: deadlineAt, opts: options },
  });
  return { ...hook, redraws: () => { const n = renders; renders = 0; return n; } };
}

describe('useDeadline', () => {
  it('redraws once a second, not ten times', () => {
    const c = clock(START + 10_000, { windowMs: 10_000 });
    c.redraws();
    // In small steps: one `act` over the whole wait would merge the redraws.
    for (let i = 0; i < 50; i++) pass(100);
    expect(c.redraws()).toBe(5);
    expect(c.result.current).toMatchObject({ secondsLeft: 5, fraction: 0.5, expired: false });
  });

  it('wakes as each whole second passes, whenever it started', () => {
    const c = clock(START + 2400);
    expect(c.result.current.secondsLeft).toBe(3);
    pass(400);
    expect(c.result.current.secondsLeft).toBe(2);
    pass(1000);
    expect(c.result.current.secondsLeft).toBe(1);
  });

  it('expires on the deadline, not at the next tick, and then stops', () => {
    const c = clock(START + 1250);
    pass(1249);
    expect(c.result.current.expired).toBe(false);
    pass(1);
    expect(c.result.current).toMatchObject({ expired: true, secondsLeft: 0 });
    c.redraws();
    pass(10_000);
    expect(c.redraws()).toBe(0);
  });

  it('expires by the server\'s clock', () => {
    const c = clock(START + 3000, { offsetMs: 500 });
    pass(2499);
    expect(c.result.current.expired).toBe(false);
    pass(1);
    expect(c.result.current.expired).toBe(true);
  });

  it('follows a deadline that changes, and starts again after one that passed', () => {
    const c = clock(START + 2000);
    pass(2000);
    expect(c.result.current.expired).toBe(true);
    c.rerender({ at: START + 7000 });
    expect(c.result.current).toMatchObject({ expired: false, secondsLeft: 5 });
    pass(5000);
    expect(c.result.current.expired).toBe(true);
  });

  it('is right the moment a hidden tab comes back', () => {
    const c = clock(START + 60_000);
    // The time moves with no timer firing, as in a throttled tab.
    vi.setSystemTime(START + 42_300);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(c.result.current.secondsLeft).toBe(18);
    pass(700);
    expect(c.result.current.secondsLeft).toBe(17);
  });

  it('never shows more than its window, for a clock set a little ahead', () => {
    const c = clock(START + 11_200, { windowMs: 10_000 });
    expect(c.result.current).toMatchObject({ secondsLeft: 10, fraction: 0, expired: false });
    pass(1200);
    expect(c.result.current.secondsLeft).toBe(10);
    pass(9999);
    expect(c.result.current.expired).toBe(false);
    pass(1);
    expect(c.result.current.expired).toBe(true);
  });

  it('keeps a faster beat for a screen that asks for one', () => {
    const c = clock(START + 10_000, { windowMs: 10_000, tickMs: 100 });
    pass(300);
    expect(c.result.current.fraction).toBeCloseTo(0.03);
  });

  it('never runs without a deadline', () => {
    const c = clock(null);
    c.redraws();
    pass(5000);
    expect(c.redraws()).toBe(0);
    expect(c.result.current).toMatchObject({ expired: false, secondsLeft: 0 });
  });
});
