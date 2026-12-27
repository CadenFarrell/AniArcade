import { describe, expect, it } from 'vitest';
import { AXES, normalizeCustomPrompt } from './axes';
import { modeLines, modeSummary } from './modeSummary';

describe('modeSummary', () => {
  it('says whose taste, and that it moves round the table', () => {
    expect(modeSummary({ axis: 'best', rounds: 3 }))
      .toBe('3 rounds. Rank 10 shows, Best → Worst, the way one player would. A different player each round.');
    expect(modeSummary({ axis: 'best', rounds: 1 })).not.toContain('different player');
  });

  it('says a fact round’s measure and which end is first', () => {
    expect(modeSummary({ axis: 'year', rounds: 1 })).toBe('1 round. Rank 10 shows by release date, newest first.');
    expect(modeSummary({ axis: 'rated', rounds: 0, popular: true, scoring: false }))
      .toBe('Rounds until you stop. Rank 10 well-known shows by AniList score, highest first. No points.');
  });

  it('puts a written prompt in the sentence', () => {
    const axis = normalizeCustomPrompt({ text: 'most likely to steal your food', items: 'characters' });
    expect(modeSummary({ axis, rounds: 2 })).toContain('10 characters by most likely to steal your food, the way');
  });

  it('gives a guest one fact a line', () => {
    expect(modeLines({ axis: 'best', rounds: 3 })).toEqual([
      ['Rank', '10 shows'], ['In order of', 'Best → Worst'], ['Whose order', 'A different player’s each round'],
    ]);
    expect(modeLines({ axis: 'year', rounds: 1, popular: true })).toEqual([
      ['Rank', '10 well-known shows'], ['In order of', 'Release date'], ['Top of the list', 'Newest'],
    ]);
    expect(modeLines({ axis: 'best', format: 'tiers' })).toEqual([]);
  });

  it('has a line for every mode and format', () => {
    for (const { id } of AXES) {
      for (const format of ['round', 'tiers', 'ranked', 'duel']) {
        for (const online of [true, false]) {
          expect(modeSummary({ axis: id, format, online, rounds: 3 })).not.toMatch(/undefined|null|NaN/);
        }
      }
    }
  });
});
