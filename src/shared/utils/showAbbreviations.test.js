import { describe, expect, it } from 'vitest';
import { abbreviationRank, isAbbreviationOf, uniqueByAbbreviation } from './showAbbreviations';

const MTAMC = 'More Than a Married Couple, But Not Lovers';

describe('show abbreviations', () => {
  it.each([
    ['Attack on Titan Season 2', 'AoT'],
    ['Shingeki no Kyojin', 'snk'],
    ['Jujutsu Kaisen', 'jjk'],
    ['Boku no Hero Academia', 'bnha'],
    ['High School DxD', 'dxd'],
    ['Hunter × Hunter (2011)', 'hxh'],
    ['Mob Psycho 100', 'mp100'],
    ["Frieren: Beyond Journey's End", 'fbje'],
    [MTAMC, 'mtamc'],
  ])('%s is %s', (title, typed) => {
    expect(isAbbreviationOf(title, typed)).toBe(true);
  });

  it('suggests from three letters but answers only from four when cut short', () => {
    expect(abbreviationRank(MTAMC, 'mta')).toBe(1);
    expect(isAbbreviationOf(MTAMC, 'mta')).toBe(false);
  });

  it('suggests a two-word title by its two letters, but never answers with them', () => {
    expect(abbreviationRank('Tokyo Ghoul', 'tg')).toBe(1);
    expect(isAbbreviationOf('Tokyo Ghoul', 'tg')).toBe(false);
    expect(isAbbreviationOf('Black Clover', 'bc')).toBe(true);
  });

  it('refuses single letters, one-word titles and ordinary words', () => {
    expect(abbreviationRank('Attack on Titan', 'a')).toBe(0);
    expect(abbreviationRank('Naruto', 'nar')).toBe(0);
    expect(abbreviationRank('Attack on Titan', 'constructor')).toBe(0);
  });

  it('names one show, preferring the exact one, or none', () => {
    const shows = [['jh', 'Attack on Titan: Junior High'], ['aot', 'Attack on Titan']];
    expect(uniqueByAbbreviation('aot', shows).key).toBe('aot');
    expect(uniqueByAbbreviation('abc', [['x', 'Alpha Beta Club'], ['y', 'Angel Boy Cafe']])).toBeNull();
  });
});
