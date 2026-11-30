import { describe, expect, it } from 'vitest';
import {
  BOARDS_RANGE, CARDS_RANGE, CUSTOM_BOARDS, DEFAULT_PREFS, MODES, REASON_STYLES, ROUNDS_RANGE,
} from './prefs';
import { mergePrefs } from '../../shared/utils/gamePrefs';

describe('AniOut prefs', () => {
  it('defaults inside the ranges the card offers', () => {
    expect(DEFAULT_PREFS.rounds).toBeGreaterThanOrEqual(ROUNDS_RANGE.min);
    expect(DEFAULT_PREFS.rounds).toBeLessThanOrEqual(ROUNDS_RANGE.max);
    expect(DEFAULT_PREFS.cards).toBeGreaterThanOrEqual(CARDS_RANGE.min);
    expect(DEFAULT_PREFS.cards).toBeLessThanOrEqual(CARDS_RANGE.max);
    expect(DEFAULT_PREFS.boards).toBeGreaterThanOrEqual(BOARDS_RANGE.min);
    expect(DEFAULT_PREFS.boards).toBeLessThanOrEqual(BOARDS_RANGE.max);
    // Odd one out stays the default: a saved table that never opened the card
    // keeps the game it knows.
    expect(DEFAULT_PREFS.mode).toBe('odd');
    expect(MODES).toContain(DEFAULT_PREFS.mode);
  });

  // Both new options default to the game a saved table already knows.
  it('defaults to choosing reasons and to no custom boards', () => {
    expect(REASON_STYLES).toContain(DEFAULT_PREFS.reasonStyle);
    expect(DEFAULT_PREFS.reasonStyle).toBe('choose');
    expect(CUSTOM_BOARDS).toContain(DEFAULT_PREFS.customBoards);
    expect(DEFAULT_PREFS.customBoards).toBe('off');
  });

  it('drops a saved value of the wrong type', () => {
    expect(mergePrefs({ rounds: 'lots', reasons: 'yes', sharedOnly: true }, DEFAULT_PREFS))
      .toEqual({ ...DEFAULT_PREFS, sharedOnly: true });
  });
});
