import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SOUND_NAMES, isSoundMuted, playCue, playSound, prefetchSounds, setSoundMuted, soundSupported,
} from './sound';
import MORE from './moreSounds';

// The engine's contract with every component test in the repo: under node (and
// jsdom) there is no Web Audio, and pressing a Button must then do nothing at
// all — no fetch, no throw.
describe('sound without Web Audio', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setSoundMuted(false);
  });

  it('reports itself unsupported', () => {
    expect(soundSupported()).toBe(false);
  });

  it('never fetches and never throws', () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    prefetchSounds();
    expect(() => playSound('tap')).not.toThrow();
    expect(() => playSound('no-such-sound')).not.toThrow();
    expect(() => playCue('correct')).not.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('remembers the mute flag it is given', () => {
    setSoundMuted(true);
    expect(isSoundMuted()).toBe(true);
    setSoundMuted(0);
    expect(isSoundMuted()).toBe(false);
  });
});

// Everything a browser would play goes through here: the later list arriving, the pitch, the mute.
describe('sound with Web Audio', () => {
  it('plays a name from the later list, at its pitch, and nothing when muted', async () => {
    vi.resetModules();
    const made = [];
    const gains = [];
    const node = () => ({ gain: {}, playbackRate: {}, connect: (to) => to, start: vi.fn() });
    vi.stubGlobal('window', { AudioContext: class {
      state = 'running';
      decodeAudioData = async () => ({});
      createBufferSource() { const n = node(); made.push(n); return n; }
      createGain() { const n = node(); gains.push(n); return n; }
    } });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
    const s = await import('./sound');
    s.prefetchSounds();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledWith('/sounds/win.mp3'));
    s.playCue('hop', 1.4);
    await new Promise((r) => { setTimeout(r, 5); });
    expect(made).toHaveLength(0); // no press yet, so no context
    s.playSound('hop', 1.4);
    await vi.waitFor(() => expect(made).toHaveLength(1));
    expect(made[0].playbackRate.value).toBe(1.4);
    const full = gains.at(-1).gain.value;
    const { setSettings } = await import('./settings');
    setSettings({ effects: 0.5 });
    s.playSound('hop');
    await vi.waitFor(() => expect(made).toHaveLength(2));
    expect(gains.at(-1).gain.value).toBeCloseTo(full / 4);
    setSettings({ effects: 1 });
    s.setSoundMuted(true);
    s.playSound('win');
    await new Promise((r) => { setTimeout(r, 5); });
    expect(made).toHaveLength(2);
    vi.unstubAllGlobals();
  });
});

// A name with no file is a sound that silently never plays — the engine treats a
// 404 as silence, by design, so nothing else would ever say so.
describe('sound files', () => {
  it.each([...SOUND_NAMES, ...Object.keys(MORE)])('%s has its file in public/sounds', (name) => {
    expect(existsSync(new URL(`../../../public/sounds/${name}.mp3`, import.meta.url))).toBe(true);
  });
});
