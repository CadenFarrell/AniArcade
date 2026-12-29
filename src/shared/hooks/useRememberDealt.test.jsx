// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useRememberDealt } from './useRememberDealt';
import { RECENT_DEALS_KEY, readRecentDeals } from '../utils/recentDeals';

const entries = () => JSON.parse(localStorage.getItem(RECENT_DEALS_KEY) || '{}').x ?? [];

describe('useRememberDealt', () => {
  beforeEach(() => localStorage.clear());

  it('writes nothing until there is something to know', () => {
    const { rerender } = renderHook(({ ids }) => useRememberDealt('x', ids), { initialProps: { ids: null } });
    expect(entries()).toEqual([]);
    rerender({ ids: ['levi'] });
    expect([...readRecentDeals('x')]).toEqual(['levi']);
  });

  it('counts a reveal seen again after a refresh once', () => {
    renderHook(() => useRememberDealt('x', ['levi'])).unmount();
    renderHook(() => useRememberDealt('x', ['levi']));
    renderHook(() => useRememberDealt('x', ['eren'], { extend: true }));
    expect(entries()).toEqual([['eren', 'levi']]);
  });
});
