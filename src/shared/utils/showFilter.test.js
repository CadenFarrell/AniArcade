import { describe, it, expect } from 'vitest';
import {
  cleanShowsOff, countOn, showKey, showKeysOf, showsWithCharacters, tableShows, withoutShows,
} from './showFilter';

const char = (name) => ({ id: name, name, role: 'MAIN' });
const show = (title, chars = [], extra = {}) => ({ id: title, title, characters: chars.map(char), ...extra });
const mia = {
  id: 'mia', name: 'Mia',
  animeList: [
    show('Attack on Titan', ['Eren']),
    show('Attack on Titan Season 2', ['Reiner']),
    show('Frieren', ['Fern'], { coverImageUrl: 'https://x/frieren.jpg' }),
  ],
};
const leo = { id: 'leo', name: 'Leo', animeList: [show('Frieren', ['Stark']), show('Bocchi the Rock!', ['Hitori'])] };

describe('withoutShows', () => {
  it('takes a switched-off franchise off every list, every season of it', () => {
    const [m, l] = withoutShows([mia, leo], [showKey('Attack on Titan')]);
    expect(m.animeList.map((a) => a.title)).toEqual(['Frieren']);
    // Untouched lists come back as the same object, so memos do not churn.
    expect(l).toBe(leo);
  });

  it('keeps every player, so "shared" still counts the whole table', () => {
    const out = withoutShows([mia, leo], [showKey('Frieren'), showKey('Bocchi the Rock!')]);
    expect(out).toHaveLength(2);
    expect(out[1].animeList).toEqual([]);
  });

  it('hands the same array back when nothing is off', () => {
    const players = [mia, leo];
    expect(withoutShows(players, [])).toBe(players);
    expect(withoutShows(players, undefined)).toBe(players);
  });
});

describe('cleanShowsOff', () => {
  // RTDB drops an empty array and can hand one back index-keyed; mergePrefs only
  // checks that a saved value IS an array.
  it('repairs whatever a room or a saved blob hands back', () => {
    expect(cleanShowsOff(undefined)).toEqual([]);
    expect(cleanShowsOff(null)).toEqual([]);
    expect(cleanShowsOff({ 0: 'a', 1: 'b' })).toEqual(['a', 'b']);
    expect(cleanShowsOff(['a', 'a', '', 3, null, 'b'])).toEqual(['a', 'b']);
  });
});

describe('tableShows', () => {
  it('is one row per franchise, titled by its shortest title, with its owners', () => {
    const rows = tableShows([mia, leo]);
    expect(rows.map((r) => r.title)).toEqual(['Attack on Titan', 'Bocchi the Rock!', 'Frieren']);
    const frieren = rows.find((r) => r.title === 'Frieren');
    expect(frieren.owners).toEqual(['Mia', 'Leo']);
    expect(frieren.imageUrl).toBe('https://x/frieren.jpg');
  });

  it('counts how many rows a pick leaves on, ignoring keys nobody here has', () => {
    const rows = tableShows([mia, leo]);
    expect(countOn(rows, [])).toBe(3);
    expect(countOn(rows, [showKey('Frieren'), 'some show nobody here has'])).toBe(2);
  });
});

describe('showKeysOf', () => {
  it('folds seasons into one key and drops blanks', () => {
    expect(showKeysOf(['Attack on Titan', 'Attack on Titan Season 2', '', null, 'Frieren']))
      .toEqual([showKey('Attack on Titan'), showKey('Frieren')]);
  });
});

describe('showsWithCharacters', () => {
  it('names every show whose cast holds one of the characters', () => {
    const both = { id: 'zoe', name: 'Zoe', animeList: [show('Bocchi the Rock!', ['Fern'])] };
    expect(showsWithCharacters([mia, leo, both], ['fern']).sort())
      .toEqual([showKey('Bocchi the Rock!'), showKey('Frieren')].sort());
  });

  it('is empty for no characters', () => {
    expect(showsWithCharacters([mia, leo], [])).toEqual([]);
  });
});
