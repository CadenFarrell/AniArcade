// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TimerBar from './TimerBar';

// jsdom has no Web Animations, so the call is what is checked.
let animate;
beforeEach(() => {
  animate = vi.fn(() => ({ cancel: vi.fn() }));
  Element.prototype.animate = animate;
});
afterEach(() => { cleanup(); delete Element.prototype.animate; vi.unstubAllGlobals(); });

// How much of the bar is showing at each end of a glide, in percent.
const shown = () => animate.mock.calls.map(([frames]) => frames.map((f) => 100 + parseFloat(f.transform.slice('translateX('.length))));

describe('TimerBar', () => {
  it('glides to where the next second will find it, and to empty on the last', () => {
    const { rerender } = render(<TimerBar secondsLeft={10} fraction={0} />);
    rerender(<TimerBar secondsLeft={1} fraction={0.9} />);
    const [first, last] = shown();
    expect(first).toEqual([100, 90]);
    expect(last[0]).toBeCloseTo(10);
    expect(last[1]).toBe(0);
  });

  it('starts a new clock full, with nothing left of the old glide', () => {
    const { rerender } = render(<TimerBar secondsLeft={2} fraction={0.8} />);
    rerender(<TimerBar secondsLeft={10} fraction={0} />);
    expect(animate.mock.results[0].value.cancel).toHaveBeenCalled();
    expect(shown()[1][0]).toBe(100);
  });

  it('stays put when exact, paused or finished, and under reduced motion', () => {
    render(<TimerBar secondsLeft={5} fraction={0.5} exact />);
    render(<TimerBar secondsLeft={5} fraction={0.5} paused />);
    render(<TimerBar secondsLeft={0} fraction={1} />);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(<TimerBar secondsLeft={5} fraction={0.5} />);
    expect(animate).not.toHaveBeenCalled();
  });
});
