import { describe, it, expect } from 'vitest';
import { coverageFalls, coverageOf, needsRefetch, nextPackVersion, overlayStats } from './factRefresh';

const at = (s) => Date.parse(s);

describe('needsRefetch', () => {
  const ended = (year, month, day) => ({ status: 'FINISHED', endDate: { year, month, day } });

  it('leaves alone a show that had long finished when it was fetched', () => {
    expect(needsRefetch(ended(2013, 9, 29), at('2026-09-08'))).toBe(false);
  });
  it('asks again for one still airing, or that finished since or just before', () => {
    expect(needsRefetch({ status: 'RELEASING' }, at('2026-12-30'))).toBe(true);
    expect(needsRefetch(ended(2026, 12, 20), at('2026-09-08'))).toBe(true);
    expect(needsRefetch(ended(2026, 9, 1), at('2026-09-08'))).toBe(true);
  });
  it('reads a year alone as the end of it, and no date or no answer as settled', () => {
    expect(needsRefetch(ended(2026), at('2026-09-08'))).toBe(true);
    expect(needsRefetch({ status: 'FINISHED', endDate: null }, at('2026-09-08'))).toBe(false);
    expect(needsRefetch(undefined, at('2026-09-08'))).toBe(false);
  });
});

describe('overlayStats', () => {
  const media = {
    id: 1, title: { romaji: 'Show' }, popularity: 10, averageScore: 80, favourites: 5,
    characters: { edges: [{ role: 'MAIN', node: { id: 7, name: { full: 'A' }, favourites: 1 } }, { role: 'MAIN', node: { id: 8, favourites: 2 } }] },
  };
  it('moves the numbers and nothing else', () => {
    const out = overlayStats(media, { popularity: 20, averageScore: 81, favourites: 6, characters: { edges: [{ node: { id: 7, favourites: 9 } }, { node: { id: 99, favourites: 3 } }] } });
    expect(out).toEqual({
      ...media, popularity: 20, averageScore: 81, favourites: 6,
      characters: { edges: [{ role: 'MAIN', node: { id: 7, name: { full: 'A' }, favourites: 9 } }, media.characters.edges[1]] },
    });
  });
  it('keeps the old answer where the fresh one has nothing', () => {
    expect(overlayStats(media, { averageScore: null })).toEqual(media);
    expect(overlayStats(media, undefined)).toBe(media);
  });
});

it('numbers the next pack from the live one', () => {
  expect(nextPackVersion('pack-v8.json')).toBe(9);
  expect(nextPackVersion(undefined)).toBe(1);
});

describe('coverage', () => {
  const pack = (n, studios) => ({
    shows: Object.fromEntries(Array.from({ length: n }, (_, i) => [`s${i}`, i < studios ? { studio: 'X' } : {}])),
    characters: {},
  });
  it('passes a small fall and stops a big one, by field too', () => {
    const before = coverageOf(pack(100, 100));
    expect(coverageFalls(before, coverageOf(pack(95, 95)))).toEqual([]);
    expect(coverageFalls(before, coverageOf(pack(100, 90)))).toEqual([{ what: 'shows.studio', before: 100, after: 90 }]);
    expect(coverageFalls(before, coverageOf(pack(100, 0)))).toEqual([{ what: 'shows.studio', before: 100, after: 0 }]);
  });
});
