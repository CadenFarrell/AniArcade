import { describe, expect, it } from 'vitest';
import { ROOTED_MIN, answersFor, buildIndex, categoriesFor, categoryText, judgeName } from './answers';
import { dealGame, dealtKeys, openCategories } from './deal';
import { indexPack } from '../../shared/utils/facts';

const char = (name, role = 'Main') => ({ id: name, name, role, gender: 'Male', genres: ['Action'] });
const show = (title, studio, year, cast) => ({ id: title, title, studio, seasonYear: year, characters: cast.map((c) => char(...[].concat(c))) });

const NARUTO = show('Naruto', 'Pierrot', 2002, ['Naruto Uzumaki', 'Sasuke Uchiha', 'Sakura Haruno', ['Kakashi Hatake', 'Supporting'], ['Itachi Uchiha', 'Supporting'], ['Jiraiya', 'Supporting']]);
const BLEACH = show('Bleach', 'Pierrot', 2004, ['Ichigo Kurosaki', 'Rukia Kuchiki', ['Byakuya Kuchiki', 'Supporting']]);
const JJK = show('Jujutsu Kaisen', 'MAPPA', 2020, ['Yuji Itadori', 'Megumi Fushiguro']);
const players = [{ id: 'ada', name: 'Ada', animeList: [NARUTO, BLEACH, JJK] }];

// The pack adds a show nobody imported and a character's other appearance.
const pack = indexPack({
  version: 5,
  shows: {
    'chainsaw man': { title: 'Chainsaw Man', studio: 'MAPPA', startYear: 2022, tags: ['Gore', 'Heterosexual'] },
    'frieren beyond journey s end': { title: "Frieren: Beyond Journey's End", studio: 'Madhouse', startYear: 2023 },
  },
  characters: { 'rock lee': { name: 'Rock Lee', appearsIn: ['naruto'] } },
});

const index = buildIndex(players, pack);
const CAST = { kind: 'cast', key: 'naruto', label: 'Naruto' };
const MAINS = { kind: 'mains', key: 'naruto', label: 'Naruto' };
const MAPPA = { kind: 'studio', key: 'mappa', label: 'MAPPA' };

describe('answersFor', () => {
  it('joins the lists and the pack', () => {
    expect([...answersFor(index, CAST).values()]).toContain('Rock Lee');
    expect([...answersFor(index, MAPPA).values()].sort()).toEqual(['Chainsaw Man', 'Jujutsu Kaisen']);
    expect(answersFor(index, MAINS).has('kakashi hatake')).toBe(false);
  });

  it('drops census tags', () => {
    expect(index.shows.get('chainsaw man').tags.has('heterosexual')).toBe(false);
  });
});

describe('judgeName', () => {
  it('takes a full name in either order, or a unique part of one', () => {
    expect(judgeName(index, CAST, 'Uzumaki Naruto')).toMatchObject({ verdict: 'right', key: 'naruto uzumaki' });
    expect(judgeName(index, CAST, 'kakashi')).toMatchObject({ verdict: 'right', label: 'Kakashi Hatake' });
  });

  it('will not guess between two people who share a word', () => {
    expect(judgeName(index, CAST, 'Uchiha').verdict).toBe('pending');
  });

  it('marks a known full name from another show wrong, and leaves strangers to the table', () => {
    expect(judgeName(index, CAST, 'Ichigo Kurosaki')).toMatchObject({ verdict: 'wrong', why: 'not in this show' });
    expect(judgeName(index, CAST, 'Ichigo').verdict).toBe('pending');
    expect(judgeName(index, CAST, 'Neji Hyuga').verdict).toBe('pending');
  });

  it('tells a supporting character from a main one', () => {
    expect(judgeName(index, MAINS, 'Kakashi Hatake')).toMatchObject({ verdict: 'wrong', why: 'not a main character' });
  });

  it('judges a known show on the category’s own fact', () => {
    expect(judgeName(index, MAPPA, 'chainsaw man').verdict).toBe('right');
    expect(judgeName(index, MAPPA, 'Bleach')).toMatchObject({ verdict: 'wrong', why: 'animated by Pierrot' });
    expect(judgeName(index, MAPPA, 'Frieren')).toMatchObject({ verdict: 'wrong', label: "Frieren: Beyond Journey's End" });
    expect(judgeName(index, MAPPA, 'Made Up Show').verdict).toBe('pending');
  });

  it('never says no on a tag, which the pack only keeps the top few of', () => {
    expect(judgeName(index, { kind: 'tag', key: 'gore', label: 'Gore' }, 'Bleach').verdict).toBe('pending');
  });
});

describe('categories and the deal', () => {
  it('offers only categories rooted in the table’s own shows, with enough answers', () => {
    const cats = categoriesFor(index);
    expect(cats.some((c) => c.kind === 'cast' && c.key === 'naruto')).toBe(true);
    // Chainsaw Man is in the pack, not on a list: no "characters from" it.
    expect(cats.some((c) => c.key === 'chainsaw man')).toBe(false);
    expect(categoryText({ kind: 'studio', label: 'MAPPA' })).toBe('anime animated by MAPPA');
  });

  it('says how many categories a small list holds rather than dealing short', () => {
    const res = dealGame(players, { rounds: 6, seconds: 60 }, pack, () => 0.5);
    expect(res.error).toMatch(/needs 6/);
    expect(res.found).toBeGreaterThan(0);
  });

  it('puts the categories this device dealt lately after the rest', () => {
    // Ten studios, so a second deal has fresh ones of every kind to reach for
    // (with three, a studio-heavy deal has to repeat one: the soft fallback).
    const big = Array.from({ length: 30 }, (_, i) => show(`Show ${i}`, `Studio ${i % 10}`, 2000 + (i % 4),
      Array.from({ length: 7 }, (__, j) => `Hero ${i}-${j}`)));
    const table = [{ id: 'ada', name: 'Ada', animeList: big }];
    const first = dealGame(table, { rounds: 4, seconds: 45 }, null, () => 0.3).deal;
    const recent = new Set(dealtKeys(first));
    const again = dealGame(table, { rounds: 4, seconds: 45 }, null, () => 0.3, { recent }).deal;
    expect(dealtKeys(again).some((k) => recent.has(k))).toBe(false);
  });

  it('deals distinct categories, never the same cast twice', () => {
    const big = Array.from({ length: 30 }, (_, i) => show(`Show ${i}`, `Studio ${i % 3}`, 2000 + (i % 4),
      Array.from({ length: 7 }, (__, j) => `Hero ${i}-${j}`)));
    const res = dealGame([{ id: 'ada', name: 'Ada', animeList: big }], { rounds: 8, seconds: 45 }, null, Math.random);
    expect(res.deal.cats).toHaveLength(8);
    expect(res.deal.namingMs).toBe(45_000);
    const ids = res.deal.cats.map((c) => `${c.kind}:${c.key}`);
    expect(new Set(ids).size).toBe(8);
    const casts = res.deal.cats.filter((c) => c.kind === 'cast' || c.kind === 'mains').map((c) => c.key);
    expect(new Set(casts).size).toBe(casts.length);
    res.deal.cats.slice(1).forEach((c, i) => {
      const kinds = new Set(res.deal.cats.map((x) => x.kind));
      if (kinds.size > 1) expect(c.kind).not.toBe(res.deal.cats[i].kind);
    });
  });
});

describe('the offers', () => {
  const big = Array.from({ length: 30 }, (_, i) => show(`Show ${i}`, `Studio ${i % 3}`, 2000 + (i % 4),
    Array.from({ length: 7 }, (__, j) => `Hero ${i}-${j}`)));
  const table = [{ id: 'ada', name: 'Ada', animeList: big }];

  it('gives each round three categories, none of them twice in the game', () => {
    const { deal } = dealGame(table, { rounds: 4, pick: 'three' }, null, Math.random);
    expect(deal.offers.map((o) => o.length)).toEqual([3, 3, 3, 3]);
    deal.offers.forEach((o, i) => expect(o[0]).toEqual(deal.cats[i]));
    const keys = deal.offers.flat().map((c) => (['cast', 'mains'].includes(c.kind) ? `show:${c.key}` : `${c.kind}:${c.key}`));
    expect(new Set(keys).size).toBe(12);
    expect(dealGame(table, { rounds: 4 }, null, Math.random).deal.offers).toBeUndefined();
  });

  it('offers fewer rather than failing on a list with just enough', () => {
    const { found } = dealGame(table, { rounds: 999 }, null, Math.random);
    const { deal } = dealGame(table, { rounds: found - 1, pick: 'any' }, null, Math.random);
    expect(deal.offers).toHaveLength(found - 1);
    expect(deal.offers.every((o) => o.length >= 1)).toBe(true);
  });

  it('opens every category but the played ones and the shows switched off', () => {
    const idx = buildIndex(table, null);
    const all = openCategories({ picked: {} }, {}, idx);
    const some = openCategories({ picked: { r0: { kind: 'cast', key: 'show 1' } } }, { showsOff: ['show 2'] }, idx);
    expect(all.some((c) => c.kind === 'cast' && c.key === 'show 1')).toBe(true);
    expect(some.some((c) => c.key === 'show 1' || c.key === 'show 2')).toBe(false);
  });
});

describe('hair and eye colours', () => {
  // Pack characters with looks: three pink-haired ones from the table's shows
  // (Naruto, Bleach), and outsiders from a show nobody imported.
  const looks = (hair, eyes) => ({ glasses: false, hair, eyes });
  const lookPack = indexPack({
    version: 7,
    shows: { 'chainsaw man': { title: 'Chainsaw Man', studio: 'MAPPA', startYear: 2022 } },
    characters: {
      'sakura haruno': { name: 'Sakura Haruno', appearsIn: ['naruto'], looks: looks(['pink'], ['green']) },
      'naruto uzumaki': { name: 'Naruto Uzumaki', appearsIn: ['naruto'], looks: looks(['blonde'], ['blue']) },
      'jiraiya': { name: 'Jiraiya', supportingIn: ['naruto'], looks: looks(['white'], ['black']) },
      'yachiru kusajishi': { name: 'Yachiru Kusajishi', supportingIn: ['bleach'], looks: looks(['pink'], ['red']) },
      'renji abarai': { name: 'Renji Abarai', supportingIn: ['bleach'], looks: looks(['red'], ['brown']) },
      'nanao ise': { name: 'Nanao Ise', supportingIn: ['bleach'], looks: looks(['black'], ['blue']) },
      ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`pink ${i}`, { name: `Pink ${i}`, appearsIn: ['chainsaw man'], looks: looks(['pink', 'red'], ['yellow']) }])),
    },
  });
  const lookIndex = buildIndex(players, lookPack);
  const PINK = { kind: 'hair', key: 'pink', label: 'pink hair' };

  it('answers from every character with the colour, either of two counting', () => {
    const pink = answersFor(lookIndex, PINK);
    expect(pink.has('sakura haruno')).toBe(true);
    expect(pink.has('pink 3')).toBe(true);
    expect(answersFor(lookIndex, { kind: 'hair', key: 'red' }).has('pink 3')).toBe(true);
    expect(categoryText(PINK)).toBe('characters with pink hair');
  });

  it('is dealt only when the table’s own shows hold enough of the colour', () => {
    const cats = categoriesFor(lookIndex);
    // Sakura and Yachiru are two from the lists: one short of ROOTED_MIN.
    expect(ROOTED_MIN).toBe(3);
    expect(cats.some((c) => c.kind === 'hair' && c.key === 'pink')).toBe(false);
    const more = indexPack({
      version: 7,
      shows: {},
      characters: { ...Object.fromEntries([...lookPack.characters]), 'ino yamanaka': { name: 'Ino Yamanaka', supportingIn: ['naruto'], looks: looks(['pink'], ['blue']) } },
    });
    const cat = categoriesFor(buildIndex(players, more)).find((c) => c.kind === 'hair' && c.key === 'pink');
    expect(cat).toMatchObject({ label: 'pink hair', owners: 1 });
    expect(cat.known).toBeGreaterThanOrEqual(11);
    // Switching off the shows behind it un-roots it.
    expect(categoriesFor(buildIndex(players, more), new Set(['naruto'])).some((c) => c.kind === 'hair' && c.key === 'pink')).toBe(false);
  });

  it('marks a clearly different colour wrong and leaves near colours and strangers to the table', () => {
    expect(judgeName(lookIndex, PINK, 'Sakura Haruno').verdict).toBe('right');
    expect(judgeName(lookIndex, PINK, 'Naruto Uzumaki')).toMatchObject({ verdict: 'wrong', why: 'has blonde hair' });
    expect(judgeName(lookIndex, PINK, 'Renji Abarai')).toMatchObject({ verdict: 'pending', key: 'renji abarai' });
    // On a list, but the pack has no looks for him.
    expect(judgeName(lookIndex, PINK, 'Ichigo Kurosaki').verdict).toBe('pending');
    expect(judgeName(lookIndex, { kind: 'eyes', key: 'green', label: 'green eyes' }, 'Nanao Ise'))
      .toMatchObject({ verdict: 'wrong', why: 'has blue eyes' });
  });
});
