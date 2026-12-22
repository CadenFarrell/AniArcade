// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';

// Thirty shows, more than one sample holds, so some always start unopened.
const SHOWS = Array.from({ length: 30 }, (_, i) => ({
  key: `show ${i}`, file: String(i + 1), title: `Show ${i}`, alt: `Alt ${i}`, year: 2000, popularity: 1000 + i, cover: '',
}));
vi.mock('../../../shared/services/stillsPack', () => ({
  loadStillsIndex: vi.fn(async () => ({ shows: new Map(SHOWS.map((s) => [s.key, s])) })),
}));
vi.mock('../../../shared/services/popularCast', () => ({
  loadPopularCast: vi.fn(async (shows) => shows.slice(0, 16).map((s) => ({
    id: `anilist_anime_${s.anilistId}`, title: s.title, characters: [{ id: s.anilistId, name: `Lead ${s.anilistId}` }],
  }))),
}));

const { usePopularCast } = await import('./usePopularCast');
const { loadPopularCast } = await import('../../../shared/services/popularCast');
const { loadStillsIndex } = await import('../../../shared/services/stillsPack');
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const DIALS = { popularity: 'any', yearFrom: 1960, yearTo: 2100 };

describe('usePopularCast', () => {
  it('samples for the dice and lists every show for picking by hand, best known first', async () => {
    const { result } = renderHook(() => usePopularCast(true, DIALS));
    expect(result.current.cast).toBeUndefined();
    await waitFor(() => expect(result.current.cast).toHaveLength(16));
    expect(result.current.shows).toHaveLength(30);
    expect(result.current.shows[0].title).toBe('Show 29');
    expect(result.current.shows.every((s) => s.alt)).toBe(true);
    expect(result.current.shows.filter((s) => s.characters === null)).toHaveLength(14);
  });

  it('loads one show when it is opened, and never twice', async () => {
    const { result } = renderHook(() => usePopularCast(true, DIALS));
    await waitFor(() => expect(result.current.shows).toHaveLength(30));
    const { id } = result.current.shows.find((s) => s.characters === null);
    const entry = () => result.current.shows.find((s) => s.id === id);
    await act(() => result.current.openShow(entry()));
    expect(entry().characters).toHaveLength(1);
    expect(loadPopularCast).toHaveBeenCalledTimes(2);
    await act(() => result.current.openShow(entry()));
    expect(loadPopularCast).toHaveBeenCalledTimes(2);
  });

  it('loads nothing when the pool is the players’ lists', () => {
    renderHook(() => usePopularCast(false));
    expect(loadStillsIndex).not.toHaveBeenCalled();
  });
});
