import { describe, expect, it } from 'vitest';
import { dealOrder, framePool, makeQuestion, suggestionPool, withLookalikes } from './deal';
import { decodeIndex, decodeShowFile, STILL_PREFIX } from '../../shared/utils/stillsFormat';

const index = decodeIndex({
  shows: {
    'frieren: beyond journey’s end': [1, 'Frieren: Beyond Journey’s End', 'Sousou no Frieren', 2023, 900000, 1, null],
    'attack on titan': [2, 'Attack on Titan', 'Shingeki no Kyojin', 2013, 3000000, 2, null],
    mushishi: [3, 'Mushishi', null, 2005, 200000, 3, null],
  },
  aliases: { 'shingeki no kyojin': 'attack on titan' },
});
const file = decodeShowFile({
  f: [[1, 'The Journey’s End', 'a.jpg'], [2, 'It Didn’t Have to Be Magic', 'b.jpg']],
  l: [[30, 'Later', 'c.jpg']],
});
const fixed = (v) => () => v;

const player = (id, titles) => ({ id, name: id, animeList: titles.map((title) => ({ title })) });

describe('framePool', () => {
  it('our lists: only listed shows with frames, under the player’s own title', () => {
    const players = [player('a', ['Shingeki no Kyojin', 'Bleach']), player('b', ['Shingeki no Kyojin'])];
    const pool = framePool(players, { pool: 'lists', sharedOnly: true }, index);
    expect(pool).toHaveLength(1);
    expect(pool[0]).toMatchObject({ key: 'attack on titan', animeTitle: 'Shingeki no Kyojin', displayTitle: 'Attack on Titan' });
    expect(pool[0].owners.sort()).toEqual(['a', 'b']);
  });

  it('our lists: the show picker leaves shows out', () => {
    const players = [player('a', ['Mushishi', 'Attack on Titan'])];
    const pool = framePool(players, { pool: 'lists', showsOff: ['mushishi'] }, index);
    expect(pool.map((e) => e.key)).toEqual(['attack on titan']);
  });

  it('any popular show: the whole pack, with list owners still named', () => {
    const pool = framePool([player('a', ['Mushishi'])], { pool: 'popular' }, index);
    expect(pool).toHaveLength(3);
    expect(pool.find((e) => e.key === 'mushishi').owners).toEqual(['a']);
    expect(framePool([], { pool: 'popular', yearFrom: 2010, yearTo: 2020 }, index).map((e) => e.key)).toEqual(['attack on titan']);
  });

  it('is empty without a pack', () => {
    expect(framePool([player('a', ['Mushishi'])], { pool: 'popular' }, null)).toEqual([]);
  });
});

describe('makeQuestion', () => {
  const entry = { key: 'mushishi', file: '3', animeTitle: 'Mushishi', displayTitle: 'Mushishi', owners: [] };

  it('draws a frame and a focal point in the middle of the picture', () => {
    const q = makeQuestion(entry, file, { rng: fixed(0.99) });
    expect(q.stillUrl).toBe(`${STILL_PREFIX}b.jpg`);
    expect(q.episode).toEqual({ n: 2, title: 'It Didn’t Have to Be Magic' });
    expect(q.focus.x).toBeGreaterThanOrEqual(0.2);
    expect(q.focus.x).toBeLessThanOrEqual(0.8);
  });

  it('keeps later seasons behind the spoiler setting', () => {
    const lateOnly = decodeShowFile({ l: [[30, 'Later', 'c.jpg']] });
    expect(makeQuestion(entry, lateOnly)).toBeNull();
    expect(makeQuestion(entry, lateOnly, { laterSeasons: true }).episode.n).toBe(30);
  });
});

describe('dealing', () => {
  it('pushes recent shows out while enough fresh ones are left', () => {
    const pool = [{ key: 'a' }, { key: 'b' }, { key: 'c' }];
    expect(dealOrder(pool, { recent: new Set(['a']), count: 2 }).map((e) => e.key).sort()).toEqual(['b', 'c']);
    expect(dealOrder(pool, { recent: new Set(['a', 'b']), count: 2 })).toHaveLength(3);
  });

  it('suggests every show in the pack and on the lists, once each', () => {
    const out = suggestionPool([player('a', ['Mushishi', 'Bleach'])], index);
    expect(out.map((s) => s.animeTitle)).toEqual(['Mushishi', 'Bleach', 'Frieren: Beyond Journey’s End', 'Attack on Titan']);
  });

  it('stamps each question with its lookalikes', () => {
    const pool = framePool([], { pool: 'popular' }, index);
    const q = makeQuestion(pool[0], file, { rng: fixed(0) });
    expect(Array.isArray(withLookalikes([q], pool)[0].lookalikes)).toBe(true);
  });
});
