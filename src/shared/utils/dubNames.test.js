import { describe, expect, it } from 'vitest';
import { inNameStyle, otherName } from './dubNames';
import './dubNameTable';
import { matchesName, uniqueByWords, words } from './nameMatch';
import { mergeAnimeIntoProfile } from './profileMerge';

const ch = (id, name) => ({ id: `anilist_${id}`, name, role: 'Main', genres: [] });
const profile = (chars, extra = {}) => ({ id: 'p', name: 'P', animeList: [{ id: 'anilist_anime_527', title: 'Pokémon', characters: chars }], ...extra });
const names = (p) => p.animeList[0].characters.map((c) => c.name);

describe('inNameStyle', () => {
  it('goes both ways without loss, and leaves everyone else alone', () => {
    // 99 is somebody else's Kasumi: the table goes by id.
    const saved = profile([ch(2473, 'Satoshi'), ch(2909, 'Kasumi'), ch(3891, 'Pikachu'), ch(99, 'Kasumi')]);
    const english = inNameStyle(saved, 'english');
    expect(names(english)).toEqual(['Ash Ketchum', 'Misty', 'Pikachu', 'Kasumi']);
    expect(names(inNameStyle(english, 'japanese'))).toEqual(names(saved));
    expect(inNameStyle(english, 'english')).toBe(english);
  });

  it('keeps the chosen face, which is stored by name', () => {
    const p = profile([ch(2473, 'Satoshi')], { portraitKey: 'satoshi' });
    expect(inNameStyle(p, 'english').portraitKey).toBe('ash ketchum');
    expect(inNameStyle(profile([ch(2473, 'Satoshi')], { portraitKey: 'pikachu' }), 'english').portraitKey).toBe('pikachu');
  });

  it('survives a profile with holes, as a room hands one back', () => {
    expect(inNameStyle(null, 'english')).toBe(null);
    const bare = { id: 'p', animeList: [{ title: 'X' }] };
    expect(inNameStyle(bare, 'japanese')).toBe(bare);
  });
});

it('a re-import finds the Ash already saved, whatever the device shows', () => {
  for (const have of ['Ash Ketchum', 'Satoshi']) {
    const { profile: merged, addedChars } = mergeAnimeIntoProfile(
      profile([ch(2473, have)]),
      [{ animeId: 527, title: 'Pokémon', memberIds: [527], characters: [ch(2473, 'Satoshi')] }],
    );
    expect(addedChars).toBe(0);
    expect(names(merged)).toEqual(['Ash Ketchum']);
  }
});

describe('either name is an answer', () => {
  it('finds the other name', () => {
    expect(otherName('satoshi')).toBe('Ash Ketchum');
    expect(otherName('Ash')).toBe('Satoshi');
    expect(otherName('Levi Ackerman')).toBe(null);
    expect(otherName('')).toBe(null);
    // Tai and Kari both: nobody in particular.
    expect(otherName('Kamiya')).toBe(null);
  });

  it('in a guess and in a lookup', () => {
    expect(matchesName('Ash Ketchum', 'Satoshi')).toBe(true);
    expect(matchesName('Satoshi', 'ash')).toBe(true);
    expect(matchesName('Misty', 'Satoshi')).toBe(false);
    const cast = [['ash ketchum', 'Ash Ketchum'], ['misty', 'Misty']];
    expect(uniqueByWords(words('Kasumi'), cast)?.key).toBe('misty');
    expect(uniqueByWords(words('Takeshi'), cast)).toBe(null);
  });
});
