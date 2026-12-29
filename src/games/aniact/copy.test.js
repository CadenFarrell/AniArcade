import { describe, expect, it } from 'vitest';
import { setupStatus } from './copy';
import { DEFAULT_PREFS } from './prefs';

const teams = { red: ['a', 'c'], blue: ['b', 'd'] };
const at = (over = {}) => setupStatus({ count: 4, teams, settings: DEFAULT_PREFS, poolSize: 50, ...over });

describe('AniAct setupStatus', () => {
  it('opens Start for two full teams with enough cards', () => {
    expect(at()).toMatchObject({ ready: true, status: '4 players, 4 turns, 90 seconds each' });
  });

  it('says why it is shut', () => {
    expect(at({ count: 3 }).status).toMatch(/needs 4 players/);
    expect(at({ teams: { red: ['a', 'c', 'd'], blue: ['b'] } }).ready).toBe(false);
    expect(at({ settings: { ...DEFAULT_PREFS, characters: false, shows: false, moves: false } })).toMatchObject({ ready: false, problem: 'kinds' });
    // Four turns, and the last actor still needs three to choose from.
    expect(at({ poolSize: 5 })).toMatchObject({ ready: false, problem: 'short' });
    expect(at({ poolSize: 6 }).ready).toBe(true);
  });
});
