import { describe, expect, it } from 'vitest';
import { ACT_SECONDS, CHOICES_RANGE, DEFAULT_PREFS, KINDS, cleanPrefs, kindsOf } from './prefs';
import { mergePrefs } from '../../shared/utils/gamePrefs';

describe('AniAct prefs', () => {
  it('defaults inside what the card offers', () => {
    expect(ACT_SECONDS).toContain(DEFAULT_PREFS.actSeconds);
    expect(kindsOf(DEFAULT_PREFS)).toEqual(KINDS);
  });

  it('drops a wrong type and brings a stray value back into range', () => {
    expect(mergePrefs({ sounds: 'yes', moves: false }, DEFAULT_PREFS)).toEqual({ ...DEFAULT_PREFS, moves: false });
    expect(cleanPrefs({ actSeconds: 7, choices: 99 })).toMatchObject({ actSeconds: DEFAULT_PREFS.actSeconds, choices: CHOICES_RANGE.max });
  });

  it('never loads with nothing to act', () => {
    expect(kindsOf(cleanPrefs({ characters: false, shows: false, moves: false }))).toEqual(KINDS);
    expect(kindsOf(cleanPrefs({ characters: false, shows: false, moves: true }))).toEqual(['moves']);
  });
});
