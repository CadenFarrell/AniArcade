import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, LOCAL_ENTRY_STYLES, LOCAL_RACE_STYLES, POOLS } from './prefs';
import { MODES } from './modes';
import { mergePrefs } from '../../shared/utils/gamePrefs';

describe('AniFrame prefs', () => {
  it('defaults to choices the card offers', () => {
    expect(MODES.map((m) => m.id)).toContain(DEFAULT_PREFS.mode);
    expect(POOLS.map((p) => p.id)).toContain(DEFAULT_PREFS.pool);
    expect(LOCAL_RACE_STYLES.map((s) => s.id)).toContain(DEFAULT_PREFS.localRace);
    expect(LOCAL_ENTRY_STYLES.map((s) => s.id)).toContain(DEFAULT_PREFS.localEntry);
  });

  it('keeps the spoiler guard on, and drops a saved value of the wrong type', () => {
    expect(DEFAULT_PREFS.laterSeasons).toBe(false);
    expect(mergePrefs({ laterSeasons: 'yes', roundSize: 12 }, DEFAULT_PREFS)).toEqual({ ...DEFAULT_PREFS, roundSize: 12 });
  });
});
