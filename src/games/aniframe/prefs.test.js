import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, LOCAL_ENTRY_STYLES, LOCAL_RACE_STYLES, POOLS, SEASON_MODES } from './prefs';
import { MODES } from './modes';
import { mergePrefs } from '../../shared/utils/gamePrefs';

describe('AniFrame prefs', () => {
  it('defaults to choices the card offers', () => {
    expect(MODES.map((m) => m.id)).toContain(DEFAULT_PREFS.mode);
    expect(POOLS.map((p) => p.id)).toContain(DEFAULT_PREFS.pool);
    expect(LOCAL_RACE_STYLES.map((s) => s.id)).toContain(DEFAULT_PREFS.localRace);
    expect(LOCAL_ENTRY_STYLES.map((s) => s.id)).toContain(DEFAULT_PREFS.localEntry);
    expect(SEASON_MODES.map((s) => s.id)).toContain(DEFAULT_PREFS.seasonMode);
  });

  it('asks for the show only until told otherwise, and drops the old spoiler switch', () => {
    expect(DEFAULT_PREFS.seasonMode).toBe('off');
    expect(mergePrefs({ laterSeasons: false, seasonMode: 3, roundSize: 12 }, DEFAULT_PREFS)).toEqual({ ...DEFAULT_PREFS, roundSize: 12 });
  });
});
