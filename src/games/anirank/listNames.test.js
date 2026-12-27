import { describe, expect, it } from 'vitest';
import { AXES, customAxis, getAxis, isOpinion } from './axes';
import { nameIdeas } from './listNames';
import { MAX_LIST_NAME_LEN } from './tiers';

const year = 2026;
const best = getAxis('best');

describe('nameIdeas', () => {
  it('has short enough ideas for every question, in both formats', () => {
    for (const axis of AXES.filter(isOpinion)) {
      for (const format of ['tiers', 'duel']) {
        const ideas = nameIdeas({ axis, format, year });
        expect(ideas.length).toBeGreaterThan(1);
        expect(ideas.length).toBeLessThanOrEqual(4);
        for (const name of ideas) expect(name.length).toBeLessThanOrEqual(MAX_LIST_NAME_LEN);
      }
    }
  });

  it('narrows as you type, the ones that start with it first', () => {
    expect(nameIdeas({ axis: best, year, typed: 'best' })).toEqual(['Best shows', 'Best of 2026']);
    expect(nameIdeas({ axis: best, year, typed: 'sh' })).toEqual(['Best shows', 'Comfort shows']);
    expect(nameIdeas({ axis: best, year, typed: 'zz' })).toEqual([]);
  });

  it('goes away once the name is one of them', () => {
    expect(nameIdeas({ axis: best, year, typed: 'all-time' })).toEqual([]);
  });

  it('leaves out names the player already used', () => {
    expect(nameIdeas({ axis: best, year, taken: ['ALL-TIME '] })).not.toContain('All-time');
  });

  it('offers a written prompt as its own name, cut to fit', () => {
    const axis = customAxis({ id: 'c1', custom: true, items: 'shows', text: 'most likely to steal your food and then lie about it' });
    const [name, ...rest] = nameIdeas({ axis, year });
    expect(rest).toEqual([]);
    expect(name).toMatch(/^Most likely to steal/);
    expect(name.length).toBeLessThanOrEqual(MAX_LIST_NAME_LEN);
  });
});
