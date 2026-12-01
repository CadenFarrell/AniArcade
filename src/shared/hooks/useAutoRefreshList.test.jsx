// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, waitFor } from '@testing-library/react';

// Nothing here reaches Firebase, but vitest loads .env.local (production), so
// the mock stands as every component test's does.
vi.mock('../services/firebase', () => ({ firebaseEnabled: false }));
// The network half: what a profile's list would add, per test.
vi.mock('../services/listRefresh', () => ({ fetchListUpdate: vi.fn() }));
vi.stubEnv('VITE_MAL_PROXY_URL', '');

const { fetchListUpdate } = await import('../services/listRefresh');
const { useAutoRefreshList } = await import('./useAutoRefreshList');
const { default: ProfileProvider } = await import('../context/ProfileProvider');
const { useProfileStore } = await import('../context/profileContext');
const { AUTO_REFRESH_MS, holdImportOpen, readRefreshStamps, stampRefresh } = await import('../utils/listRefresh');
const { makeProfile, seedProfiles } = await import('../testing/arcade');

const TRIGUN = {
  importedAnimeList: [{
    animeId: 'anilist_anime_500', memberIds: [500], title: 'Trigun',
    characters: [{ id: 9, name: 'Vash the Stampede', role: 'MAIN', favourites: 9000 }],
  }],
  memberIds: [500],
};

function profileWith(name, source, lastUsedAt) {
  return { ...makeProfile(name, 3), ...source, lastUsedAt };
}

let store;
let hook;
function Probe({ paused }) {
  store = useProfileStore();
  hook = useAutoRefreshList({ paused });
  return null;
}

const mount = (paused = false) => render(<ProfileProvider><Probe paused={paused} /></ProfileProvider>);
const titles = (id) => store.profiles[id].animeList.map((a) => a.title);

beforeEach(() => {
  localStorage.clear();
  seedProfiles([
    profileWith('Mia', { anilistUsername: 'mia' }, 1),
    profileWith('Sam', { listSource: { site: 'kitsu', username: 'sam' } }, 5),
    profileWith('Guest', {}, 9),
  ], 'mia');
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('useAutoRefreshList', () => {
  it('refreshes every profile with an account, main first, and reports what it added', async () => {
    fetchListUpdate.mockImplementation(async (p) => (p.id === 'mia' ? TRIGUN : null));
    mount();
    await waitFor(() => expect(hook.findings).toHaveLength(1));
    expect(fetchListUpdate.mock.calls.map(([p]) => p.id)).toEqual(['mia', 'sam']);
    expect(titles('mia')).toContain('Trigun');
    expect(store.profiles.mia.anilistImportedIds).toEqual([500]);
    expect(hook.findings[0]).toMatchObject({ id: 'mia', shows: 1, characters: 1 });
    expect(Object.keys(readRefreshStamps()).sort()).toEqual(['mia', 'sam']);
    // Saved, not only held in state.
    expect(JSON.parse(localStorage.getItem('aniguess_profiles')).mia.animeList).toHaveLength(4);
  });

  it('leaves a profile tried within six hours alone', async () => {
    stampRefresh('mia', Date.now());
    stampRefresh('sam', Date.now() - AUTO_REFRESH_MS - 1);
    fetchListUpdate.mockResolvedValue(null);
    mount();
    await waitFor(() => expect(fetchListUpdate).toHaveBeenCalledTimes(1));
    expect(fetchListUpdate.mock.calls[0][0].id).toBe('sam');
  });

  it('starts nothing under a game, and runs once the hub is back', async () => {
    fetchListUpdate.mockResolvedValue(null);
    const { rerender } = mount(true);
    await act(async () => {});
    expect(fetchListUpdate).not.toHaveBeenCalled();
    rerender(<ProfileProvider><Probe paused={false} /></ProfileProvider>);
    await waitFor(() => expect(fetchListUpdate).toHaveBeenCalledTimes(2));
  });

  it('merges into the profile as it is when the fetch lands, not as it was', async () => {
    let land;
    fetchListUpdate.mockImplementation((p) => (p.id === 'mia'
      ? new Promise((resolve) => { land = resolve; })
      : Promise.resolve(null)));
    mount();
    await waitFor(() => expect(land).toBeTypeOf('function'));
    const before = store.profiles.mia;
    act(() => store.saveProfile({
      ...before, portraitKey: 'someone', animeList: before.animeList.slice(1),
    }));
    await act(async () => land(TRIGUN));
    await waitFor(() => expect(titles('mia')).toContain('Trigun'));
    expect(store.profiles.mia.portraitKey).toBe('someone');
    expect(titles('mia')).toHaveLength(3);
  });

  it('drops a result while an import dialog is open, and tries again next time', async () => {
    const release = holdImportOpen();
    fetchListUpdate.mockImplementation(async (p) => (p.id === 'mia' ? TRIGUN : null));
    mount();
    await waitFor(() => expect(fetchListUpdate).toHaveBeenCalledTimes(2));
    await act(async () => {});
    release();
    expect(titles('mia')).not.toContain('Trigun');
    expect(hook.findings).toEqual([]);
    expect(readRefreshStamps().mia).toBeUndefined();
  });

  it('stamps a failure silently, so it is not retried on every focus', async () => {
    fetchListUpdate.mockRejectedValue(new Error('User not found'));
    mount();
    await waitFor(() => expect(Object.keys(readRefreshStamps())).toHaveLength(2));
    expect(hook.findings).toEqual([]);
    document.dispatchEvent(new Event('visibilitychange'));
    await act(async () => {});
    expect(fetchListUpdate).toHaveBeenCalledTimes(2);
  });
});
