import { describe, expect, it } from 'vitest';
import { addFamilyFirst, inNameStyle, otherName, packInNameStyle } from './dubNames';
import './dubNameTable';
import { matchesName, uniqueByWords, words } from './nameMatch';
import { characterNameKey, nameFinds } from './character';
import { familyWords, packFamilyFirst } from './nameOrder';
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

// Light Yagami, Taichi Yagami (Tai in the dub), and one whose family name is two words.
const LISTED = packFamilyFirst(new Map([[80, 1], [1907, 1], [990001, 2]]));

describe('which half of a name comes first', () => {
  addFamilyFirst(LISTED);
  const list = () => profile([ch(80, 'Light Yagami'), ch(11, 'Edward Elric'), ch(40, 'Luffy Monkey'), ch(1907, 'Taichi Yagami'), ch(990001, 'Yuri Ha Jahad')], { portraitKey: 'light yagami' });
  const ENGLISH = ['Light Yagami', 'Edward Elric', 'Monkey D. Luffy', 'Tai Kamiya', 'Yuri Ha Jahad'];
  const JAPANESE = ['Yagami Light', 'Edward Elric', 'Monkey D. Luffy', 'Yagami Taichi', 'Ha Jahad Yuri'];

  it('turns the family name to the front and back, and only where Japanese does', () => {
    const english = inNameStyle(list(), 'english');
    const japanese = inNameStyle(list(), 'japanese');
    expect(names(english)).toEqual(ENGLISH);
    expect(names(japanese)).toEqual(JAPANESE);
    expect(japanese.portraitKey).toBe('yagami light');
    // Asked twice, it does not turn twice.
    expect(inNameStyle(japanese, 'japanese')).toBe(japanese);
    expect(inNameStyle(japanese, 'english')).toEqual(english);
  });

  it('turns a saved name back on a device without the list', () => {
    const japanese = inNameStyle(list(), 'japanese');
    addFamilyFirst('');
    expect(names(inNameStyle(japanese, 'english'))).toEqual(ENGLISH);
    expect(inNameStyle(japanese, 'japanese')).toBe(japanese);
    addFamilyFirst(LISTED);
  });

  it('reads the order off the native spelling', () => {
    const words = (first, last, native, full = `${first} ${last}`) => familyWords({ first, last, native, full });
    expect(words('Light', 'Yagami', '夜神月')).toBe(1);
    expect(words('Naruto', 'Uzumaki', 'うずまきナルト')).toBe(1);
    expect(words('Edward', 'Elric', 'エドワード・エルリック')).toBe(0);
    // A space inside a kanji name is only spacing; all katakana says nothing.
    expect(words('Ken', 'Ryuuguji', '龍宮寺 堅')).toBe(1);
    expect(words('Feitan', 'Portor', 'フェイタン')).toBe(0);
    expect(words('Nami', null, 'ナミ', 'Nami')).toBe(0);
    expect(words('Yuri', 'Ha Jahad', '하유리자하드')).toBe(2);
  });

  it('keeps the fact pack answering under the names on the list', () => {
    const pack = { shows: new Map(), characters: new Map([
      ['light yagami', { anilistId: 80, name: 'Light Yagami' }],
      ['satoshi', { anilistId: 2473, name: 'Satoshi' }],
      // Two people cannot share a key: Kojirou stays as he is beside another James.
      ['kojirou', { anilistId: 3936, name: 'Kojirou' }],
      ['james', { anilistId: 5, name: 'James' }],
    ]) };
    const japanese = packInNameStyle(pack, 'japanese');
    expect([...japanese.characters.keys()]).toEqual(['yagami light', 'satoshi', 'kojirou', 'james']);
    expect(japanese.renamed.get('light yagami')).toBe('Yagami Light');
    const english = packInNameStyle(pack, 'english');
    expect([...english.characters.keys()]).toEqual(['light yagami', 'ash ketchum', 'kojirou', 'james']);
    expect(english.characters.get('ash ketchum').name).toBe('Ash Ketchum');
    expect(packInNameStyle(pack, 'english')).toBe(english);
  });

  it('finds a name typed either way round', () => {
    const at = characterNameKey('Yagami Light');
    expect(nameFinds(at, 'light yag')).toBe(true);
    expect(nameFinds(at, 'gami')).toBe(true);
    expect(nameFinds(at, 'light turner')).toBe(false);
    expect(matchesName('Yagami Light', 'Light Yagami')).toBe(true);
  });
});
