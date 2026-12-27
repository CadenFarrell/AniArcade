import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HISTORY_KEY } from '../shared/utils/history';
import { markRecordTipSeen, readRecordTip } from './recordTip';

// Node has no localStorage (howToSeen.test.js's stand-in).
function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

const played = () => localStorage.setItem(HISTORY_KEY, JSON.stringify({ caden: [{ at: 1, game: 'aniguess' }], ayu: [] }));

describe('recordTip', () => {
  it('waits for the profile’s own first finished game', () => {
    expect(readRecordTip('caden')).toBe(false);
    played();
    expect(readRecordTip('caden')).toBe(true);
    expect(readRecordTip('ayu')).toBe(false);
    expect(readRecordTip(null)).toBe(false);
  });

  it('never comes back once seen', () => {
    played();
    markRecordTipSeen();
    expect(readRecordTip('caden')).toBe(false);
  });

  it('says nothing over a corrupt history, or storage that throws', () => {
    localStorage.setItem(HISTORY_KEY, '{not json');
    expect(readRecordTip('caden')).toBe(false);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
    });
    expect(readRecordTip('caden')).toBe(false);
    expect(() => markRecordTipSeen()).not.toThrow();
    vi.restoreAllMocks();
  });
});
