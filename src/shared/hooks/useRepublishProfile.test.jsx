// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';

const ana = { id: 'ana', name: 'Ana', animeList: [] };
vi.mock('../context/profileContext', () => ({ useProfileStore: () => ({ activeProfile: ana }) }));
import { useRepublishProfile } from './useRepublishProfile';

afterEach(cleanup);

describe('useRepublishProfile', () => {
  it('takes the seat again, once, when the room list has lost it', () => {
    const updateMyProfile = vi.fn();
    const { rerender } = renderHook(() => useRepublishProfile({ myPlayerId: 'ana', updateMyProfile }, null));
    rerender();
    expect(updateMyProfile.mock.calls).toEqual([[ana, { seat: true }]]);
  });

  it('leaves a seat that agrees, and one that is not yours, alone', () => {
    const updateMyProfile = vi.fn();
    renderHook(() => useRepublishProfile({ myPlayerId: 'ana', updateMyProfile }, ana));
    renderHook(() => useRepublishProfile({ myPlayerId: 'ben', updateMyProfile }, null));
    expect(updateMyProfile).not.toHaveBeenCalled();
  });
});
