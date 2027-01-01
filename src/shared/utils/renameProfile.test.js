import { describe, expect, it } from 'vitest';
import { renameCosts, renameProblem, renameProfile } from './renameProfile';

function memory(seed = {}, { full = false } = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k) => (map.has(k) ? structuredClone(map.get(k)) : null),
    setItem: (k, v) => { if (full) return false; map.set(k, structuredClone(v)); return true; },
    removeItem: (k) => map.delete(k),
    keys: () => [...map.keys()],
    all: () => Object.fromEntries(map),
  };
}
const line = (at, others, over = {}) => ({
  at, game: 'aniwave', won: false, place: 2, size: others.length + 1, with: others,
  others: others.map((name) => ({ name, place: 1, won: true })), fp: `f${at}`, ...over,
});
const record = (name, met, played = 1) => ({
  name, stats: { played, won: 0, run: 0, bestStreak: 0, perGame: {}, met, bigTableWin: false },
  awards: {}, roasts: 0, unlocked: { 'played-1': 5 }, awardsFp: '', awardsAt: 0,
});
const device = (over = {}) => ({
  aniguess_profiles: {
    cadn: { id: 'cadn', name: 'Cadn', animeList: [{ id: 1 }], portraitKey: 'levi', listSource: { site: 'kitsu', username: 'c' } },
    mia: { id: 'mia', name: 'Mia', animeList: [] },
  },
  aniarcade_active_profile: 'cadn',
  aniarcade_history: { cadn: [line(1, ['Mia'])], mia: [line(1, ['Cadn']), line(2, ['Zoe'])] },
  aniarcade_achievements: { cadn: record('Cadn', ['mia']), mia: record('Mia', ['cadn', 'zoe']) },
  anirank_tier_lists: { cadn: { a: { id: 'a' } } },
  aniarcade_last_tables: { '*': ['cadn', 'mia'], anitune: ['mia', 'cadn'] },
  aniarcade_list_refreshed: { cadn: 99, mia: 7 },
  ...over,
});

describe('renameProfile', () => {
  it('moves everything filed under the old id, and the name in everyone else’s games', () => {
    const s = memory(device());
    expect(renameProfile(s, 'cadn', '  Caden   F ')).toBe('caden_f');
    const now = s.all();
    expect(now.aniguess_profiles).toEqual({
      mia: { id: 'mia', name: 'Mia', animeList: [] },
      caden_f: {
        id: 'caden_f', name: 'Caden F', animeList: [{ id: 1 }], portraitKey: 'levi', listSource: { site: 'kitsu', username: 'c' },
      },
    });
    expect(now.aniarcade_active_profile).toBe('caden_f');
    expect(now.aniarcade_history.caden_f).toEqual([line(1, ['Mia'])]);
    expect(now.aniarcade_history.mia).toEqual([line(1, ['Caden F']), line(2, ['Zoe'])]);
    expect(now.aniarcade_achievements.caden_f).toEqual(record('Caden F', ['mia']));
    expect(now.aniarcade_achievements.mia.stats.met).toEqual(['caden_f', 'zoe']);
    expect(now.anirank_tier_lists).toEqual({ caden_f: { a: { id: 'a' } } });
    expect(now.aniarcade_last_tables).toEqual({ '*': ['caden_f', 'mia'], anitune: ['mia', 'caden_f'] });
    expect(now.aniarcade_list_refreshed).toEqual({ caden_f: 99, mia: 7 });
    // The old id is left nowhere at all.
    expect(JSON.stringify(now)).not.toMatch(/cadn/i);
  });

  it('leaves who is active alone when it is somebody else', () => {
    const s = memory(device());
    renameProfile(s, 'mia', 'Maya');
    expect(s.getItem('aniarcade_active_profile')).toBe('cadn');
  });

  it('changes only the shown name when just capitals change, and ends nothing', () => {
    const s = memory(device({ aniwave_session: { playerIds: ['cadn', 'mia'] } }));
    expect(renameCosts(s, 'cadn', 'CADN')).toEqual({ paused: [], rooms: [] });
    expect(renameProfile(s, 'cadn', 'CADN')).toBe('cadn');
    expect(s.getItem('aniguess_profiles').cadn.name).toBe('CADN');
    expect(s.getItem('aniarcade_history').mia[0].with).toEqual(['CADN']);
    expect(s.getItem('aniwave_session')).not.toBeNull();
  });

  it('refuses a blank name and one that is taken', () => {
    const s = memory(device());
    const { aniguess_profiles: profiles } = s.all();
    expect(renameProblem(profiles, 'cadn', '  ')).toMatch(/Type a name/);
    expect(renameProblem(profiles, 'cadn', 'MIA')).toBe('There’s already a profile called Mia on this device.');
    expect(renameProblem(profiles, 'cadn', 'Cadn')).toBeNull();
    expect(renameProfile(s, 'cadn', 'mia')).toBeNull();
    expect(s.all()).toEqual(device());
  });

  it('joins the record a deleted profile left under the new name', () => {
    const seed = device();
    seed.aniarcade_history.kai = [line(5, ['Zoe'])];
    seed.aniarcade_achievements.kai = record('Kai', ['zoe'], 9);
    seed.anirank_tier_lists.kai = { b: { id: 'b' } };
    const s = memory(seed);
    renameProfile(s, 'cadn', 'Kai');
    expect(s.getItem('aniarcade_history').kai.map((e) => e.at)).toEqual([1, 5]);
    expect(s.getItem('aniarcade_achievements').kai.stats).toMatchObject({ played: 9, met: ['mia', 'zoe'] });
    expect(Object.keys(s.getItem('anirank_tier_lists').kai).sort()).toEqual(['a', 'b']);
  });

  it('ends the paused games and rooms they are in, after saying which, and no others', () => {
    const s = memory(device({
      anitune_session: { playerIds: ['cadn'] },
      aniguess_session: { gameSession: { players: [{ id: 'mia' }, { id: 'cadn' }] } },
      aniwave_session: { playerIds: ['mia'] },
      anitag_online_room: { roomCode: 'ABCDE', playerId: 'cadn' },
      anipeek_online_room: { roomCode: 'ABCDF', playerId: 'mia' },
    }));
    expect(renameCosts(s, 'cadn', 'Kai')).toEqual({ paused: ['anitune', 'aniguess'], rooms: ['anitag'] });
    renameProfile(s, 'cadn', 'Kai');
    expect(s.keys().filter((k) => /_(session|online_room)$/.test(k))).toEqual(['aniwave_session', 'anipeek_online_room']);
  });

  it('changes nothing when the browser will not keep it, or the device has only a profile', () => {
    expect(renameProfile(memory(device(), { full: true }), 'cadn', 'Kai')).toBeNull();
    const s = memory({ aniguess_profiles: { a: { id: 'a', name: 'A' } } });
    expect(renameProfile(s, 'a', 'B')).toBe('b');
    expect(s.keys()).toEqual(['aniguess_profiles']);
  });
});
