import { describe, expect, it } from 'vitest';
import { filterAndMapCharacterEdges } from './anilistFormat';
import { dealableOwners, isDealable } from './characterPool';

const BLANK = 'https://s4.anilist.co/file/anilistcdn/character/large/default.jpg';
const player = (id, ...characters) => ({ id, animeList: characters.map((c, i) => ({ title: `Show ${i}`, characters: [c] })) });

describe('who a game may deal', () => {
  it('refuses narrators and AniList’s blank picture', () => {
    for (const name of ['Narrator', 'The Narrator', 'narration', 'Announcer', 'Unknown', '???']) expect(isDealable({ name, imageUrl: 'a.jpg' }), name).toBe(false);
    expect(isDealable({ name: 'Levi', imageUrl: BLANK })).toBe(false);
    expect(isDealable({ name: 'Levi', imageUrl: 'a.jpg' })).toBe(true);
  });

  it('keeps a character from an old list that stored no pictures', () => {
    expect(isDealable({ name: 'Levi' })).toBe(true);
  });

  it('lets a copy with a picture stand for a blank one', () => {
    const pool = dealableOwners([
      player('a', { name: 'Levi', imageUrl: BLANK, favourites: 9 }, { name: 'Levi', imageUrl: 'levi.jpg' }),
      player('b', { name: 'Hange', imageUrl: BLANK }),
    ]);
    expect(pool.map((c) => c.entry.imageUrl)).toEqual(['levi.jpg']);
  });

  it('leaves a narrator out of a new import', () => {
    const edge = (full) => ({ role: 'MAIN', node: { id: full, name: { full } } });
    expect(filterAndMapCharacterEdges([edge('Narrator'), edge('Kyon')]).map((c) => c.name)).toEqual(['Kyon']);
  });
});
