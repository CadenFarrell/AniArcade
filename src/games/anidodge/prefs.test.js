import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, LIVES_OPTIONS, PROMPT_OPTIONS, SECONDS_OPTIONS, promptMode } from './prefs';
import { MODES } from './rules';
import { mergePrefs } from '../../shared/utils/gamePrefs';

describe('AniDodge prefs', () => {
  it('defaults to something the card can show', () => {
    expect(LIVES_OPTIONS).toContain(DEFAULT_PREFS.lives);
    expect(SECONDS_OPTIONS).toContain(DEFAULT_PREFS.seconds);
    expect(PROMPT_OPTIONS.map((o) => o.id)).toContain(DEFAULT_PREFS.prompts);
  });

  it('offers every prompt source the rules know, once each', () => {
    expect(PROMPT_OPTIONS.map((o) => o.id).sort()).toEqual(Object.values(MODES).sort());
  });

  it('drops a saved value of the wrong type, and never remembers a judge', () => {
    expect(mergePrefs({ lives: 'lots', seconds: 45 }, DEFAULT_PREFS)).toEqual({ ...DEFAULT_PREFS, seconds: 45 });
    expect(mergePrefs({ judge: 'ann' }, DEFAULT_PREFS)).toEqual(DEFAULT_PREFS);
  });

  it('reads an unknown prompt source as the ladder', () => {
    expect(promptMode({ prompts: 'pick' })).toBe(MODES.PICK);
    expect(promptMode({ prompts: 'vote' })).toBe(MODES.LADDER);
    expect(promptMode(null)).toBe(MODES.LADDER);
  });
});
