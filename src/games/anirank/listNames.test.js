import { describe, expect, it } from 'vitest';
import { AXES, customAxis, getAxis, isOpinion } from './axes';
import { nameIdea } from './listNames';
import { MAX_LIST_NAME_LEN } from './tiers';

const year = 2026;
const best = getAxis('best');

describe('nameIdea', () => {
  it('has a short enough name for every question, in both formats', () => {
    for (const axis of AXES.filter(isOpinion)) {
      for (const format of ['tiers', 'duel']) {
        const name = nameIdea({ axis, format, year });
        expect(name).toBeTruthy();
        expect(name.length).toBeLessThanOrEqual(MAX_LIST_NAME_LEN);
      }
    }
  });

  it('finishes what is typed, and stops when nothing starts that way', () => {
    expect(nameIdea({ axis: best, year })).toBe('All-time');
    expect(nameIdea({ axis: best, year, typed: 'be' })).toBe('Best shows');
    expect(nameIdea({ axis: best, year, typed: 'best o' })).toBe('Best of 2026');
    expect(nameIdea({ axis: best, year, typed: 'shows' })).toBe(null);
    expect(nameIdea({ axis: best, year, typed: 'all-time' })).toBe(null);
  });

  it('skips names the player already used', () => {
    expect(nameIdea({ axis: best, year, taken: ['ALL-TIME '] })).toBe('Best shows');
  });

  it('offers a written prompt as its own name, cut to fit', () => {
    const axis = customAxis({ id: 'c1', custom: true, items: 'shows', text: 'most likely to steal your food and then lie about it' });
    const name = nameIdea({ axis, year });
    expect(name).toMatch(/^Most likely to steal/);
    expect(name.length).toBeLessThanOrEqual(MAX_LIST_NAME_LEN);
  });
});
