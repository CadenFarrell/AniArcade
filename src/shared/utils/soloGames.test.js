import { describe, it, expect } from 'vitest';
import { games } from '../../hub/registry';
import { SOLO_GAME_IDS, soloGamesLine } from './soloGames';
import * as aniguess from '../../games/aniguess/rules';
import * as anifake from '../../games/anifake/rules';
import * as aniwave from '../../games/wavelength/rules';
import * as anitag from '../../games/categories/rules';
import * as aniturf from '../../games/aniturf/rules';
import * as anipeek from '../../games/anipeek/rules';
import * as anichain from '../../games/anichain/rules';
import * as anidraft from '../../games/anidraft/rules';
import * as anisketch from '../../games/anisketch/rules';
import * as aniact from '../../games/aniact/rules';
import * as aniname from '../../games/aniname/rules';
import * as aniout from '../../games/aniout/rules';

const minOf = (rules) => (typeof rules.MIN_PLAYERS === 'object'
  ? Math.min(...Object.values(rules.MIN_PLAYERS))
  : rules.MIN_PLAYERS);

describe('soloGames', () => {
  it('names only games on the menu', () => {
    const ids = games.map((g) => g.id);
    for (const id of SOLO_GAME_IDS) expect(ids).toContain(id);
  });

  it('never names a game whose own rules need a crowd', () => {
    const crowd = { aniguess, anifake, aniwave, anitag, aniturf, anipeek, anichain, anidraft, anisketch, aniact };
    for (const [id, rules] of Object.entries(crowd)) {
      expect(minOf(rules), id).toBeGreaterThan(1);
      expect(SOLO_GAME_IDS, id).not.toContain(id);
    }
    expect(aniname.MIN_PLAYERS).toBe(1);
    expect(aniout.MIN_PLAYERS).toBe(1);
  });

  it('reads as one sentence in menu order', () => {
    expect(soloGamesLine()).toMatch(/^Playing on your own\? AniTune, AniRank, .* and AniFrame play solo\.$/);
  });
});
