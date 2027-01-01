// @vitest-environment jsdom
// The sounds of a change of scene and of Surprise me: each once, and in place of a click.
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

vi.mock('../shared/services/sound', () => ({ playCue: vi.fn(), playSound: vi.fn() }));
import { playCue, playSound } from '../shared/services/sound';
import SceneGhost from './SceneGhost';
import { HOPS_MS, LAND_MS, runSurprise } from './surpriseRun';
import { USUAL } from './useWipe';

const game = { id: 'anitune', title: 'AniTune', accent: 'blue' };
const box = { left: 10, top: 100, width: 150, height: 200, bottom: 300, right: 160 };
const place = (name, value) => {
  const el = document.createElement('div');
  el.setAttribute(name, value);
  el.getBoundingClientRect = () => box;
  document.body.append(el);
};
const scene = (kind) => render(
  <StrictMode><div data-wipe=""><SceneGhost scene={{ kind, game, character: null }} {...USUAL} /></div></StrictMode>,
);
const lightsUp = () => act(() => {
  document.querySelector('[data-wipe]').dispatchEvent(new Event('lightsup'));
  vi.advanceTimersByTime(2000);
});
const all = () => [...playSound.mock.calls, ...playCue.mock.calls].map(([n]) => n);

beforeEach(() => {
  vi.useFakeTimers();
  playCue.mockClear();
  playSound.mockClear();
  Element.prototype.animate = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete Element.prototype.animate;
  document.body.innerHTML = '';
  localStorage.clear();
});

describe('a change of scene', () => {
  it('turns the lights off, then whooshes as the tile flies', () => {
    place('data-tile', 'anitune');
    place('data-cover', '');
    scene('open');
    expect(all()).toEqual(['lights']);
    lightsUp();
    expect(all()).toEqual(['lights', 'whoosh']);
  });

  it('does not whoosh when nothing flies', () => {
    place('data-tile', 'anitune');
    scene('open');
    lightsUp();
    expect(all()).toEqual(['lights']);
  });

  it('has one sound of its own on the way home, wherever it left from', () => {
    place('data-tile', 'anitune');
    scene('close');
    expect(all()).toEqual([]);
    lightsUp();
    expect(all()).toEqual(['home']);
  });

  it('hums on the way in, then blips a few times as the menu lights up, though the start screen has gone', () => {
    const { rerender } = scene('enter');
    act(() => vi.advanceTimersByTime(1000));
    rerender(<StrictMode><div data-wipe="" /></StrictMode>);
    expect(all()).toEqual(['hum']);
    playCue.mockClear();
    lightsUp();
    expect(all()).toEqual(['blip', 'blip', 'blip', 'blip']);
    const rates = playCue.mock.calls.map(([, rate]) => rate);
    expect(rates).toEqual([...new Set(rates)].sort((x, y) => x - y));
  });
});

describe('surprise me', () => {
  const games = ['a', 'b', 'c'].map((id) => ({ id, available: true, players: { min: 1 } }));
  const run = () => runSurprise({ games, players: 2, setLit: vi.fn(), onLand: vi.fn(), onPick: vi.fn() });

  it('climbs as it slows, then one ta-da, over before the game opens', () => {
    run();
    vi.advanceTimersByTime(5000);
    const calls = playSound.mock.calls;
    expect(calls.map(([n]) => n)).toEqual([...HOPS_MS.map(() => 'hop'), 'tada']);
    const rates = calls.slice(0, -1).map(([, rate]) => rate);
    expect(rates).toEqual([...rates].sort((x, y) => x - y));
    expect(new Set(rates).size).toBe(rates.length);
    expect(LAND_MS).toBeGreaterThan(680); // tada.mp3
  });

  it('stops with the light, and is silent with reduced motion', () => {
    const timers = run();
    vi.advanceTimersByTime(100);
    timers.forEach(clearTimeout);
    vi.advanceTimersByTime(5000);
    expect(playSound).toHaveBeenCalledTimes(2);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    run();
    vi.advanceTimersByTime(5000);
    expect(playSound).toHaveBeenCalledTimes(2);
  });
});
