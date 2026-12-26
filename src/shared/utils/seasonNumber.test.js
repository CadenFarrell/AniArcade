import { describe, expect, it } from 'vitest';
import { episodesBefore, seasonNumbers, statedSeason } from './seasonNumber';

let nextId = 0;
const m = (title, year, extra = {}) => ({ id: ++nextId, titles: [title], format: 'TV', startDate: { year, month: 1, day: 1 }, episodes: 12, ...extra });
const numbers = (list, overrides) => { const out = seasonNumbers(list, overrides); return list.map((x) => out.get(x.id)); };

describe('statedSeason', () => {
  it.each([
    ['Attack on Titan Season 3 Part 2', 3], ['Haikyu!! 2nd Season', 2], ['Overlord IV', 4], ['Mob Psycho 100 II', 2],
    ['Dr. STONE Second Season', 2], ['Mob Psycho 100', null], ['Vivy', null], ['Haikyu!! To the Top', null],
  ])('%s', (title, season) => expect(statedSeason(title)).toBe(season));
});

describe('seasonNumbers', () => {
  it('counts parts with their season and the final season as the next one', () => {
    expect(numbers([
      m('Attack on Titan', 2013), m('Attack on Titan Season 2', 2017), m('Attack on Titan Season 3', 2018),
      m('Attack on Titan Season 3 Part 2', 2019), m('Attack on Titan Final Season', 2020), m('Attack on Titan Final Season Part 2', 2022),
    ])).toEqual([1, 2, 3, 3, 4, 4]);
  });

  it('counts unnumbered seasons by air date, whatever order they arrive in', () => {
    expect(numbers([m('Haikyu!! To the Top', 2020), m('Haikyu!!', 2014), m('Haikyu!! 2nd Season', 2015), m('Haikyu!! 3rd Season', 2016)]))
      .toEqual([4, 1, 2, 3]);
    expect(numbers([m('Spy x Family', 2022), m('Spy x Family Cour 2', 2022.5)])).toEqual([1, 1]);
  });

  it('gives an OVA or special no season, and does not count it', () => {
    expect(numbers([m('Show', 2010), m('Show OVA', 2011, { format: 'OVA' }), m('Show Again', 2012)])).toEqual([1, null, 2]);
  });

  it('numbers nothing in a show with a long run', () => {
    expect(numbers([m('Naruto', 2002, { episodes: 220 }), m('Naruto Shippuden', 2007, { episodes: 500 })])).toEqual([null, null]);
  });

  it('takes a hand correction over everything, and counts on from it', () => {
    const list = [m('Slayer', 2019), m('Slayer Train Arc', 2021), m('Slayer Village Arc', 2023)];
    expect(numbers(list, { [list[1].id]: 1 })).toEqual([1, 1, 2]);
  });
});

describe('episodesBefore', () => {
  it('carries the count on through a season’s parts, and starts over with the next season', () => {
    const list = [m('Show', 2018), m('Show Part 2', 2019), m('Show Season 2', 2020)];
    const before = episodesBefore(list, seasonNumbers(list));
    expect(list.map((x) => before.get(x.id))).toEqual([0, 12, 0]);
  });
});
