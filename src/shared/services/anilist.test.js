import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./anilistClient.js', () => ({ anilistRequest: vi.fn() }));
vi.mock('./castPack.js', () => ({ loadPackPages: vi.fn(async () => new Map()) }));
vi.mock('./castCache.js', () => ({ readCachedPages: vi.fn(async () => new Map()), writeCachedPages: vi.fn() }));

const { anilistRequest } = await import('./anilistClient.js');
const { fetchCharacterPagesLive } = await import('./anilist.js');

const show = (id) => ({
  id,
  genres: [`g${id}`],
  characters: { pageInfo: { hasNextPage: id % 2 === 0 }, edges: [{ role: 'MAIN', node: { id: id * 10 } }] },
});
const ids = (n) => Array.from({ length: n }, (_, i) => i + 1);

// Braces: Vitest calls a function returned from here as the cleanup.
beforeEach(() => { anilistRequest.mockReset(); });

describe('fetching casts from AniList', () => {
  it('asks for fifty shows a request, as one Page and never one alias a show', async () => {
    anilistRequest.mockImplementation(async (q, { ids: asked }) => ({ Page: { media: asked.map(show) } }));
    const onBatch = vi.fn();
    const got = await fetchCharacterPagesLive(ids(120), 2, { onBatch });
    expect(anilistRequest.mock.calls.map(([, v]) => [v.ids.length, v.page])).toEqual([[50, 2], [50, 2], [20, 2]]);
    // Every aliased Media is counted against the 30 requests a minute.
    for (const [query] of anilistRequest.mock.calls) expect(query).not.toMatch(/\bMedia\(/);
    expect(onBatch).toHaveBeenCalledTimes(3);
    expect(got.size).toBe(120);
  });

  it('gives each show its own cast whatever order they come back in, and an empty one to a show that is gone', async () => {
    anilistRequest.mockResolvedValue({ Page: { media: [show(3), show(1)] } });
    const got = await fetchCharacterPagesLive([1, 2, 3], 1);
    expect(got.get(1)).toEqual({ genres: ['g1'], edges: show(1).characters.edges, hasNextPage: false });
    expect(got.get(2)).toEqual({ genres: [], edges: [], hasNextPage: false });
    expect(got.get(3).genres).toEqual(['g3']);
  });

  it('halves a batch AniList finds too complex, and passes any other error on', async () => {
    anilistRequest.mockImplementation(async (q, { ids: asked }) => {
      if (asked.length > 25) throw new Error('AniList error: Max query complexity should be 500 but got 540');
      return { Page: { media: asked.map(show) } };
    });
    expect((await fetchCharacterPagesLive(ids(50), 1)).size).toBe(50);
    expect(anilistRequest).toHaveBeenCalledTimes(3);
    anilistRequest.mockRejectedValue(new Error('AniList request failed: offline'));
    await expect(fetchCharacterPagesLive(ids(50), 1)).rejects.toThrow('offline');
  });
});
