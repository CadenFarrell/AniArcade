import { afterEach, describe, expect, it, vi } from 'vitest';
import { AWAY_MS, TITLE_KEY, markTitleSeen, readTitleSeen } from './titleSeen';

const store = (values = {}) => vi.stubGlobal('sessionStorage', {
  getItem: (key) => values[key] ?? null,
  setItem: (key, value) => { values[key] = value; },
});
afterEach(() => vi.unstubAllGlobals());

const NOON = Date.UTC(2026, 11, 31, 12);

describe('whether this tab is past the start screen', () => {
  it('is for half an hour after the last touch, and then is not', () => {
    store();
    expect(readTitleSeen(NOON)).toBe(false);
    markTitleSeen(NOON);
    expect(readTitleSeen(NOON + AWAY_MS - 1)).toBe(true);
    expect(readTitleSeen(NOON + AWAY_MS)).toBe(false);
  });

  it('reads the flag older tabs hold as long ago', () => {
    store({ [TITLE_KEY]: '1' });
    expect(readTitleSeen(NOON)).toBe(false);
  });

  it('shows the start screen, never crashes, where storage is blocked', () => {
    const blocked = () => { throw new Error('blocked'); };
    vi.stubGlobal('sessionStorage', { getItem: blocked, setItem: blocked });
    markTitleSeen(NOON);
    expect(readTitleSeen(NOON)).toBe(false);
  });
});
