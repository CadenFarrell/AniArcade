// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import SceneGhost from './SceneGhost';
import { USUAL, useWipe } from './useWipe';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); document.body.innerHTML = ''; });

describe('useWipe', () => {
  it('swaps once, in the dark, and ignores a second press until it is over', () => {
    const { result } = renderHook(() => useWipe());
    const [first, second] = [vi.fn(), vi.fn()];
    act(() => { expect(result.current.wipe(first, { kind: 'open' })).toBe(true); });
    expect(result.current.wiping.scene.kind).toBe('open');
    expect(first).not.toHaveBeenCalled();
    act(() => { expect(result.current.wipe(second)).toBe(false); });
    act(() => vi.advanceTimersByTime(USUAL.swapMs));
    expect(first).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(USUAL.totalMs));
    expect(result.current.wiping).toBeNull();
    expect(second).not.toHaveBeenCalled();
    act(() => { expect(result.current.wipe(second)).toBe(true); });
  });

  it('swaps at once with no overlay under reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { result } = renderHook(() => useWipe());
    const swap = vi.fn();
    act(() => { result.current.wipe(swap, { kind: 'enter' }); });
    expect(swap).toHaveBeenCalledTimes(1);
    expect(result.current.wiping).toBeNull();
  });
});

describe('SceneGhost', () => {
  const box = { left: 10, top: 100, width: 150, height: 200, bottom: 300, right: 160 };
  const place = (attr) => {
    const el = document.createElement('div');
    el.setAttribute(...attr);
    el.getBoundingClientRect = () => box;
    document.body.append(el);
    return el;
  };
  const moves = [];
  beforeEach(() => {
    moves.length = 0;
    Element.prototype.animate = function animate(frames) { moves.push(frames); };
  });
  afterEach(() => { delete Element.prototype.animate; });
  const show = (kind) => render(
    <SceneGhost scene={{ kind, game: { id: 'anitune', title: 'AniTune', accent: 'blue' }, character: null }} {...USUAL} />,
  );
  const flights = () => moves.filter((frames) => frames[0].left && frames[0].transform);

  it('flies from the tile to the sign', () => {
    const tile = place(['data-tile', 'anitune']);
    show('open');
    tile.remove();
    place(['data-cover', '']).getBoundingClientRect = () => ({ ...box, left: 400 });
    act(() => vi.advanceTimersByTime(USUAL.totalMs));
    expect(flights()).toHaveLength(1);
    expect(flights()[0].map((f) => f.left)).toEqual(['10px', '400px']);
  });

  it('goes out quietly with nowhere to land, and does nothing with nowhere to start either', () => {
    place(['data-tile', 'anitune']);
    show('open');
    act(() => vi.advanceTimersByTime(USUAL.totalMs));
    expect(flights()).toHaveLength(0);
    expect(moves.at(-1).at(-1)).toEqual({ opacity: 0 });
    cleanup();
    document.body.innerHTML = '';
    moves.length = 0;
    show('open');
    act(() => vi.advanceTimersByTime(USUAL.totalMs));
    expect(moves).toHaveLength(0);
  });
});
