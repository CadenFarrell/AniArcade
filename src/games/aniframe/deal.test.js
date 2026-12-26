import { describe, expect, it } from 'vitest';
import { dealOrder, frameKey, framePool, makeQuestion, suggestionPool, withLookalikes } from './deal';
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
    const q = makeQuestion(entry, file, { rng: fixed(0.4) });
    expect(q.stillUrl).toBe(`${STILL_PREFIX}b.jpg`);
    expect(q.episode).toEqual({ n: 2, title: 'It Didn’t Have to Be Magic' });
    expect(q.focus.x).toBeGreaterThanOrEqual(0.2);
    expect(q.focus.x).toBeLessThanOrEqual(0.8);
  });

  it('deals every season, and prefers a frame whose season is known when it counts', () => {
    const mixed = decodeShowFile({ f: [[1, 'One', 'a.jpg']], l: [[30, 'Later', 'c.jpg', 2]] });
    expect(makeQuestion(entry, mixed, { rng: fixed(0) }).season).toBeNull();
    expect(makeQuestion(entry, mixed, { rng: fixed(0.99) }).season).toBe(2);
    expect(makeQuestion(entry, mixed, { numbered: true, rng: fixed(0) }).season).toBe(2);
    expect(makeQuestion(entry, decodeShowFile({}))).toBeNull();
  });

  it('repeats no frame until the show runs out, then takes the one seen longest ago', () => {
    let seen = [];
    const dealt = [];
    for (let i = 0; i < 6; i++) {
      const key = frameKey(makeQuestion(entry, file, { seen: new Set(seen) }));
      dealt.push(key);
      seen = [key, ...seen.filter((k) => k !== key)];
    }
    expect(new Set(dealt.slice(0, 3)).size).toBe(3);
    expect(dealt.slice(3)).toEqual(dealt.slice(0, 3));
  });
});

describe('dealing', () => {
  it('puts shows dealt lately after the rest, the longest ago first', () => {
    const pool = ['a', 'b', 'c', 'd'].map((key) => ({ key }));
    const keys = dealOrder(pool, { recent: new Set(['a', 'b', 'c']) }).map((e) => e.key);
    expect(keys).toEqual(['d', 'c', 'b', 'a']);
    expect(dealOrder(pool)).toHaveLength(4);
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
