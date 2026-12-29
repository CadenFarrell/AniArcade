import { describe, it, expect, afterAll } from 'vitest';
import { device, seatTable, until, syncErrors } from './harness';

// One room, two devices that read names differently (utils/dubNames.js). The
// host's choice is the room's, so Ash is one character and not two, whichever
// name each phone shows at home. The same for which half of a name comes first.
const all = [];
const mk = (n) => { const d = device(n, 'src/games/anidraft/hooks/useDraftRoom.js', 'useDraftRoom'); all.push(d); return d; };
afterAll(() => all.forEach((d) => d.unmount()));

// A list as its own device hands it out.
const list = (name, ash, light) => ({
  id: name.toLowerCase(),
  name,
  animeList: [{
    id: 'anilist_anime_527',
    title: 'Pokémon',
    characters: [{ id: 'anilist_2473', name: ash, role: 'Main', gender: 'Male', description: '', favourites: 1, genres: ['Action'] }],
  }, {
    id: 'anilist_anime_1535',
    title: 'Death Note',
    characters: [{ id: 'anilist_80', name: light, ...(light === 'Yagami Light' ? { familyFirst: 1 } : {}), role: 'Main', gender: 'Male', description: '', favourites: 1, genres: ['Mystery'] }],
  }],
});
const ashes = (d) => d.r.players.map((p) => p.animeList[0].characters[0].name);
const lights = (d) => d.r.players.map((p) => p.animeList[1].characters[0].name);

describe('character names in a room', () => {
  it.each([
    ['japanese', 'Satoshi', 'Yagami Light', 'english', 'Ash Ketchum', 'Light Yagami'],
    ['english', 'Ash Ketchum', 'Light Yagami', 'japanese', 'Satoshi', 'Yagami Light'],
  ])('a %s host’s names are everyone’s', async (hostStyle, hostName, hostLight, guestStyle, guestName, guestLight) => {
    const devs = [mk('h'), mk('g')];
    devs[0].storage.setItem('aniarcade_name_style', hostStyle);
    devs[1].storage.setItem('aniarcade_name_style', guestStyle);
    await seatTable(devs, [list('Hal', hostName, hostLight), list('Gia', guestName, guestLight)]);
    await until(() => devs.every((d) => ashes(d).every((n) => n === hostName)), { what: 'one name for Ash' });
    for (const d of devs) expect(lights(d)).toEqual([hostLight, hostLight]);

    // A guest's fresh import from the lobby goes in under the room's name too.
    const again = list('Gia', guestName, guestLight);
    again.animeList[0].title = 'Pokémon Updated';
    await devs[1].act((r) => r.updateMyProfile(again));
    await until(() => devs.every((d) => d.r.players[1]?.animeList[0].title === 'Pokémon Updated'), { what: 'the update' });
    expect(ashes(devs[0])).toEqual([hostName, hostName]);
    expect(lights(devs[0])).toEqual([hostLight, hostLight]);
    expect(syncErrors(devs)).toEqual([]);
  });
});
