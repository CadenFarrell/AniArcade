import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasOwnData, inAppBrowser, mergePart, normalizeAccount, pack, unpack } from './accountSave';
import { emptyRecord } from './achievements';

const store = (values) => ({ getItem: (k) => values[k] ?? null });
const line = (at) => ({ at, game: 'anitune', won: false, place: null, size: 2, with: [], fp: 'x' });

describe('packing', () => {
  afterEach(() => vi.unstubAllGlobals());
  const values = { aniguess_profiles: { kai: { name: 'Kai — 魁', animeList: Array.from({ length: 3000 }, (_, i) => ({ id: i, title: 'Naruto' })) } } };

  it('comes back the same, and much smaller', async () => {
    const text = await pack(values);
    expect(await unpack(text)).toEqual(values);
    expect(text.length).toBeLessThan(JSON.stringify(values).length / 4);
  });
  it('is plain where the browser cannot zip', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const text = await pack(values);
    expect(text.startsWith('j:')).toBe(true);
    expect(await unpack(text)).toEqual(values);
  });
  it('refuses what it cannot read', async () => {
    for (const bad of [null, '', 'x:1', 'j:', 'j:[1]', 'j:null', 'z:AAAA']) await expect(unpack(bad)).rejects.toThrow();
  });
});

describe('mergePart', () => {
  it('keeps every game from both, once, in order', () => {
    const out = mergePart('history', { aniarcade_history: { kai: [1, 3].map(line) } }, { aniarcade_history: { kai: [1, 2].map(line), bo: [line(5)] } });
    expect(out.aniarcade_history.kai.map((e) => e.at)).toEqual([1, 2, 3]);
    expect(out.aniarcade_history.bo).toHaveLength(1);
  });
  it('takes the higher count and the earlier unlock, never the sum', () => {
    const rec = (played, unlocked) => ({ kai: { ...emptyRecord('Kai'), stats: { ...emptyRecord().stats, played }, awards: { Ace: played }, unlocked } });
    const { kai } = mergePart('achievements', { aniarcade_achievements: rec(5, { a: 9 }) }, { aniarcade_achievements: rec(7, { a: 4, b: 6 }) }).aniarcade_achievements;
    expect(kai.stats.played).toBe(7);
    expect(kai.awards).toEqual({ Ace: 7 });
    expect(kai.unlocked).toEqual({ a: 4, b: 6 });
  });
  it('takes the profile used last, and this device’s main one', () => {
    const p = (name, lastUsedAt) => ({ name, lastUsedAt });
    expect(mergePart('profiles',
      { aniguess_profiles: { a: p('old', 1), b: p('mine', 5) }, aniarcade_active_profile: 'b' },
      { aniguess_profiles: { a: p('new', 2), c: p('theirs', 1) }, aniarcade_active_profile: 'a' },
    )).toEqual({ aniguess_profiles: { a: p('new', 2), b: p('mine', 5), c: p('theirs', 1) }, aniarcade_active_profile: 'b' });
  });
  it('replaces a setting whole, and keeps the rest of the account’s', () => {
    expect(mergePart('settings', { aniarcade_game_prefs: { g: { pts: [3], x: 1 } } }, { aniarcade_game_prefs: { g: { pts: [5, 1], y: 2 }, h: { z: 1 } } }))
      .toEqual({ aniarcade_game_prefs: { g: { pts: [3], x: 1, y: 2 }, h: { z: 1 } } });
  });
  it('keeps what was made on either, and never mixes two versions of one thing', () => {
    const list = (id, cards) => ({ id, cards });
    expect(mergePart('made',
      { anirank_tier_lists: { kai: { a: list('a', [1]) } }, aniout_custom_boards: [{ id: 'x' }] },
      { anirank_tier_lists: { kai: { a: list('a', [2]), b: list('b', []) } }, aniout_custom_boards: [{ id: 'x' }, { id: 'y' }] },
    )).toEqual({ anirank_tier_lists: { kai: { a: list('a', [1]), b: list('b', []) } }, aniout_custom_boards: [{ id: 'x' }, { id: 'y' }] });
  });
  it('keeps a friend code and the flag that connects it', () => {
    expect(mergePart('friends', {}, { aniarcade_friends: { code: 'ABCDE', uid: 'u', on: true } }).aniarcade_friends)
      .toEqual({ code: 'ABCDE', uid: 'u', on: true });
  });
});

describe('the device', () => {
  it('repairs what it remembers', () => {
    expect(normalizeAccount(null)).toBe(null);
    expect(normalizeAccount({ uid: 'u', parts: { history: { rev: 2, hash: 'h' }, profiles: { rev: 'x' }, junk: {} } }))
      .toEqual({ uid: 'u', email: '', restoring: false, parts: { history: { rev: 2, hash: 'h' } } });
  });
  it('knows when it has something to lose', () => {
    expect(hasOwnData(store({ aniguess_profiles: {}, aniarcade_friends: { on: false } }))).toBe(false);
    expect(hasOwnData(store({ aniguess_profiles: { kai: {} } }))).toBe(true);
    expect(hasOwnData(store({ aniarcade_friends: { on: true } }))).toBe(true);
  });
  it('knows an app’s own browser from a real one', () => {
    expect(inAppBrowser('Mozilla/5.0 (iPhone) AppleWebKit/605 Instagram 300.0')).toBe(true);
    expect(inAppBrowser('Mozilla/5.0 (iPhone) AppleWebKit/605 Version/18.0 Mobile/15E148 Safari/604.1')).toBe(false);
  });
});
