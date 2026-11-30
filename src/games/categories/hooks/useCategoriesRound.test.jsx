// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useCategoriesRound } from './useCategoriesRound';
import { normalizeCustomCategory, publishable } from '../categories';
import { readRecentDeals } from '../../../shared/utils/recentDeals';

// The local half of "used once": the session reports every written category it
// puts in play, so the caller can retire it, and remembers every clause for the
// next deal's fresh-first preference. Both happen from one effect over the
// clause map, which is the part worth pinning — the first deal happens inside a
// lazy initializer, where nothing could be written.

const players = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }, { id: 'c', name: 'Cy' }];

beforeEach(() => localStorage.clear());

describe('useCategoriesRound and written categories', () => {
  it('reports a written category the table locked in, and remembers the clauses', () => {
    const mine = normalizeCustomCategory({ id: 'custom_hat', label: 'Has a hat' });
    const onPlayed = vi.fn();
    const { result } = renderHook(() => useCategoriesRound(players, {
      categorySource: 'table', customCategories: [mine], onPlayed,
    }));
    expect(result.current.phase).toBe('picking');

    const target = result.current.pickingFor.id;
    act(() => result.current.pick(target, publishable(mine)));
    expect(onPlayed).toHaveBeenCalledWith(['custom_hat']);

    const next = result.current.pickingFor.id;
    act(() => result.current.pick(next, 'glasses'));
    // One session, one recent-deals entry that both picks joined.
    const recent = readRecentDeals('anitag', 1);
    expect(recent.has('glasses')).toBe(true);
    expect(recent.has('custom_hat')).toBe(true);
  });

  it('never deals a written category this device has already played', () => {
    const spent = normalizeCustomCategory({ id: 'custom_spent', label: 'Has a hat', played: true });
    for (let i = 0; i < 20; i += 1) {
      const onPlayed = vi.fn();
      renderHook(() => useCategoriesRound(players, {
        categorySource: 'random', categoryPool: 'shows', customCategories: [spent], onPlayed,
      }));
      expect(onPlayed).not.toHaveBeenCalled();
    }
  });
});
