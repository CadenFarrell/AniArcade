import { describe, expect, it } from 'vitest';
import {
  MAX_CUSTOM, chooseBoards, customSet, dealtBoardIds, normalizeBoard, parseAnswers, playableBoards,
  roomBoards, seatBoards,
} from './boards';
import { dealGame } from './deal';
import { answersFor, reasonMatches } from './connections';
import { cardPool } from './utils/pool';

// A seeded rng, so every failure is a replay.
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const card = (k) => ({ key: k, name: `Name ${k}`, series: `Show ${k}`, imageUrl: `https://img.test/${k}.jpg` });
const oddBoard = (over = {}) => ({
  id: 'b1', mode: 'odd', author: 'Ada', cards: ['a', 'b', 'c', 'd', 'e', 'z'].map(card), odd: 'z',
  sentence: 'All have eaten a Devil Fruit', answers: ['devil fruit'], ...over,
});
const groupsBoard = (over = {}) => {
  const keys = Array.from({ length: 16 }, (_, i) => `k${i}`);
  return {
    id: 'g1', mode: 'groups', author: 'ada', cards: keys.map(card),
    groups: [0, 1, 2, 3].map((g) => ({ keys: keys.slice(g * 4, g * 4 + 4), sentence: `Link ${g}`, answers: [`link ${g}`] })),
    ...over,
  };
};

describe('normalizeBoard', () => {
  it('keeps a whole odd-one-out board and folds its author and answers', () => {
    const b = normalizeBoard(oddBoard({ answers: ['Devil  Fruit!'] }));
    expect(b).toMatchObject({ mode: 'odd', author: 'ada', odd: 'z', answers: ['devil fruit'] });
    expect(b.cards).toHaveLength(6);
  });

  it('refuses a board the deal could not play', () => {
    expect(normalizeBoard(oddBoard({ odd: 'nope' }))).toBeNull();
    expect(normalizeBoard(oddBoard({ sentence: '   ' }))).toBeNull();
    expect(normalizeBoard(oddBoard({ cards: ['a', 'b', 'c', 'z'].map(card) }))).toBeNull();
    expect(normalizeBoard(oddBoard({ cards: ['a', 'a', 'b', 'c', 'd', 'z'].map(card) }))).toBeNull();
    expect(normalizeBoard(null)).toBeNull();
  });

  it('keeps a groups board only when its four groups use every card once', () => {
    expect(normalizeBoard(groupsBoard())).toMatchObject({ mode: 'groups' });
    const g = groupsBoard();
    g.groups[3].keys = [...g.groups[0].keys];
    expect(normalizeBoard(g)).toBeNull();
    const short = groupsBoard();
    short.groups[1].keys = short.groups[1].keys.slice(0, 3);
    expect(normalizeBoard(short)).toBeNull();
  });

  // RTDB hands an array back as an object keyed by index.
  it('repairs a board that came back from the room as objects', () => {
    const b = oddBoard();
    const asObject = { ...b, cards: Object.fromEntries(b.cards.map((c, i) => [i, c])), answers: { 0: 'devil fruit' } };
    expect(normalizeBoard(asObject)).toEqual(normalizeBoard(b));
  });
});

describe('parseAnswers', () => {
  it('splits on commas, folds and drops blanks and repeats', () => {
    expect(parseAnswers('Devil Fruit, , devil fruit,Gomu')).toEqual(['devil fruit', 'gomu']);
    expect(parseAnswers('')).toEqual([]);
  });
});

describe('who made it', () => {
  const players = [{ id: 'p1', name: 'Ada' }, { id: 'p2', name: 'Ben' }];

  it('matches a board to its maker by folded name', () => {
    const [b] = seatBoards([normalizeBoard(oddBoard())], players);
    expect(b.authorId).toBe('p1');
    expect(seatBoards([normalizeBoard(oddBoard({ author: 'Cy' }))], players)[0].authorId).toBeNull();
  });

  it('deals a board only when somebody other than its maker can play it', () => {
    const b = { ...normalizeBoard(oddBoard()), authorId: 'p1' };
    expect(playableBoards([b], 'odd', ['p1'])).toEqual([]);
    expect(playableBoards([b], 'odd', ['p1', 'p2'])).toHaveLength(1);
    expect(playableBoards([b], 'groups', ['p1', 'p2'])).toEqual([]);
  });

  it('online, credits a published board to the seat that published it, if still here', () => {
    const b = normalizeBoard(oddBoard());
    const out = roomBoards([b], 'host', { p2: [b], gone: [b], host: [b] }, ['host', 'p2']);
    expect(out.map((x) => x.authorId)).toEqual(['host', 'p2']);
  });
});

describe('dealing custom boards', () => {
  const show = (i) => ({
    id: `s${i}`, title: `Show ${i}`, studio: ['MAPPA', 'Bones', 'Madhouse', 'Kyoto Animation'][i % 4],
    seasonYear: 2010 + (i % 5), source: ['MANGA', 'LIGHT_NOVEL', 'ORIGINAL'][i % 3], format: 'TV',
    characters: [{ id: `c${i}`, name: `Hero ${i}`, role: 'Main', gender: 'Male', imageUrl: `https://img.test/${i}.jpg`, genres: ['Action'], favourites: 100 + i }],
  });
  const players = [
    { id: 'ada', name: 'Ada', animeList: Array.from({ length: 40 }, (_, i) => show(i)) },
    { id: 'ben', name: 'Ben', animeList: [] },
  ];
  const SETTINGS = { rounds: 6, cards: 6, reasons: true, sharedOnly: false, mode: 'odd' };
  const board = { ...normalizeBoard(oddBoard()), authorId: 'ada' };

  it('leaves the deal alone with boards off', () => {
    const res = dealGame(players, SETTINGS, null, seeded(3), { boards: [board] });
    expect(res.deal.sets.some((s) => s.custom)).toBe(false);
  });

  it('mixes a board into a normal match, keeping its length', () => {
    const res = dealGame(players, { ...SETTINGS, customBoards: 'mix' }, null, seeded(3), { boards: [board] });
    expect(res.deal.sets).toHaveLength(6);
    const custom = res.deal.sets.filter((s) => s.custom);
    expect(custom).toHaveLength(1);
    expect(custom[0]).toMatchObject({ authorId: 'ada', odd: 'z', sentence: board.sentence, boardId: 'b1' });
    expect(dealtBoardIds(res.deal)).toEqual(['b1']);
  });

  it('plays nothing but boards with "only", and says so when there are none', () => {
    const res = dealGame(players, { ...SETTINGS, customBoards: 'only' }, null, seeded(3), { boards: [board] });
    expect(res.deal.sets).toHaveLength(1);
    expect(res.deal.customOnly).toBe(true);
    const none = dealGame(players, { ...SETTINGS, customBoards: 'only' }, null, seeded(3), { boards: [] });
    expect(none.error).toMatch(/your boards/i);
    expect(none.custom).toBe(true);
  });

  it('caps a boards-only match at the round range', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ ...board, id: `b${i}` }));
    const res = dealGame(players, { ...SETTINGS, customBoards: 'only' }, null, seeded(3), { boards: many });
    expect(res.deal.sets).toHaveLength(MAX_CUSTOM.odd);
  });

  it('plays the least recently played boards first', () => {
    const boards = ['x', 'y', 'z'].map((id) => ({ ...board, id }));
    const picked = chooseBoards(boards, 1, seeded(9), new Set(['x', 'y']));
    expect(picked.map((b) => b.id)).toEqual(['z']);
  });

  it('offers decoys from the cards’ facts, or types the reason when there are none', () => {
    const poolByKey = new Map(cardPool(players, {}, null).map((c) => [c.key, c]));
    const keys = [...poolByKey.keys()].slice(0, 6);
    const known = normalizeBoard(oddBoard({ cards: keys.map((k) => ({ ...poolByKey.get(k), key: k })), odd: keys[5] }));
    const withDecoys = customSet(known, { reasonsOn: true, style: 'choose', poolByKey, rng: seeded(4) });
    expect(withDecoys.style).toBe('choose');
    expect(withDecoys.reasons).toHaveLength(4);
    expect(withDecoys.reasons[withDecoys.reason]).toBe(known.sentence);
    // Characters on nobody's list: no facts, no decoys, so the reason is typed.
    const blind = customSet(normalizeBoard(oddBoard()), { reasonsOn: true, style: 'choose', poolByKey, rng: seeded(4) });
    expect(blind.style).toBe('type');
    expect(blind.reasons).toEqual([]);
    expect(blind.answers).toEqual(['devil fruit']);
  });
});

describe('typed reasons: the key words', () => {
  it('builds answers per kind', () => {
    expect(answersFor('studio', { key: 'mappa', label: 'MAPPA' })).toEqual(['mappa']);
    expect(answersFor('year', { key: '2019', label: '2019' })).toEqual(['2019']);
    expect(answersFor('source', { key: 'LIGHT_NOVEL', label: 'Light novel' })).toContain('light novel');
    expect(answersFor('show', { key: 'x', label: 'Attack on Titan' })).toEqual(['attack on titan', 'attack', 'titan']);
    expect(answersFor('va', { key: 'k', label: 'Kana Hanazawa' })).toContain('hanazawa');
    expect(answersFor('gender', { key: 'female', label: 'Female' })).toEqual([]);
  });

  it('matches whole words however they were typed, and never the kind alone', () => {
    expect(reasonMatches("They're ALL Mappa!!", ['mappa'])).toBe(true);
    expect(reasonMatches('animated by Kyoto Animation', ['kyoto animation'])).toBe(true);
    expect(reasonMatches('same studio', ['mappa'])).toBe(false);
    expect(reasonMatches('kiln', ['ln'])).toBe(false);
    expect(reasonMatches('', ['mappa'])).toBe(false);
    expect(reasonMatches('Shōnen', ['shonen'])).toBe(true);
    expect(reasonMatches('all light novels', ['light novel'])).toBe(true);
  });

  it('deals a typed match with answers and no sentences on offer', () => {
    const players = [{ id: 'ada', name: 'Ada', animeList: Array.from({ length: 40 }, (_, i) => ({
      id: `s${i}`, title: `Show ${i}`, studio: ['MAPPA', 'Bones', 'Madhouse', 'Kyoto Animation'][i % 4],
      seasonYear: 2010 + (i % 5), source: ['MANGA', 'LIGHT_NOVEL', 'ORIGINAL'][i % 3], format: 'TV',
      characters: [{ id: `c${i}`, name: `Hero ${i}`, role: 'Main', gender: 'Male', imageUrl: `https://img.test/${i}.jpg`, genres: ['Action'], favourites: 1 }],
    })) }];
    const { deal } = dealGame(players, { rounds: 4, cards: 6, reasons: true, reasonStyle: 'type' }, null, seeded(2));
    expect(deal.reasonStyle).toBe('type');
    for (const s of deal.sets) {
      expect(s.style).toBe('type');
      expect(s.reasons).toEqual([]);
      expect(s.answers.length).toBeGreaterThan(0);
      expect(reasonMatches(s.sentence, s.answers)).toBe(true);
    }
  });
});
