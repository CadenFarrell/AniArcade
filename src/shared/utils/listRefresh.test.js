import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTO_REFRESH_MS,
  REFRESHED_KEY,
  applyImportedAnime,
  clearRefreshStamp,
  dueForRefresh,
  holdImportOpen,
  importSettingsOf,
  isImportOpen,
  listStatuses,
  readRefreshStamps,
  stampRefresh,
} from './listRefresh';
import { addRefreshFindings, refreshNotice } from './refreshNotice';

// Node has no localStorage; a Map behind the same methods is all the module
// touches (howToSeen.test.js's stand-in).
function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
afterEach(() => vi.unstubAllGlobals());

const NOW = 1_800_000_000_000;
const withAccount = (p) => Boolean(p.listSource?.username || p.anilistUsername);

describe('dueForRefresh', () => {
  const profiles = {
    mia: { id: 'mia', name: 'Mia', anilistUsername: 'mia', lastUsedAt: 10 },
    sam: { id: 'sam', name: 'Sam', listSource: { site: 'kitsu', username: 'sam' }, lastUsedAt: 30 },
    jo: { id: 'jo', name: 'Jo', listSource: { site: 'anilist', username: 'jo' }, lastUsedAt: 20 },
    guest: { id: 'guest', name: 'Guest', animeList: [], lastUsedAt: 99 },
  };

  it('takes every profile with an account, the main one first, then most recently used', () => {
    expect(dueForRefresh(profiles, { now: NOW, activeId: 'mia', canRefresh: withAccount }))
      .toEqual(['mia', 'sam', 'jo']);
  });

  it('skips a profile tried within six hours, and takes it again at six', () => {
    const stamps = { sam: NOW - AUTO_REFRESH_MS + 1, jo: NOW - AUTO_REFRESH_MS };
    expect(dueForRefresh(profiles, { stamps, now: NOW, activeId: 'mia', canRefresh: withAccount }))
      .toEqual(['mia', 'jo']);
  });

  it('reads a garbage stamp as never tried', () => {
    const stamps = { mia: 'soon', sam: -5 };
    expect(dueForRefresh(profiles, { stamps, now: NOW, canRefresh: withAccount }))
      .toEqual(['sam', 'jo', 'mia']);
  });
});

describe('refresh stamps', () => {
  it('stamps, prunes deleted profiles, and clears one', () => {
    stampRefresh('mia', 5);
    stampRefresh('gone', 6);
    stampRefresh('sam', 7, ['mia', 'sam']);
    expect(readRefreshStamps()).toEqual({ mia: 5, sam: 7 });
    clearRefreshStamp('mia');
    expect(readRefreshStamps()).toEqual({ sam: 7 });
  });

  it('reads corrupt storage as no stamps', () => {
    localStorage.setItem(REFRESHED_KEY, '[1,2]');
    expect(readRefreshStamps()).toEqual({});
    localStorage.setItem(REFRESHED_KEY, '{nope');
    expect(readRefreshStamps()).toEqual({});
  });
});

describe('import settings', () => {
  it("defaults to the import screen's own, and keeps what was saved", () => {
    expect(importSettingsOf(null)).toEqual({ includeCurrent: false, minSupportingFavourites: 100, mainOnly: false });
    expect(importSettingsOf({ anilistImportSettings: { includeCurrent: true, minSupportingFavourites: 0 } }))
      .toEqual({ includeCurrent: true, minSupportingFavourites: 0, mainOnly: false });
    expect(listStatuses(false)).toEqual(['COMPLETED']);
    expect(listStatuses(true)).toEqual(['COMPLETED', 'CURRENT']);
  });
});

describe('applyImportedAnime', () => {
  it('adds the show, records its seasons as covered, and keeps the account', () => {
    const base = {
      id: 'mia', name: 'Mia', anilistUsername: 'mia', anilistImportedIds: [1],
      animeList: [{ id: 'anilist_anime_1', title: 'Cowboy Bebop', characters: [] }],
    };
    const imported = [{
      animeId: 'anilist_anime_5', memberIds: [5, 6], title: 'Trigun',
      characters: [{ id: 9, name: 'Vash the Stampede', role: 'MAIN' }],
    }];
    const { profile, addedAnime } = applyImportedAnime(base, imported, [6, 5]);
    expect(addedAnime).toBe(1);
    expect(profile.animeList.map((a) => a.title)).toEqual(['Cowboy Bebop', 'Trigun']);
    expect(profile.anilistImportedIds).toEqual([1, 5, 6]);
    expect(profile.anilistUsername).toBe('mia');
  });
});

describe('the import-open hold', () => {
  it('counts open dialogs, and a release is spent once', () => {
    expect(isImportOpen()).toBe(false);
    const a = holdImportOpen();
    const b = holdImportOpen();
    a();
    a();
    expect(isImportOpen()).toBe(true);
    b();
    expect(isImportOpen()).toBe(false);
  });
});

describe('the notice', () => {
  it('names the main list as yours and anyone else by name', () => {
    expect(refreshNotice([{ id: 'mia', name: 'Mia', shows: 2, characters: 30 }], 'mia'))
      .toBe('Added 2 new shows to your list.');
    expect(refreshNotice([
      { id: 'mia', name: 'Mia', shows: 1, characters: 4 },
      { id: 'sam', name: 'Sam', shows: 0, characters: 12 },
      { id: 'jo', name: 'Jo', shows: 3, characters: 0 },
    ], 'mia')).toBe("Added 1 new show to your list, 12 new characters to Sam's list and 3 new shows to Jo's list.");
  });

  it('says nothing when nothing was added', () => {
    expect(refreshNotice([], 'mia')).toBe('');
    expect(refreshNotice([{ id: 'mia', name: 'Mia', shows: 0, characters: 0 }], 'mia')).toBe('');
  });

  it('adds a second run to the first, one line per profile', () => {
    const first = addRefreshFindings([], [{ id: 'mia', name: 'Mia', shows: 1, characters: 3 }]);
    const both = addRefreshFindings(first, [
      { id: 'mia', name: 'Mia', shows: 2, characters: 5 },
      { id: 'sam', name: 'Sam', shows: 0, characters: 0 },
    ]);
    expect(both).toEqual([{ id: 'mia', name: 'Mia', shows: 3, characters: 8 }]);
  });
});
