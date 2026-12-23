// The popular pool's deal: list-shaped entries out of the packs, and the
// difference between "could not load" (try again) and "no show fits".
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadStillsIndex } from '../../../shared/services/stillsPack';
import { loadPopularCast } from '../../../shared/services/popularCast';
import { eligibleCharacters } from '../utils/pool';
import { dealRoles } from '../rules';
import { dealFame, loadPopularPool, popularDials } from './popularDeal';

vi.mock('../../../shared/services/stillsPack', () => ({ loadStillsIndex: vi.fn() }));
vi.mock('../../../shared/services/popularCast', () => ({ loadPopularCast: vi.fn() }));

const show = (n, year, popularity) => [`k${n}`, {
  key: `k${n}`, file: String(n), title: `Show ${n}`, alt: null, year, popularity, cover: null,
}];
const INDEX = { shows: new Map([show(1, 1999, 10), show(2, 2015, 500), show(3, 2020, 900)]), aliases: new Map() };
const CAST = [{
  id: 'anilist_anime_2',
  title: 'Show 2',
  characters: ['Rin', 'Sora'].map((name, i) => ({
    id: i, name, role: 'MAIN', imageUrl: 'https://img.example/x.jpg', favourites: 5, genres: ['Drama'],
  })),
}];
const POPULAR = { pool: 'popular', popularity: 'any', yearFrom: 2010, yearTo: 2100, fame: 'iconic' };

beforeEach(() => {
  loadStillsIndex.mockResolvedValue(INDEX);
  loadPopularCast.mockResolvedValue(CAST);
});

describe('loadPopularPool', () => {
  it('returns entries of the shape a list’s are, which the deal takes as they are', async () => {
    const pool = await loadPopularPool(POPULAR);
    const fromList = eligibleCharacters([{ id: 'a', animeList: CAST }]);
    expect(pool).toEqual(fromList);
    const { secrets, fakeId } = dealRoles(['a', 'b', 'c'], pool, { mode: 'decoy', fame: dealFame(POPULAR) });
    expect(secrets[fakeId].character).toBeTruthy();
  });

  it('samples only the shows under the dials', async () => {
    await loadPopularPool(POPULAR);
    expect(loadPopularCast.mock.lastCall[0].map((s) => s.title)).toEqual(['Show 2', 'Show 3']);
  });

  it('is null when a pack will not load, and empty when no show fits the years', async () => {
    expect(await loadPopularPool({ ...POPULAR, yearFrom: 2090 })).toEqual([]);
    loadPopularCast.mockResolvedValue([]);
    expect(await loadPopularPool(POPULAR)).toBeNull();
    loadStillsIndex.mockResolvedValue(null);
    expect(await loadPopularPool(POPULAR)).toBeNull();
  });
});

describe('the pool’s settings', () => {
  it('turns the fame level off for the popular pool and leaves it for the lists', () => {
    expect(dealFame(POPULAR)).toBe('any');
    expect(dealFame({ ...POPULAR, pool: 'lists' })).toBe('iconic');
  });

  it('gives the steal screen dials only in the popular pool, and nothing for a room from before it', () => {
    expect(popularDials(POPULAR)).toEqual({ popularity: 'any', yearFrom: 2010, yearTo: 2100 });
    expect(popularDials({ pool: 'lists' })).toBeNull();
    expect(popularDials({ mode: 'blind' })).toBeNull();
  });
});
