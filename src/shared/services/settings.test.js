import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS, buzzForTurn, canBuzz, effectsLevel, normalizeSettings, setSettings, settings, songLevel, subscribeSettings,
} from './settings';

afterEach(() => {
  setSettings(DEFAULT_SETTINGS);
  vi.unstubAllGlobals();
});

describe('settings', () => {
  it('reads anything stored as something usable', () => {
    for (const raw of [null, 'x', [], { effects: 'loud', text: 'huge', buzz: 1, offline: 'yes' }]) {
      expect(normalizeSettings(raw)).toEqual(DEFAULT_SETTINGS);
    }
    expect(normalizeSettings({ effects: 4, song: -1, animations: false, text: 'larger', offline: true, old: 1 }))
      .toEqual({ effects: 1, song: 0, buzz: false, animations: false, text: 'larger', offline: true });
  });

  it('tells its readers, and gives the sliders a curve that is full at full', () => {
    const heard = vi.fn();
    const stop = subscribeSettings(heard);
    expect([effectsLevel(), songLevel()]).toEqual([1, 1]);
    setSettings({ effects: 0.5, song: 0 });
    expect([effectsLevel(), songLevel(), settings().text]).toEqual([0.25, 0, 'normal']);
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
  });

  it('buzzes only when asked to, and offers it only on something you hold', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    buzzForTurn();
    expect(vibrate).not.toHaveBeenCalled();
    setSettings({ buzz: true });
    buzzForTurn();
    expect(vibrate).toHaveBeenCalledTimes(1);
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    expect(canBuzz()).toBe(false);
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    expect(canBuzz()).toBe(true);
    vi.stubGlobal('navigator', {});
    expect(canBuzz()).toBe(false);
    expect(buzzForTurn).not.toThrow();
  });
});
