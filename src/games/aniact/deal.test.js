import { describe, expect, it } from 'vitest';
import { actPool, guessIndex, isRightGuess, offerCards } from './deal';
import { showKey } from '../../shared/utils/showFilter';

const char = (name, role = 'MAIN') => ({ id: name, name, role, imageUrl: `https://s4.anilist.co/${encodeURIComponent(name)}.jpg`, favourites: 5 });
const show = (title, names = []) => ({ id: title, title, coverImageUrl: `https://s4.anilist.co/${encodeURIComponent(title)}.png`, characters: names });
const mia = { id: 'mia', name: 'Mia', animeList: [
  show('Naruto', [char('Naruto Uzumaki'), char('Sasuke Uchiha'), char('Itachi Uchiha', 'SUPPORTING')]),
  show('Death Note', [char('Light Yagami')]),
] };
const leo = { id: 'leo', name: 'Leo', animeList: [show('Naruto: Shippuden', [char('Naruto Uzumaki')]), show('Death Parade', [char('Decim')])] };
const zed = { id: 'zed', name: 'Zed', animeList: [] };
const seeded = (s = 7) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const cardFor = (key) => actPool([mia, leo]).find((c) => c.card.key === key).card;

describe('AniAct pool', () => {
  it('holds characters, shows and the moves of shows on a list', () => {
    const kinds = new Set(actPool([mia, leo]).map((c) => c.card.kind));
    expect(kinds).toEqual(new Set(['characters', 'shows', 'moves']));
    const ids = actPool([mia]).map((c) => c.card.key);
    expect(ids).toContain('m:rasengan');
    expect(ids).toContain('m:potato-chip');
    expect(ids).not.toContain('m:kamehameha');
  });

  it('drops a switched-off show with its characters and its moves', () => {
    const pool = actPool([mia], { showsOff: [showKey('Naruto')] }).map((c) => c.card.key);
    expect(pool).not.toContain('m:rasengan');
    expect(pool).not.toContain('c:naruto uzumaki');
    expect(pool).toContain('m:write-name');
  });
});

describe('AniAct offer', () => {
  it('offers one of each kind, the shared ones first', () => {
    for (let s = 1; s < 30; s++) {
      const offer = offerCards([mia, leo], 'mia', ['leo'], { count: 3 }, seeded(s));
      expect(new Set(offer.map((c) => c.kind)).size).toBe(3);
      expect(offer.find((c) => c.kind === 'characters').name).toBe('Naruto Uzumaki');
    }
  });

  it('fills from the other kinds when one is empty or off', () => {
    const bare = { ...leo, animeList: [show('Nobody Knows This', [char('A Person'), char('B Person')])] };
    const offer = offerCards([bare], 'leo', [], { count: 3 }, seeded());
    expect(offer).toHaveLength(3);
    expect(offer.some((c) => c.kind === 'moves')).toBe(false);
    expect(offerCards([mia], 'mia', [], { count: 3, kinds: ['moves'] }, seeded()).every((c) => c.kind === 'moves')).toBe(true);
  });

  it('never repeats a used card, and still deals an actor with no list', () => {
    const offer = offerCards([mia, zed], 'zed', ['mia'], { count: 3, used: ['s:naruto'] }, seeded());
    expect(offer).toHaveLength(3);
    expect(offer.map((c) => c.key)).not.toContain('s:naruto');
  });

  it('reaches a card dealt lately last', () => {
    const recent = new Set(['s:naruto']);
    const offer = offerCards([mia], 'mia', [], { count: 1, kinds: ['shows'], recent }, seeded());
    expect(offer[0].key).toBe('s:death note');
  });
});

describe('AniAct judge', () => {
  const index = guessIndex([mia, leo]);
  it('grades a character by the shared name rules', () => {
    const sasuke = cardFor('c:sasuke uchiha');
    expect(isRightGuess(index, sasuke, 'sasuke')).toBe(true);
    expect(isRightGuess(index, sasuke, 'Uchiha Sasuke')).toBe(true);
    expect(isRightGuess(index, sasuke, 'uchiha')).toBe(false);
  });

  it('grades a show by the shared title rules', () => {
    const note = cardFor('s:death note');
    expect(isRightGuess(index, note, 'death note')).toBe(true);
    // Death Parade is on Leo's list, so "death" could be either.
    expect(isRightGuess(index, note, 'death')).toBe(false);
  });

  it('takes a move by any of its names, spacing or one slip', () => {
    const clone = cardFor('m:shadow-clone');
    for (const g of ['Shadow Clone Jutsu', 'kage bunshin', 'shadowclone', 'the shadow clone jutsu', 'shadow clnoe jutsu']) {
      expect(isRightGuess(index, clone, g), g).toBe(true);
    }
    for (const g of ['clone', 'naruto', '', '???']) expect(isRightGuess(index, clone, g), g).toBe(false);
  });
});
