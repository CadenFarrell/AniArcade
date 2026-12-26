import { describe, expect, it } from 'vitest';
import {
  COVER_PREFIX, STILL_PREFIX, decodeIndex, decodeShowFile, encodeShow, expandStill, showFor, spread, stillsFrom,
  stillsToDeal, withSeason,
} from './stillsFormat';

const ep = (n, title = `Title ${n}`, hash = `h${n}`) => ({
  title: `Episode ${n} - ${title}`,
  thumbnail: `${STILL_PREFIX}spire1-tmb/${hash}_full.jpg`,
  site: 'Crunchyroll',
});

describe('stillsFrom', () => {
  it('keeps one frame an episode, by number, with the prefix stripped', () => {
    const out = stillsFrom([ep(2), ep(1), { ...ep(1), site: 'Hidive' }]);
    expect(out).toEqual([[1, 'Title 1', 'spire1-tmb/h1_full.jpg'], [2, 'Title 2', 'spire1-tmb/h2_full.jpg']]);
  });

  it('drops a season’s last two episodes once it has six or more (the spoiler guard)', () => {
    const out = stillsFrom([1, 2, 3, 4, 5, 6, 7, 8].map((n) => ep(n)));
    expect(out.map(([n]) => n)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('leaves a short season whole, where two episodes would be most of it', () => {
    expect(stillsFrom([1, 2, 3].map((n) => ep(n))).map(([n]) => n)).toEqual([1, 2, 3]);
  });

  it('spreads a long season across at most `max` frames, first and last kept', () => {
    const out = stillsFrom(Array.from({ length: 50 }, (_, i) => ep(i + 1)), { max: 5 });
    expect(out.map(([n]) => n)).toEqual([1, 13, 25, 36, 48]);
  });

  it('keeps an unparsed title as a frame with no episode, only when nothing is numbered', () => {
    const odd = { title: 'Special', thumbnail: `${STILL_PREFIX}x.jpg` };
    expect(stillsFrom([odd])).toEqual([[0, '', 'x.jpg']]);
    expect(stillsFrom([odd, ep(1)]).map(([n]) => n)).toEqual([1]);
  });

  it('ignores entries with no image and a bare-number title', () => {
    expect(stillsFrom([{ title: 'Episode 1 - A' }, ep(2, '2')])).toEqual([[2, '', 'spire1-tmb/h2_full.jpg']]);
  });
});

describe('spread', () => {
  it('returns a short list untouched', () => {
    expect(spread([1, 2], 5)).toEqual([1, 2]);
  });
});

describe('the index', () => {
  it('round-trips a show, dropping an alt that repeats the title', () => {
    const row = encodeShow({ file: 16498, title: 'Attack on Titan', alt: 'Attack on Titan', year: 2013, popularity: 900, rank: 1, cover: `${COVER_PREFIX}a.jpg` });
    expect(row).toEqual([16498, 'Attack on Titan', null, 2013, 900, 1, 'a.jpg']);
    const index = decodeIndex({ shows: { 'attack on titan': row }, aliases: { 'shingeki no kyojin': 'attack on titan' } });
    expect(showFor(index, 'attack on titan')).toMatchObject({ file: '16498', title: 'Attack on Titan', alt: null, year: 2013, cover: `${COVER_PREFIX}a.jpg` });
    expect(showFor(index, 'shingeki no kyojin')?.key).toBe('attack on titan');
    expect(showFor(index, 'nothing')).toBeNull();
  });

  it('reads missing numbers as unknown, never 0, and drops malformed rows and dangling aliases', () => {
    const index = decodeIndex({ shows: { a: [1, 'A'], b: ['x'], c: 'nope' }, aliases: { z: 'b', y: 'a' } });
    expect([...index.shows.keys()]).toEqual(['a']);
    expect(index.shows.get('a')).toMatchObject({ year: null, popularity: null, rank: null, cover: null });
    expect([...index.aliases]).toEqual([['y', 'a']]);
  });
});

describe('a show file', () => {
  it('expands paths, keeps whole links whole, and splits first and later seasons', () => {
    const file = decodeShowFile({ f: [[1, 'One', 'a.jpg'], [0, '', 'https://other.cdn/b.jpg'], 'junk'], l: [[3, 'Three', 'c.jpg']] });
    expect(file.first).toEqual([
      { n: 1, title: 'One', season: null, url: expandStill('a.jpg') },
      { n: null, title: null, season: null, url: 'https://other.cdn/b.jpg' },
    ]);
    expect(stillsToDeal(file)).toHaveLength(3);
    expect(stillsToDeal(null)).toEqual([]);
  });

  it('carries each frame’s season, and keeps to known ones when the season counts', () => {
    const file = decodeShowFile({ f: [withSeason([1, 'One', 'a.jpg'], 1)], l: [withSeason([3, 'Three', 'c.jpg'], 2), withSeason([1, 'OVA', 'd.jpg'], null)] });
    expect(stillsToDeal(file).map((s) => s.season)).toEqual([1, 2, null]);
    expect(stillsToDeal(file, { numbered: true }).map((s) => s.season)).toEqual([1, 2]);
    // A show with no numbered frame still deals.
    expect(stillsToDeal(decodeShowFile({ f: [[1, 'One', 'a.jpg']] }), { numbered: true })).toHaveLength(1);
  });
});
