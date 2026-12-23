import { describe, expect, it } from 'vitest';
import { MIN_POSTERS, WALL_POSTERS, hangPosters, posterPool } from './posterWall';

const covers = (n) => Array.from({ length: n }, (_, i) => ({ title: `Show ${i}`, coverImageUrl: `https://x/c${i}.jpg`, characters: [] }));

describe('posterPool', () => {
  it('is the list\'s covers, each once', () => {
    const list = [...covers(8), { title: 'Again', coverImageUrl: 'https://x/c0.jpg' }];
    expect(posterPool({ animeList: list })).toHaveLength(8);
  });

  it('adds portraits when an old import kept no covers', () => {
    const old = [{ title: 'Old', characters: [{ name: 'A', imageUrl: ' https://x/a.png ' }, { name: 'B', imageUrl: '' }, { name: 'C' }] }];
    expect(posterPool({ animeList: old })).toEqual(['https://x/a.png']);
  });

  it('survives no profile and a half-shaped one', () => {
    expect(posterPool(null)).toEqual([]);
    expect(posterPool({ animeList: [null, { title: 'x' }] })).toEqual([]);
  });
});

describe('hangPosters', () => {
  const pool = posterPool({ animeList: covers(60) });

  it('hangs the same wall for a game every time, and another for the next game', () => {
    expect(hangPosters(pool, 'aniquiz')).toEqual(hangPosters([...pool].reverse(), 'aniquiz'));
    expect(hangPosters(pool, 'aniquiz')).not.toEqual(hangPosters(pool, 'anitune'));
  });

  it('caps what one wall loads', () => {
    expect(hangPosters(pool, 'aniquiz')).toHaveLength(WALL_POSTERS);
  });

  it('hangs nothing when the list is too short to look like a wall', () => {
    expect(hangPosters(pool.slice(0, MIN_POSTERS - 1), 'aniquiz')).toEqual([]);
    expect(hangPosters(undefined, 'aniquiz')).toEqual([]);
  });
});
